// 부재별 공법 지도: 선택한 조합(plan)으로 각 IFC 부재에 적용되는 해체 공법을 정하고,
// 3D 화면과 층별 평면도에서 같은 색으로 보여준다.
import { assignedElementMethod } from "./ifc-assigned-plan.js?v=ifc-assigned-input-20261207";

const STRUCT_OF = { wall: "wall", slab: "slab", roof: "slab", beam: "frame", column: "frame" };
const FINISH_STREAMS = new Set(["wood", "board", "tile"]);
const METAL_STREAMS = new Set(["metal", "aluminum", "copper"]);

// 순서가 범례 순서다. 구조체 공법 5종 → 선행 분리 3종 → 창호 → 구조체와 함께 압쇄.
export const MAP_KEYS = [
  { key: "crush", label: "압쇄", color: "#8a8f96" },
  { key: "mech", label: "기계·특수 공법", color: "#c9a227" },
  { key: "cut", label: "절단", color: "#3f7fd6" },
  { key: "topple", label: "전도", color: "#2f9e6e" },
  { key: "blast", label: "발파", color: "#c24b16" },
  { key: "finish", label: "마감재 분리 해체", color: "#a66bd3" },
  { key: "services", label: "설비 분리 해체", color: "#12a2b4" },
  { key: "metal", label: "금속 분리 회수", color: "#e0609a" },
  { key: "opening", label: "창호 선철거", color: "#56677a" },
  { key: "together", label: "구조체와 함께 압쇄", color: "#c9ccd1" },
];
export const MAP_COLOR = Object.fromEntries(MAP_KEYS.map(({ key, color }) => [key, color]));
export const MAP_LABEL = Object.fromEntries(MAP_KEYS.map(({ key, label }) => [key, label]));

const hasStream = (el, streams) => (el.parts ?? []).some(part => streams.has(part.stream) && !(part.tons <= 0));
const isConcrete = el => (el.parts ?? []).some(part => part.stream === "concrete" && part.tons > 0);

// 부재 하나에 적용되는 공법 키. 계산에서 빠진 부재는 null.
export function elementMethod(el, plan) {
  if (!el || el.stream === "excluded") return null;
  const assigned = assignedElementMethod(el, plan);
  if (assigned) return assigned;
  const group = STRUCT_OF[el.category];
  if (group && isConcrete(el)) {
    const floor = Number.isInteger(el.storeyIndex) && el.storeyIndex > 0 ? String(el.storeyIndex) : "unassigned";
    const overrides = plan?.structureBySegment;
    const frameMethod = group === "frame" && floor !== "unassigned" ? overrides?.[`${el.category}:${floor}`] : undefined;
    return frameMethod ?? overrides?.[`${group}:${floor}`] ?? plan?.structure?.[group] ?? "crush";
  }
  if (isConcrete(el)) return "crush"; // 기초·계단 등 기타 콘크리트는 압쇄로 계산한다.
  if (el.category === "window" || el.category === "door") return "opening";
  if (el.category === "pipe" || el.serviceKind) return plan?.services ? "services" : "together";
  if (el.category === "covering" || hasStream(el, FINISH_STREAMS)) return plan?.finish ? "finish" : "together";
  if (hasStream(el, METAL_STREAMS)) return plan?.metal ? "metal" : "together";
  return "together";
}

export function methodById(classified, plan) {
  const out = new Map();
  for (const el of classified) {
    const key = elementMethod(el, plan);
    if (key) out.set(el.expressID, key);
  }
  return out;
}

// 범례용 집계: 공법별 부재 수와 톤.
export function methodTotals(classified, plan) {
  const totals = new Map();
  for (const el of classified) {
    const key = elementMethod(el, plan);
    if (!key) continue;
    const row = totals.get(key) ?? { count: 0, tons: 0 };
    row.count++;
    row.tons += Number.isFinite(el.tons) ? el.tons : 0;
    totals.set(key, row);
  }
  return totals;
}

// 층 목록: 부재가 배정된 IFC 층만, 층 순서대로.
export function mapLevels(classified, storeys = []) {
  const used = new Set(classified.map(el => el.storeyIndex).filter(idx => Number.isInteger(idx) && idx > 0 && storeys[idx - 1]));
  return [...used].sort((a, b) => a - b).map(idx => ({ key: String(idx), label: storeys[idx - 1]?.name?.trim() || `레벨 ${idx}` }));
}

// 평면도는 위에서 내려다본 X(오른쪽)–Z(아래) 투영이다. IFC 좌표는 m 단위, Y가 위쪽.
const MAX_TRIANGLES = 1500;
const round = v => Math.round(v * 100) / 100;

function hull(points) {
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => {
    const out = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

// 메시 하나의 평면 투영 경로. 모든 삼각형을 같은 방향으로 맞춰 nonzero 채우기로 합집합이 되게 한다.
export function meshPlanPath(mesh) {
  const { positions, index } = mesh;
  const count = Math.floor((positions?.length ?? 0) / 3);
  if (count < 3) return "";
  const at = i => [positions[i * 3], positions[i * 3 + 2]];
  const triangles = index?.length ? index.length / 3 : 0;
  if (!triangles || triangles > MAX_TRIANGLES) {
    const step = Math.max(1, Math.ceil(count / 400));
    const points = [];
    for (let i = 0; i < count; i += step) points.push(at(i));
    const outline = hull(points.filter(p => p.every(Number.isFinite)));
    return outline.length >= 3 ? "M" + outline.map(p => `${round(p[0])} ${round(p[1])}`).join("L") + "Z" : "";
  }
  let d = "";
  for (let t = 0; t < triangles; t++) {
    let a = at(index[t * 3]), b = at(index[t * 3 + 1]), c = at(index[t * 3 + 2]);
    if (![a, b, c].every(p => p.every(Number.isFinite))) continue;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-4) continue; // 수직면은 선으로 눌려 사라진다.
    if (area < 0) [b, c] = [c, b];
    d += `M${round(a[0])} ${round(a[1])}L${round(b[0])} ${round(b[1])}L${round(c[0])} ${round(c[1])}Z`;
  }
  return d;
}

// 건물 전체의 평면 범위. 모든 층을 같은 축척으로 그리기 위해 한 번 계산한다.
export function planBounds(meshes, ids) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const mesh of meshes ?? []) {
    if (ids && !ids.has(mesh.expressID)) continue;
    const p = mesh.positions;
    for (let i = 0; i + 2 < (p?.length ?? 0); i += 3) {
      const x = p[i], z = p[i + 2];
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      if (x < b[0]) b[0] = x;
      if (z < b[1]) b[1] = z;
      if (x > b[2]) b[2] = x;
      if (z > b[3]) b[3] = z;
    }
  }
  return b.every(Number.isFinite) && b[2] > b[0] && b[3] > b[1] ? b : null;
}

// 기둥 중심을 모아 X·Y 축(그리드)을 만든다. Revit write_results.py의 ensure_grids와 같은 규칙:
// 0.15 m 안의 중심은 같은 축, 기둥이 2개 이상 놓인 줄만 축. X는 왼쪽부터, Y는 평면 아래쪽(z가 큰 쪽)부터 번호.
export function clusterAxes(values, tolerance = 0.15, minimum = 2) {
  const groups = [];
  for (const v of [...values].filter(Number.isFinite).sort((a, b) => a - b)) {
    const last = groups.at(-1);
    if (last && v - last.at(-1) <= tolerance) last.push(v); else groups.push([v]);
  }
  return groups.filter(g => g.length >= minimum).map(g => g.reduce((a, b) => a + b, 0) / g.length);
}

export function planGrid(meshes, classified) {
  const columns = new Set(classified.filter(el => el.category === "column").map(el => el.expressID));
  const boxes = new Map();
  for (const mesh of meshes ?? []) {
    if (!columns.has(mesh.expressID)) continue;
    const b = boxes.get(mesh.expressID) ?? [Infinity, Infinity, -Infinity, -Infinity];
    const p = mesh.positions;
    for (let i = 0; i + 2 < (p?.length ?? 0); i += 3) {
      b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 2]);
      b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 2]);
    }
    boxes.set(mesh.expressID, b);
  }
  const centers = [...boxes.values()].filter(b => b.every(Number.isFinite)).map(b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
  const xs = clusterAxes(centers.map(c => c[0]));
  const zs = clusterAxes(centers.map(c => c[1]));
  if (xs.length < 2 || zs.length < 2) return null;
  return { xs: xs.map((value, i) => ({ value, name: `X${i + 1}` })), ys: [...zs].reverse().map((value, i) => ({ value, name: `Y${i + 1}` })) };
}

// 좌표 단위가 m라 글자 크기가 1보다 작으면 Chrome이 글자 간격을 정수로 반올림해 숫자가 겹친다.
// 글자는 10px로 쓰고 transform으로 줄여서 간격이 무너지지 않게 한다.
function svgText(x, y, size, text, attrs = "", rotate = 0) {
  const k = size / 10;
  return `<text transform="translate(${round(x)} ${round(y)})${rotate ? ` rotate(${rotate})` : ""} scale(${+k.toFixed(5)})" font-size="10" ${attrs}>${text}</text>`;
}

const darken = (hex, ratio = 0.55) => "#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * ratio).toString(16).padStart(2, "0")).join("");
const mm = v => Math.round(v * 1000).toLocaleString("ko-KR");

// 도면식 치수: 네 변 모두 안쪽 줄은 외곽–기둥 중심–외곽 구간, 바깥 줄은 전체 길이. 단위 m, 글자는 mm.
// Revit write_results.py의 plan_dimensions와 같은 규칙으로 그린다.
export function dimensionStops(edgeMin, edgeMax, axes, tolerance = 0.15) {
  const stops = [edgeMin, ...axes.filter(v => v > edgeMin + tolerance && v < edgeMax - tolerance), edgeMax];
  return stops.filter((v, i) => i === 0 || v - stops[i - 1] > tolerance);
}

function dimensionSvg(ext, axes, unit) {
  const [minX, minZ, maxX, maxZ] = ext;
  const out = [];
  const tick = unit * 0.16, font = unit * 0.36, gap = unit * 0.15;
  const stroke = 'stroke="#2b3138" stroke-width=".55" vector-effect="non-scaling-stroke" fill="none"';
  const thin = 'stroke="#6b7280" stroke-width=".4" vector-effect="non-scaling-stroke" fill="none"';
  const path = (d, style) => out.push(`<path d="${d}" ${style}/>`);
  const label = (x, y, text, vertical) => out.push(svgText(x, y, font, text, 'text-anchor="middle" fill="#2b3138"', vertical ? -90 : 0));
  const xs = dimensionStops(minX, maxX, axes.xs), zs = dimensionStops(minZ, maxZ, axes.zs);
  for (const [side, sign] of [["top", -1], ["bottom", 1]]) {
    const edge = sign < 0 ? minZ : maxZ;
    [xs, [minX, maxX]].forEach((row, tier) => {
      const y = edge + sign * unit * (0.9 + tier * 0.8);
      path(`M${round(row[0])} ${round(y)}L${round(row.at(-1))} ${round(y)}`, stroke);
      for (const v of row) {
        path(`M${round(v)} ${round(edge + sign * gap)}L${round(v)} ${round(y + sign * tick)}`, thin);
        path(`M${round(v - tick)} ${round(y + tick)}L${round(v + tick)} ${round(y - tick)}`, stroke);
      }
      for (let i = 1; i < row.length; i++) label((row[i - 1] + row[i]) / 2, y - tick * 1.1, mm(row[i] - row[i - 1]), false);
    });
  }
  for (const [side, sign] of [["left", -1], ["right", 1]]) {
    const edge = sign < 0 ? minX : maxX;
    [zs, [minZ, maxZ]].forEach((row, tier) => {
      const x = edge + sign * unit * (0.9 + tier * 0.8);
      path(`M${round(x)} ${round(row[0])}L${round(x)} ${round(row.at(-1))}`, stroke);
      for (const v of row) {
        path(`M${round(edge + sign * gap)} ${round(v)}L${round(x + sign * tick)} ${round(v)}`, thin);
        path(`M${round(x - tick)} ${round(v + tick)}L${round(x + tick)} ${round(v - tick)}`, stroke);
      }
      for (let i = 1; i < row.length; i++) label(x - tick * 1.1, (row[i - 1] + row[i]) / 2, mm(row[i] - row[i - 1]), true);
    });
  }
  return `<g class="plan-dimensions">${out.join("")}</g>`;
}

// 아래에 깔리는 부재부터 그린다: 슬래브 → 보 → 벽·기둥 → 창호·설비·마감.
const LAYER = { slab: 0, roof: 0, footing: 0, covering: 1, stair: 1, beam: 2, wall: 3, column: 4, plate: 4 };
const FILL_OPACITY = { slab: 0.42, roof: 0.42, footing: 0.42, covering: 0.32, stair: 0.6, beam: 0.7 };
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function floorPlanSvg({ meshes, classified, floorKey, methods, bounds, hidden = new Set(), title = el => el.name, dimensions = false, outline = false }) {
  if (!bounds) return null;
  const meshesById = new Map();
  for (const mesh of meshes ?? []) {
    const list = meshesById.get(mesh.expressID) ?? [];
    list.push(mesh);
    meshesById.set(mesh.expressID, list);
  }
  const onFloor = classified
    .filter(el => String(el.storeyIndex) === floorKey && methods.has(el.expressID) && !hidden.has(methods.get(el.expressID)))
    .sort((a, b) => (LAYER[a.category] ?? 5) - (LAYER[b.category] ?? 5));
  const [minX, minZ, maxX, maxZ] = bounds;
  const pad = Math.max(maxX - minX, maxZ - minZ) * 0.04;
  // 치수가 있으면 네 변에 자리를 더 둔다. unit = 치수 글자·간격의 기준 크기(m).
  const dimUnit = Math.max(maxX - minX, maxZ - minZ) * 0.022;
  const extra = dimensions ? dimUnit * 2.4 : 0;
  const vb = [minX - pad - extra, minZ - pad - extra, maxX - minX + 2 * (pad + extra), maxZ - minZ + 2 * (pad + extra)].map(round);
  const paths = [];
  for (const el of onFloor) {
    const d = (meshesById.get(el.expressID) ?? []).map(meshPlanPath).join("");
    if (!d) continue;
    const key = methods.get(el.expressID);
    const opacity = FILL_OPACITY[el.category] ?? 0.92;
    // 삼각형 경계선이 보이지 않도록 불투명하게 칠한 뒤 부재 단위로 투명도를 준다.
    paths.push(`<g data-map-element="${esc(el.expressID)}" opacity="${opacity}"><path d="${d}" fill="${MAP_COLOR[key]}" stroke="${MAP_COLOR[key]}" stroke-width=".6" vector-effect="non-scaling-stroke" stroke-linejoin="round"><title>${esc(title(el))} · ${esc(MAP_LABEL[key])}</title></path></g>`);
  }
  if (outline) {
    // 부재 경계: 벽·기둥·보 등은 평면 투영의 볼록 껍질을 같은 색을 어둡게 한 가는 선으로 긋는다
    // (삼각형 면 경계가 보이지 않게). 모양이 오목한 슬래브는 테두리를 긋지 않는다. Revit 층별 평면과 같은 표현.
    for (const el of onFloor) {
      if (["slab", "roof", "footing", "covering"].includes(el.category)) continue;
      const points = [];
      for (const mesh of meshesById.get(el.expressID) ?? []) {
        const p = mesh.positions ?? [];
        const step = Math.max(1, Math.ceil(p.length / 3 / 400));
        for (let i = 0; i + 2 < p.length; i += 3 * step) if (Number.isFinite(p[i]) && Number.isFinite(p[i + 2])) points.push([p[i], p[i + 2]]);
      }
      const ring = points.length >= 3 ? hull(points) : [];
      if (ring.length >= 3) paths.push(`<path d="M${ring.map(q => `${round(q[0])} ${round(q[1])}`).join("L")}Z" fill="none" stroke="${darken(MAP_COLOR[methods.get(el.expressID)])}" stroke-width=".45" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`);
    }
  }
  // 이 층 부재의 외곽과 기둥 중심으로 치수를 만든다.
  let dimensionLayer = "";
  if (dimensions && onFloor.length) {
    const floorIds = new Set(onFloor.map(el => el.expressID));
    const ext = planBounds(meshes, floorIds);
    const axes = planGrid(meshes, onFloor);
    if (ext) dimensionLayer = dimensionSvg(ext, { xs: axes?.xs.map(a => a.value) ?? [], zs: axes ? axes.ys.map(a => a.value).sort((a, b) => a - b) : [] }, dimUnit);
  }
  // 축척 막대: 건물 폭의 약 1/5에 맞춘 1·2·5·10 단위 길이.
  const span = vb[2] / 5;
  const unit = [1, 2, 5, 10, 20, 50, 100].find(v => v >= span * 0.6) ?? 100;
  const sx = vb[0] + pad * 0.6, sy = vb[1] + vb[3] - pad * 0.45;
  const scale = `<g class="plan-scale"><path d="M${round(sx)} ${round(sy)}h${unit}" stroke="#2b3138" stroke-width="2" vector-effect="non-scaling-stroke"/>${svgText(sx + unit + pad * 0.2, sy, pad * 0.55, `${unit} m`, 'dominant-baseline="middle" fill="#2b3138"')}</g>`;
  return {
    count: paths.length,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(" ")}" preserveAspectRatio="xMidYMid meet" role="img" font-family="Malgun Gothic, Apple SD Gothic Neo, Noto Sans KR, sans-serif"><rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="#f7f8f6"/>${dimensionLayer}${paths.join("")}${scale}</svg>`,
  };
}
