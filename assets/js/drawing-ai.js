// 도면 PDF → (브라우저에서 페이지 이미지) → Gemini 판독 → 계획서 데이터(reclaim-plan/1) → plan.js가 IFC 생성.
// AI가 읽은 값은 추정이므로 normalizePlan이 형식을 바로잡고, 화면에서 사용자가 확인한 뒤에만 모델을 만든다.
import { planMembers, planVolumes } from "./plan.js?v=ifc-assigned-input-20261207";

export const PDFJS_BASE = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";
export const MAX_DRAWING_PAGES = 10;
const SECTION_FIELDS = { column: ["b", "h"], beam: ["b", "h"], wall: ["t"], slab: ["t"] };

let pdfjsLib = null;
async function pdfjs() {
  if (!pdfjsLib) {
    pdfjsLib = await import(PDFJS_BASE + "pdf.min.mjs");
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_BASE + "pdf.worker.min.mjs";
  }
  return pdfjsLib;
}
export async function openPdf(buffer) {
  const lib = await pdfjs();
  return lib.getDocument({ data: new Uint8Array(buffer) }).promise;
}
// 페이지를 흰 바탕 JPEG로 그린다. longSide = 긴 변 픽셀.
export async function renderPage(doc, pageNumber, longSide, quality = 0.82) {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: longSide / Math.max(base.width, base.height) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  page.cleanup?.();
  return canvas.toDataURL("image/jpeg", quality);
}

export const DRAWING_PROMPT = `당신은 건축 구조도면 판독기입니다. 첨부 이미지는 한 건물의 구조평면도·부재일람표·단면도 등입니다.
도면을 읽어 아래 JSON 형식(schema "reclaim-plan/1")으로만 답하세요. 설명 문장은 쓰지 않습니다.

규칙
- 좌표 단위는 mm. 원점은 평면의 왼쪽 위 그리드 교점, x는 오른쪽, y는 아래쪽으로 증가합니다.
- 그리드 치수(통심 치수)를 읽어 좌표를 정합니다. 읽을 수 없는 값은 합리적으로 추정하고 assumptions에 적습니다.
- 보와 벽은 x축이나 y축에 나란한 선분 {"s":부재기호,"x1","y1","x2","y2"}만 씁니다. 사선은 가까운 축으로 맞춥니다.
- 기둥은 중심점 {"s","x","y"}입니다.
- 슬래브는 사각형 {"s","x1","y1","x2","y2"}(대각선 두 점)입니다. 계단실·개구부는 슬래브를 여러 사각형으로 나눠 비웁니다.
- sections에는 부재 기호별 단면을 씁니다: 기둥 {"type":"column","b","h"}, 보 {"type":"beam","b","h"}(h는 슬래브 포함 전체 춤), 벽 {"type":"wall","t"}, 슬래브 {"type":"slab","t"}. 조적벽이면 "material":"Brick masonry"를 붙입니다.
- levels는 아래층부터 {"name":"1F","elevation":바닥높이mm,"layout":배치이름}. 1층 바닥 = 0. 지하층은 음수. 맨 위 지붕층(RF)도 넣습니다.
- 각 층(layout)에는 그 층 바닥의 슬래브·보와, 그 층에 서서 위층 바닥까지 올라가는 기둥·벽을 넣습니다. 같은 평면이 반복되면 같은 layout을 공유합니다. 지붕층 layout은 columns·walls를 빈 배열로 둡니다.
- building에는 name(도면 제목의 건물 이름), usage, structure, built(준공연도, 모르면 null), floors_above, floors_below, height_m, area_m2(연면적)를 씁니다.
- 사람 이름·연락처·서명·상세 주소는 넣지 않습니다.
- confidence(0~1)에 판독 신뢰도, assumptions에 추정한 내용을 짧은 문장 배열로 씁니다.

형식 예시
{"schema":"reclaim-plan/1","building":{"name":"","usage":"","structure":"철근콘크리트구조","built":null,"floors_above":3,"floors_below":0,"height_m":11.1,"area_m2":756},
"demolition":{"fromLevel":"1F","scope":"전체 해체"},
"sections":{"C1":{"type":"column","b":500,"h":500},"G1":{"type":"beam","b":400,"h":600},"W1":{"type":"wall","t":200},"S1":{"type":"slab","t":150}},
"levels":[{"name":"1F","elevation":0,"layout":"typical"},{"name":"2F","elevation":3600,"layout":"typical"},{"name":"RF","elevation":7200,"layout":"roof"}],
"layouts":{"typical":{"columns":[{"s":"C1","x":0,"y":0}],"beams":[{"s":"G1","x1":0,"y1":0,"x2":6000,"y2":0}],"walls":[],"slabs":[{"s":"S1","x1":0,"y1":0,"x2":6000,"y2":7000}]},
"roof":{"columns":[],"walls":[],"beams":[{"s":"G1","x1":0,"y1":0,"x2":6000,"y2":0}],"slabs":[{"s":"S1","x1":0,"y1":0,"x2":6000,"y2":7000}]}},
"confidence":0.6,"assumptions":["2층 보 춤은 일람표가 흐려 600으로 추정"]}`;

const finite = v => typeof v === "number" ? Number.isFinite(v) : v != null && v !== "" && Number.isFinite(Number(v));
const num = v => Number(v);

// AI가 돌려준 JSON을 plan.js가 읽을 수 있게 바로잡는다. 고칠 수 없는 부재는 빼고 경고로 남긴다.
export function normalizePlan(raw, { fileName = "도면 PDF", provider = "Gemini" } = {}) {
  if (!raw || typeof raw !== "object") throw new Error("AI 응답이 JSON 객체가 아닙니다.");
  const warned = new Map();
  const warn = (key, text) => { const w = warned.get(key); if (w) w.n++; else warned.set(key, { text, n: 1 }); };

  const sections = {};
  for (const [id, sec] of Object.entries(raw.sections ?? {})) {
    const fields = SECTION_FIELDS[sec?.type];
    if (!fields || !fields.every(f => finite(sec[f]) && num(sec[f]) > 0)) { warn("section", `단면 ${id}의 형식·치수를 읽지 못해 뺐습니다.`); continue; }
    sections[id] = { type: sec.type, ...Object.fromEntries(fields.map(f => [f, num(sec[f])])) };
    if (sec.type === "wall" && finite(sec.h) && num(sec.h) > 0) sections[id].h = num(sec.h);
    if (typeof sec.material === "string" && sec.material.trim()) sections[id].material = sec.material.trim().slice(0, 40);
  }
  const ofType = (s, type) => sections[s]?.type === type;

  const line = (o, type) => {
    if (!ofType(o?.s, type)) { warn(`ref-${type}`, `단면이 없는 ${type === "beam" ? "보" : "벽"}를 뺐습니다.`); return null; }
    if (!["x1", "y1", "x2", "y2"].every(k => finite(o[k]))) { warn("coord", "좌표가 숫자가 아닌 부재를 뺐습니다."); return null; }
    let [x1, y1, x2, y2] = [o.x1, o.y1, o.x2, o.y2].map(num);
    const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
    if (dx < 1 && dy < 1) return null;
    if (dx !== 0 && dy !== 0) {
      if (Math.min(dx, dy) <= Math.max(dx, dy) * 0.1) {
        if (dx > dy) { const y = (y1 + y2) / 2; y1 = y; y2 = y; } else { const x = (x1 + x2) / 2; x1 = x; x2 = x; }
        warn("snap", "조금 기운 보·벽을 축에 맞췄습니다.");
      } else { warn("diag", "사선 보·벽은 지원하지 않아 뺐습니다."); return null; }
    }
    return { s: o.s, x1, y1, x2, y2 };
  };
  const layouts = {};
  for (const [name, lay] of Object.entries(raw.layouts ?? {})) {
    const columns = (lay?.columns ?? []).filter(o => {
      if (!ofType(o?.s, "column")) { warn("ref-column", "단면이 없는 기둥을 뺐습니다."); return false; }
      return finite(o.x) && finite(o.y);
    }).map(o => ({ s: o.s, x: num(o.x), y: num(o.y) }));
    const beams = (lay?.beams ?? []).map(o => line(o, "beam")).filter(Boolean);
    const walls = (lay?.walls ?? []).map(o => line(o, "wall")).filter(Boolean);
    const slabs = (lay?.slabs ?? []).filter(o => ofType(o?.s, "slab") && ["x1", "y1", "x2", "y2"].every(k => finite(o[k])))
      .map(o => ({ s: o.s, x1: Math.min(num(o.x1), num(o.x2)), y1: Math.min(num(o.y1), num(o.y2)), x2: Math.max(num(o.x1), num(o.x2)), y2: Math.max(num(o.y1), num(o.y2)) }))
      .filter(o => o.x2 - o.x1 > 1 && o.y2 - o.y1 > 1);
    // plan.js는 한 층의 슬래브 두께를 첫 슬래브로 보므로 두께가 다른 슬래브가 섞이면 알린다
    if (new Set(slabs.map(o => sections[o.s].t)).size > 1) warn("slab-t", "한 층에 두께가 다른 슬래브가 있어 보 춤 계산은 첫 슬래브 두께를 씁니다.");
    layouts[name] = { columns, beams, walls, slabs };
  }

  const seen = new Set();
  const levels = (raw.levels ?? []).filter(lv => {
    if (!lv || typeof lv.name !== "string" || !finite(lv.elevation) || !layouts[lv.layout]) { warn("level", "배치가 없거나 높이를 읽지 못한 층을 뺐습니다."); return false; }
    if (seen.has(lv.name)) { warn("dup", "이름이 겹치는 층을 하나만 남겼습니다."); return false; }
    seen.add(lv.name); return true;
  }).map(lv => ({ name: lv.name.slice(0, 20), elevation: num(lv.elevation), layout: lv.layout })).sort((a, b) => a.elevation - b.elevation);
  if (!levels.length) throw new Error("도면에서 층과 배치를 읽지 못했습니다. 구조평면도가 포함된 페이지를 골라 주세요.");
  for (let i = 1; i < levels.length; i++) {
    const h = levels[i].elevation - levels[i - 1].elevation;
    if (h < 2000 || h > 8000) warn("story", `층고가 비정상(${Math.round(h)}mm)인 층이 있습니다. 층 높이를 확인하세요.`);
  }

  const b = raw.building ?? {};
  const below = levels.filter(lv => lv.elevation < 0).length;
  const above = Math.max(0, levels.length - below - 1);
  const slabArea = levels.slice(0, -1).reduce((sum, lv) => sum + layouts[lv.layout].slabs.reduce((a, o) => a + (o.x2 - o.x1) * (o.y2 - o.y1) / 1e6, 0), 0);
  const area = finite(b.area_m2) && num(b.area_m2) > 0 ? num(b.area_m2) : Math.round(slabArea);
  const text = (v, max = 40) => typeof v === "string" ? v.trim().slice(0, max) : "";
  const plan = {
    schema: "reclaim-plan/1",
    source: { document: fileName, note: `${provider} 도면 판독으로 만든 추정 모델입니다. 치수를 확인하세요.` },
    building: {
      name: text(b.name) || fileName.replace(/\.pdf$/i, ""), usage: text(b.usage, 20), structure: text(b.structure, 20) || "철근콘크리트구조",
      built: finite(b.built) ? num(b.built) : null,
      floors_above: finite(b.floors_above) ? num(b.floors_above) : above, floors_below: finite(b.floors_below) ? num(b.floors_below) : below,
      height_m: finite(b.height_m) ? num(b.height_m) : Math.round((levels.at(-1).elevation - Math.max(0, levels[0].elevation)) / 100) / 10,
      area_m2: area, demolition_area_m2: area,
    },
    demolition: { fromLevel: levels.find(lv => lv.elevation >= 0)?.name ?? levels[0].name, scope: text(raw.demolition?.scope, 20) || "전체 해체", method: text(raw.demolition?.method, 60) },
    materials: {},
    sections, levels, layouts,
  };
  const used = new Set(levels.map(lv => lv.layout));
  for (const key of Object.keys(layouts)) if (!used.has(key)) delete plan.layouts[key];

  const members = planMembers(plan, { demolitionOnly: false });
  if (!members.length) throw new Error("판독한 부재가 없습니다. 구조평면도와 부재일람표 페이지를 골라 주세요.");
  const volumes = planVolumes(members);
  const kinds = {};
  for (const m of members) kinds[m.kind] = (kinds[m.kind] ?? 0) + 1;
  const confidence = finite(raw.confidence) ? Math.max(0, Math.min(1, num(raw.confidence))) : null;
  const assumptions = Array.isArray(raw.assumptions) ? raw.assumptions.filter(a => typeof a === "string").map(a => a.slice(0, 160)).slice(0, 12) : [];
  const warnings = [...warned.values()].map(w => w.n > 1 ? `${w.text} (${w.n}건)` : w.text);
  return { plan, warnings, kinds, volumes, concreteTons: volumes.structure * 2.4, confidence, assumptions };
}

// 응답 텍스트에서 JSON을 꺼낸다(코드 블록·앞뒤 설명이 섞여도).
export function parseJsonText(text) {
  const body = String(text).replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  try { return JSON.parse(body); } catch {
    const start = body.indexOf("{"), end = body.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(body.slice(start, end + 1));
    throw new Error("AI 응답에서 JSON을 찾지 못했습니다.");
  }
}

const BUSY = /high demand|overloaded|unavailable|try again later|rate limit|resource.?exhausted/i;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// images = ["data:image/jpeg;base64,…", …]. provider = "gemini" | "claude".
// 서버가 붐빌 때(503·429·529)는 잠시 기다렸다가 두 번까지 다시 보낸다.
export async function readDrawings({ endpoint, images, fileName, provider = "gemini", fetchImpl = fetch, signal, onRetry = () => {}, retryDelays = [5000, 15000] }) {
  const b64 = url => url.slice(url.indexOf(",") + 1);
  const body = provider === "claude"
    ? { provider, max_tokens: 32768, temperature: 0.1, messages: [{ role: "user", content: [
        ...images.flatMap((url, i) => [{ type: "text", text: `페이지 ${i + 1}` }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64(url) } }]),
        { type: "text", text: DRAWING_PROMPT },
      ] }] }
    : { provider, contents: [{ role: "user", parts: [{ text: DRAWING_PROMPT }, ...images.flatMap((url, i) => [{ text: `페이지 ${i + 1}` }, { inlineData: { mimeType: "image/jpeg", data: b64(url) } }])] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 32768, responseMimeType: "application/json" } };
  let data;
  for (let attempt = 0; ; attempt++) {
    const res = await fetchImpl(endpoint, { method: "POST", headers: { "content-type": "application/json" }, signal, body: JSON.stringify(body) });
    data = await res.json().catch(() => ({}));
    if (res.ok) break;
    const message = data?.error?.message || `AI 서버 오류 (${res.status})`;
    // 위치 오류는 Cloudflare가 요청을 홍콩 등 미지원 지역 서버로 보낼 때 생긴다. 다음 요청은 다른 서버로 갈 수 있어 다시 보낸다.
    const location = /location is not supported/i.test(message);
    const busy = [429, 503, 529].includes(res.status) || BUSY.test(message) || location;
    if (!busy || attempt >= retryDelays.length) {
      const error = new Error(message); error.busy = busy && !location; error.location = location; throw error;
    }
    onRetry(attempt + 1, retryDelays[attempt]);
    await sleep(retryDelays[attempt]);
  }
  let text, usage = null, truncated;
  if (provider === "claude") {
    text = (data?.content ?? []).filter(b => b.type === "text").map(b => b.text).join("");
    truncated = data?.stop_reason === "max_tokens";
    if (data.usage) usage = { input: data.usage.input_tokens ?? 0, output: data.usage.output_tokens ?? 0, total: (data.usage.input_tokens ?? 0) + (data.usage.output_tokens ?? 0) };
  } else {
    text = (data?.candidates?.[0]?.content?.parts ?? []).filter(p => p.text && !p.thought).map(p => p.text).join("");
    truncated = data?.candidates?.[0]?.finishReason === "MAX_TOKENS";
    if (data.usageMetadata) usage = { input: data.usageMetadata.promptTokenCount ?? 0, output: (data.usageMetadata.candidatesTokenCount ?? 0) + (data.usageMetadata.thoughtsTokenCount ?? 0), total: data.usageMetadata.totalTokenCount ?? 0 };
  }
  if (!text) throw new Error(truncated ? "도면이 커서 답이 잘렸습니다. 페이지를 줄여 다시 시도하세요." : "AI가 빈 답을 보냈습니다.");
  return { ...normalizePlan(parseJsonText(text), { fileName, provider: provider === "claude" ? "Claude" : "Gemini" }), usage, provider };
}

// 평면 미리보기 SVG (기둥 점, 보 가는 선, 벽 굵은 선, 슬래브 면).
export function layoutSvg(plan, layoutName, size = 280) {
  const lay = plan.layouts[layoutName];
  if (!lay) return "";
  const xs = [], ys = [];
  for (const o of lay.columns) { xs.push(o.x); ys.push(o.y); }
  for (const o of [...lay.beams, ...lay.walls, ...lay.slabs]) { xs.push(o.x1, o.x2); ys.push(o.y1, o.y2); }
  if (!xs.length) return "";
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 1), pad = span * 0.06, k = size / (span + 2 * pad);
  const X = v => ((v - minX + pad) * k).toFixed(1), Y = v => ((v - minY + pad) * k).toFixed(1);
  const w = ((maxX - minX + 2 * pad) * k).toFixed(0), h = ((maxY - minY + 2 * pad) * k).toFixed(0);
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${layoutName} 평면 미리보기">
    ${lay.slabs.map(o => `<rect x="${X(o.x1)}" y="${Y(o.y1)}" width="${((o.x2 - o.x1) * k).toFixed(1)}" height="${((o.y2 - o.y1) * k).toFixed(1)}" fill="#dfe7f3" stroke="#b7c6dc" stroke-width="0.5"/>`).join("")}
    ${lay.beams.map(o => `<line x1="${X(o.x1)}" y1="${Y(o.y1)}" x2="${X(o.x2)}" y2="${Y(o.y2)}" stroke="#7a8696" stroke-width="1"/>`).join("")}
    ${lay.walls.map(o => `<line x1="${X(o.x1)}" y1="${Y(o.y1)}" x2="${X(o.x2)}" y2="${Y(o.y2)}" stroke="#3a4250" stroke-width="3"/>`).join("")}
    ${lay.columns.map(o => `<rect x="${(X(o.x) - 3)}" y="${(Y(o.y) - 3)}" width="6" height="6" fill="#d2552b"/>`).join("")}
  </svg>`;
}
