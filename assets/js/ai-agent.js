// AI 추천: 유사 사례 검색(k-최근접) + 규칙 체크리스트 + LLM 에이전트(도구 호출).
// 숫자는 모두 사이트 계산(planOptions)과 사례 DB에서 나오고, LLM은 도구를 불러 근거를 모으고 설명만 한다.
import { planOptions, structMethodLabel, equipmentMode, EQUIPMENT, SITES, OBJECTIVES, STRUCT_GROUPS } from "./scenario.js?v=haul-c2-20261209";

export const CASE_EQUIPMENT = {
  mounted: "탑재 장비 + 크레인 (상층에 올려 위에서부터 압쇄)",
  large: "지상 대형 장비 압쇄",
  small: "소형 지상 장비",
  mixed: "소형·대형 지상 장비 병행",
  manual: "인력·소형 공구 위주",
  unknown: "장비 미상",
};
const STRUCTURE_LABEL = { rc: "철근콘크리트", steel: "철골", masonry: "조적", other: "기타·혼합" };
const SITE_LABEL = { ...SITES, unknown: "미상" };
export const ASBESTOS_LABEL = { detected: "검출", not_detected: "불검출", exempt: "조사 비대상", unknown: "미기재" };

const known = v => v != null && v !== "" && v !== "unknown" && Number.isFinite(Number(v)) && Number(v) > 0;

// 대상 건물 특징. q는 derive()의 물량 객체.
export function targetOf(q) {
  return {
    structure: q.structure ?? "rc",
    floors: Number(q.floors) || null,
    area_m2: Number(q.area_m2) || null,
    height_m: Number(q.height) || null,
    site: q.site ?? "unknown",
    equipment: equipmentMode(q),
  };
}

// 가중 거리. 둘 중 하나라도 값이 없는 항목은 빼고 평균을 낸다(사례 자료가 들쭉날쭉해서).
const FEATURES = [
  { key: "area_m2", label: "연면적", w: 3, d: (a, b) => Math.min(1, Math.abs(Math.log10(a) - Math.log10(b)) / 1.0), show: v => `${Math.round(v).toLocaleString("ko-KR")}㎡`, numeric: true },
  { key: "floors", label: "층수", w: 3, d: (a, b) => Math.min(1, Math.abs(a - b) / Math.max(4, a, b)), show: v => `${v}층`, numeric: true },
  { key: "structure", label: "구조", w: 2, d: (a, b) => (a === b ? 0 : 1), show: v => STRUCTURE_LABEL[v] ?? v },
  { key: "height_m", label: "높이", w: 1, d: (a, b) => Math.min(1, Math.abs(a - b) / Math.max(10, a, b)), show: v => `${Number(v).toFixed(1)}m`, numeric: true },
  { key: "site", label: "대지 여건", w: 1, d: (a, b) => (a === b ? 0 : 1), show: v => SITE_LABEL[v] ?? v },
];

// 완료 공사 실적(기성·정산 서류)을 AI가 쓰기 좋게 줄인다. 범위가 다를 수 있어 총액보다 비율·단가를 앞세운다.
export function actualDigest(actual) {
  if (!actual || typeof actual !== "object") return null;
  const n = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
  const direct = n(actual.direct_won), supply = n(actual.supply_won), design = n(actual.waste_design_t), weighed = n(actual.waste_actual_t);
  return {
    source: String(actual.source ?? ""), scope: String(actual.scope ?? ""),
    direct_manwon: direct && Math.round(direct / 1e4), supply_manwon: supply && Math.round(supply / 1e4),
    indirect_rate_pct: n(actual.indirect_rate) && Math.round(actual.indirect_rate * 1000) / 10,
    waste_design_t: design, waste_actual_t: weighed,
    waste_increase_pct: design && weighed ? Math.round((weighed / design - 1) * 1000) / 10 : null,
    direct_won_per_waste_t: direct && weighed ? Math.round(direct / weighed) : null,
    waste_stream: actual.waste_stream ?? null,
    disposal_included: actual.disposal_included ?? null,
  };
}

// 실적이 있는 사례 전부(유사도와 무관). AI가 계획값을 실제 결과와 견줄 때 쓴다.
export function actualRecords(cases) {
  return cases.filter(c => c.actual).map(c => ({ id: c.id, name: c.name, area_m2: c.area_m2 ?? null, floors: c.floors ?? null,
    structure: STRUCTURE_LABEL[c.structure] ?? c.structure, actual: actualDigest(c.actual), note: String(c.note ?? "").slice(0, 400) }));
}

// 이보다 낮으면 ‘비슷한 사례’가 아니라 가장 가까운 참고 사례로만 다룬다.
// shortcut: 사례 12건에서 비슷한 경우(71~87%)와 아닌 경우(29~53%)를 가른 값, 사례가 늘면 다시 정한다.
export const SIMILAR_MIN = 0.6;

export function similarCases(target, cases, k = 3) {
  const rows = [];
  for (const c of cases) {
    if (!known(c.area_m2) && !known(c.floors)) continue;
    let sum = 0, weight = 0;
    const reasons = [];
    for (const f of FEATURES) {
      const a = target[f.key], b = c[f.key];
      const ok = f.numeric ? known(a) && known(b) : a && b && a !== "unknown" && b !== "unknown";
      if (!ok) continue;
      const dist = f.d(f.numeric ? Number(a) : a, f.numeric ? Number(b) : b);
      sum += f.w * dist; weight += f.w;
      reasons.push({ label: f.label, close: dist <= 0.25, text: `${f.show(b)} (대상 ${f.show(a)})` });
    }
    if (weight < 3) continue; // 비교 항목이 너무 적으면 유사도를 믿기 어렵다
    rows.push({
      id: c.id, name: c.name, similarity: 1 - sum / weight, weak: 1 - sum / weight < SIMILAR_MIN, compared: weight,
      structure: c.structure, floors: c.floors ?? null, area_m2: c.area_m2 ?? null, site: c.site ?? "unknown",
      equipment: c.equipment ?? "unknown", approach: CASE_EQUIPMENT[c.equipment] ?? CASE_EQUIPMENT.unknown,
      total_days: c.total_days ?? null, structure_days: c.structure_days ?? null,
      note: String(c.note ?? ""), source: c.source ?? "", reasons,
      actual: actualDigest(c.actual), budget_manwon: known(c.budget_won) ? Math.round(c.budget_won / 1e4) : null,
      methods: Array.isArray(c.methods) ? c.methods : [], equipment_plan: c.equipment_plan ?? "",
      asbestos: ASBESTOS_LABEL[c.asbestos] ?? null, asbestos_note: c.asbestos_note ?? "",
      waste_plan_t: c.waste_plan_t ?? null, year_built: c.year_built ?? null,
      adjacent_min_m: c.adjacent_min_m ?? null, site_basis: c.site_basis ?? "", pages: c.plan_pages ?? "",
    });
  }
  return rows.sort((a, b) => b.similarity - a.similarity).slice(0, k);
}

const man = v => Math.round(v / 10000);
const planRow = (o, crush) => ({
  label: o.label,
  structure: Object.fromEntries(STRUCT_GROUPS.map(g => [g.label, structMethodLabel(o.plan.structure?.[g.key] ?? "crush")])),
  vs_crush_manwon: man(o.delta),
  recovery_pct: Math.round(o.rate * 1000) / 10,
  co2_reduction_t: Math.round((crush.carbon.net - o.co2) * 10) / 10,
  days: Math.round(o.days * 10) / 10,
});
// AI가 고를 수 있는 후보(현재 조건에서 계산된 조합). entries = [{ tag, option }]
export function candidateRows(entries, crush) {
  const rows = [];
  for (const { tag, option } of entries) {
    if (!option) continue;
    const found = rows.find(r => r.option === option || r.label === option.label);
    if (found) { if (tag && !found.tags.includes(tag)) found.tags.push(tag); continue; }
    rows.push({ id: `P${rows.length + 1}`, tags: tag ? [tag] : [], option, ...planRow(option, crush) });
  }
  return rows;
}

export function planDigest(plans, n = 5) {
  // 근거가 부족해 참고로만 두는 조합(plans.candidates 밖)은 순위에서 뺀다. 추천안을 맨 앞에 둔다.
  const pool = (plans.candidates ?? plans.options).filter(o => o !== plans.best);
  const ranked = [plans.best, ...pool.sort((a, b) => a.score - b.score)];
  return {
    objective: OBJECTIVES[plans.objective],
    combinations: plans.options.length,
    best: planRow(plans.best, plans.crush),
    top: ranked.slice(0, n).map(o => planRow(o, plans.crush)),
    crush_baseline: { total_manwon: man(plans.crush.total), recovery_pct: Math.round(plans.crush.recovery.rate * 1000) / 10, days: Math.round(plans.crush.days * 10) / 10 },
  };
}

export function buildingSummary(q, review = []) {
  const t = targetOf(q);
  return {
    structure: STRUCTURE_LABEL[t.structure] ?? t.structure,
    floors: t.floors, area_m2: t.area_m2 && Math.round(t.area_m2), height_m: t.height_m && Math.round(t.height_m * 10) / 10,
    basement_floors: q.basementFloors ?? 0,
    site: SITE_LABEL[t.site] ?? t.site, equipment: EQUIPMENT[t.equipment] ?? t.equipment,
    concrete_m3: q.concrete_m3 ? Math.round(q.concrete_m3) : null,
    asbestos: { present: "있음", absent: "없음" }[q.asbestosStatus] ?? "미확인",
    blast_allowed: q.blastAllowed === true,
    open_input_checks: review.slice(0, 6),
  };
}

// 규칙 체크리스트. level: must(법·안전) / caution(공법·현장) / data(입력·근거)
export function checklist({ q, plans, similar = [], review = [], audit = null }) {
  const items = [];
  const add = (level, status, title, detail, basis) => items.push({ level, status, title, detail, basis });
  const t = targetOf(q);
  const usedMethods = new Set(STRUCT_GROUPS.map(g => plans?.best.plan.structure?.[g.key] ?? "crush"));
  const floorsTotal = (t.floors ?? 0) + (q.basementFloors ?? 0);

  if (!t.area_m2 || !t.height_m || !t.floors) {
    add("must", "todo", "해체 허가·신고 구분", "연면적·높이·층수를 모두 확인해야 허가 대상인지 신고 대상인지 가릴 수 있습니다.", "건축물관리법 제30조");
  } else if (t.area_m2 < 500 && t.height_m < 12 && floorsTotal <= 3) {
    add("must", "ok", "해체 신고 대상 가능성", `연면적 ${Math.round(t.area_m2)}㎡ · 높이 ${t.height_m.toFixed(1)}m · ${floorsTotal}개 층으로 소규모 기준(500㎡ 미만·12m 미만·3개 층 이하)에 들어갑니다. 신고도 해체계획서 검토가 필요합니다.`, "건축물관리법 제30조 (관할 허가권자 확인)");
  } else {
    add("must", "todo", "해체 허가 대상 · 해체공사감리자 지정", `연면적 ${Math.round(t.area_m2)}㎡ · 높이 ${t.height_m.toFixed(1)}m · ${floorsTotal}개 층으로 소규모 신고 기준을 넘습니다. 해체계획서 허가와 감리자 지정이 필요합니다.`, "건축물관리법 제30·31조 (관할 허가권자 확인)");
  }
  if (q.asbestosStatus === "present") add("must", "todo", "석면 해체·제거 선행", "석면 해체·제거업자가 먼저 제거하고, 제거 완료 후 본 해체에 들어가야 합니다.", "산업안전보건법");
  else if (q.asbestosStatus === "absent") add("must", "ok", "석면 조사 완료", "석면 없음으로 입력되어 있습니다.", "입력값");
  else {
    const seen = similar.filter(c => !c.weak && (c.asbestos === "검출" || c.asbestos === "불검출"));
    const hit = seen.filter(c => c.asbestos === "검출");
    const evidence = seen.length ? ` 비슷한 사례 ${seen.length}건 중 ${hit.length}건에서 석면이 검출됐습니다${hit.length ? `(${hit.map(c => c.name).join(", ")})` : ""}.` : "";
    add("must", hit.length ? "warn" : "todo", "석면 조사 결과 확인", `석면 조사 결과가 입력되지 않았습니다. 준공연도가 오래된 건물은 석면 자재 가능성이 높습니다.${evidence}`, "산업안전보건법 · 해체계획서 사례 DB");
  }
  add("must", "todo", "환경 신고 (착공 전)", "규모에 따라 비산먼지 발생사업 신고, 특정공사 사전신고(소음·진동), 건설폐기물 처리계획 신고 대상인지 확인하세요. 학교·공동주택 부지 50m 이내면 관리가 강화됩니다.", "대기환경보전법 · 소음·진동관리법 · 건설폐기물법");

  if (t.equipment === "mounted") add("caution", "warn", "탑재 장비 하중 검토", "굴착기를 상층 슬래브에 올리므로 장비 하중을 지지하는 동바리 보강과 크레인 양중 계획이 필요합니다.", "해체계획서 작성 기준");
  else if ((t.height_m ?? 0) > 10 || (t.floors ?? 0) >= 5) add("caution", "warn", "장비 도달 높이", `높이 ${t.height_m ? t.height_m.toFixed(1) + "m" : "미상"} · ${t.floors ?? "?"}층입니다. 지상 장비 작업 반경을 넘으면 롱붐 장비나 탑재 장비 + 크레인 방식을 검토하세요.`, "해체계획서 작성 기준");
  if (t.site === "tight" || t.site === "restricted") add("caution", "warn", "인접 건물·보행자 보호", "협소·도심 대지입니다. 낙하물 방지망·방음벽·살수, 인접 건물 사전 조사와 소음·진동 계측을 계획하세요.", "해체계획서 작성 기준");
  if (usedMethods.has("blast")) add("caution", "warn", "발파 조건", "화약류 사용 허가, 주변 이격거리와 진동 영향 평가, 대피·통제 계획이 필요합니다.", "총포·도검·화약류 등의 안전관리에 관한 법률");
  if (usedMethods.has("topple")) add("caution", "warn", "전도 방향·충격", "벽·기둥을 넘어뜨릴 공간과 방향을 확보하고, 전도 충격으로 인한 진동·비산을 관리하세요.", "해체계획서 작성 기준");
  if (usedMethods.has("cut")) add("caution", "warn", "절단 부재 인양", "와이어쏘 절단 후 크레인 인양 중량과 작업 반경, 절단 순서에 따른 임시 지지를 확인하세요.", "해체계획서 작성 기준");
  if (q.basementIncluded) add("caution", "warn", "지하부 해체", "흙막이·되메우기, 인접 지반 침하와 지하수 처리 계획이 필요합니다.", "해체계획서 작성 기준");
  if (plans?.best.plan.finish || plans?.best.plan.services || plans?.best.plan.metal) {
    add("caution", "warn", "선철거 순서", "내장재·설비·금속을 먼저 분리한 뒤 구조체를 상층부터 해체해야 분리 반출 효과가 납니다. 분리 반출용 적치 공간을 확보하세요.", "추천 조합");
  }

  const cheonmasan = similar.find(c => c.id === "cheonmasan" && !c.weak);
  add("data", "warn", "폐기물 발생량 여유", `계획 물량보다 실제 계근량이 크게 늘 수 있습니다(천마산 사례: 설계 550t → 실적 792t, +44%).${cheonmasan ? " 이 건물과 비슷한 사례입니다." : ""} 처리 용역 물량과 반출 횟수에 여유를 두세요.`, "천마산 야영교육장 2025.4 실적");
  const top = similar[0];
  if (top?.weak) {
    add("data", "warn", "비슷한 사례 부족", `사례 DB에 유사도 ${Math.round(SIMILAR_MIN * 100)}% 이상인 사례가 없습니다(가장 가까운 ${top.name} ${Math.round(top.similarity * 100)}%). 사례는 참고만 하고, 추천은 물량·단가 계산과 현장 조건으로 판단하세요.`, "해체계획서 사례 DB");
  } else if (top && top.equipment !== "unknown" && top.equipment !== t.equipment) {
    add("data", "warn", "유사 사례와 다른 장비 계획", `가장 비슷한 사례(${top.name})는 '${top.approach}' 방식이었습니다. 현재 가정은 '${EQUIPMENT[t.equipment] ?? t.equipment}'입니다.`, top.source);
  }
  const assumedMethods = [...usedMethods].filter(m => !["crush", "mech"].includes(m));
  if (audit?.assumed?.length) add("data", "warn", "가정 단가 포함", `추천 조합의 ${audit.methods.map(structMethodLabel).join("·")} 공법 단가에 가정값 ${audit.assumed.length}개가 들어 있습니다. 견적으로 확인하세요.`, "단가 출처");
  else if (assumedMethods.length) add("data", "warn", "가정 단가 포함", `추천 조합의 ${assumedMethods.map(structMethodLabel).join("·")} 공법 단가에는 공개 단가가 아닌 가정값이 들어 있습니다. 견적으로 확인하세요.`, "단가 출처");
  if (audit?.flips?.length) add("data", "warn", "1위가 바뀔 수 있는 조건", audit.flips.slice(0, 2).map(f => `${f.label} ${f.value}${f.unit ?? ""} → ${f.best}`).join(" / "), "추천 근거 점검");
  for (const text of review.slice(0, 4)) add("data", "todo", "입력 확인", text, "사이트 계산 점검");
  return items;
}

// LLM 없이도 같은 형식의 요약을 만든다(서버 미연결·오류 대비).
export function fallbackReport({ summary, similar, digest, items, pick }) {
  const lines = [];
  lines.push("## 이 건물과 비슷한 사례");
  if (similar.length) {
    if (similar[0].weak) lines.push(`- 유사도 ${Math.round(SIMILAR_MIN * 100)}% 이상인 사례가 없습니다. 아래는 가장 가까운 참고 사례입니다.`);
    for (const c of similar) lines.push(`- **${c.name}** (유사도 ${Math.round(c.similarity * 100)}%${c.weak ? ", 참고" : ""}) — ${c.approach}${c.total_days ? `, 계획 ${c.total_days}작업일` : ""}`);
  } else lines.push("- 비교할 수 있는 사례가 없습니다.");
  lines.push("", "## 추천 공법");
  const b = pick ? { ...digest.best, ...planRow(pick.option, pick.crush) } : digest.best;
  const methods = [...new Set(Object.values(b.structure))];
  lines.push(pick ? `- ${digest.combinations}개 조합 중 환경·회수 절충 규칙으로 고른 후보: **${b.label}**` : `- ${digest.combinations}개 조합 중 1위(${digest.objective}): **${b.label}**`);
  lines.push(`- 구조체: ${methods.length === 1 ? methods[0] : Object.entries(b.structure).map(([g, m]) => `${g} ${m}`).join(", ")}`);
  lines.push(`- 일괄 압쇄 대비 ${b.vs_crush_manwon >= 0 ? "+" : ""}${b.vs_crush_manwon.toLocaleString("ko-KR")}만 원, 고품질 회수율 ${b.recovery_pct}%, 탄소 ${b.co2_reduction_t}t 감축, 공기 ${b.days}일`);
  lines.push("", "## 꼭 확인할 점");
  for (const it of items.filter(i => i.status !== "ok").slice(0, 5)) lines.push(`- **${it.title}**: ${it.detail}`);
  lines.push("", "## 최종 추천안");
  const top = similar[0];
  lines.push(`${summary.floors ?? "?"}층 ${summary.structure} 건물로 ${top && !top.weak ? `${top.name} 사례와 가장 비슷합니다. ` : ""}**${b.label}** 조합을 추천합니다. 위 확인 항목을 해결한 뒤 견적으로 단가를 확정하세요.`);
  return lines.join("\n");
}

/* ---------------- LLM 에이전트 ---------------- */
export const SYSTEM_PROMPT = `당신은 건축물 해체공사 공법 검토를 돕는 AI입니다. 한국어로 답합니다.
규칙:
- 금액·회수율·탄소·공기 같은 숫자는 반드시 도구 결과나 주어진 자료에서만 가져옵니다. 숫자를 지어내지 않습니다.
- 사례를 말할 때는 사례 이름을 밝히고, 사례 수가 적어(현재 십여 건) 유사도는 참고용임을 한 번 언급합니다.
- weak가 true인 사례(유사도 60% 미만)는 ‘비슷한 사례’라고 부르지 않고 ‘가장 가까운 참고 사례’로만 언급하며, 추천 공법·장비의 근거로 쓰지 않습니다. 모든 사례가 weak이면 ‘이 건물과 비슷한 사례’ 항목에 비슷한 사례가 없다고 먼저 밝힙니다.
- 추천 조합은 반드시 candidates(현재 조건에서 계산된 후보) 중에서 골라 choose_plan 도구로 한 번 지정합니다. 비용만 보지 말고 회수율·탄소·공기, 체크리스트의 현장 조건, 유사 사례의 공법을 함께 따져 고릅니다.
- 조건에 따라 결론이 바뀌는지 궁금하면 evaluate_methods 도구로 조건(발파 허용, 대지 여건, 목적)을 바꿔 다시 계산해 확인합니다. 최대 3번까지만 부릅니다.
- 사례의 methods(계획 공법), equipment_plan(장비), asbestos(석면), site_basis(대지 여건 근거), waste_plan_t(계획 폐기물량)는 해체계획서 원문 값입니다. 추천 공법과 꼭 확인할 점을 쓸 때 비슷한 사례가 실제로 고른 공법·장비를 근거로 들고, 사례 이름과 쪽(pages)을 함께 밝힙니다.
- 사례에 actual(완료 공사 실적)이 있으면 계획 대비 실제 차이(폐기물 증가율, 간접비 요율, 폐기물 1t당 직접공사비 등)를 근거로 씁니다. 실적의 범위(scope)가 계획서·대상과 다르면 총액은 비교하지 않고 비율·단가만 쓰며, 실적 자료가 아직 몇 건뿐이라는 점을 밝힙니다. get_actual_records 도구로 유사도와 관계없이 실적 전부를 볼 수 있습니다.
- 법령은 체크리스트에 있는 내용만 언급하고, 최종 판단은 관할 허가권자 확인이 필요하다고 씁니다.
- 마지막 답은 아래 네 제목을 그대로 쓰고, 전체 350단어 안팎으로 씁니다. 각 항목은 짧은 글머리표로 씁니다.
## 이 건물과 비슷한 사례
## 추천 공법
## 꼭 확인할 점
## 최종 추천안
최종 추천안은 choose_plan으로 고른 조합 이름을 그대로 써서 "○○ 조합을 추천합니다"로 시작하는 2~3문장이고, 결론이 뒤집히는 조건이 있으면 함께 씁니다.`;

export const AGENT_TOOLS = [
  { name: "get_building_summary", description: "IFC에서 읽은 대상 건물 정보(구조, 층수, 연면적, 높이, 대지 여건, 장비, 석면, 미확인 입력)를 돌려준다." },
  { name: "find_similar_cases", description: "해체계획서 사례 DB에서 대상 건물과 비슷한 사례를 유사도 순으로 돌려준다. 각 사례의 장비 방식, 작업일, 메모 포함.",
    parameters: { type: "OBJECT", properties: { k: { type: "INTEGER", description: "돌려줄 사례 수 (1~5)" } } } },
  { name: "get_actual_records", description: "완료된 해체공사 실적(기성·정산 서류)이 있는 사례를 유사도와 관계없이 모두 돌려준다. 직접공사비, 간접비 요율, 설계 대비 실제 폐기물량, 범위 차이 메모 포함." },
  { name: "evaluate_methods", description: "사이트 계산 엔진으로 부재별 해체 공법 조합(구조체 압쇄·브레이커·절단·전도·발파 + 비구조 분리 여부)을 모두 계산해 상위 조합을 돌려준다. 조건을 바꿔 다시 계산할 수 있다.",
    parameters: { type: "OBJECT", properties: {
      blast_allowed: { type: "BOOLEAN", description: "발파 해체를 허용할지 (주변 이격·진동 여건이 확인된 경우만)" },
      site: { type: "STRING", enum: ["wide", "normal", "tight", "restricted"], description: "대지 여건" },
      objective: { type: "STRING", enum: ["balance", "cost", "recovery"], description: "순위 기준: 균형, 순비용 최소, 재활용 최대" },
    } } },
  { name: "get_checklist", description: "법규·안전·공법·데이터 측면의 주의사항 체크리스트를 돌려준다." },
];

// 후보 id가 바뀌므로 choose_plan은 실행할 때마다 만든다.
export function agentTools(ctx) {
  const ids = (ctx.candidates ?? []).map(c => c.id);
  if (!ids.length) return AGENT_TOOLS;
  return [...AGENT_TOOLS, { name: "choose_plan", description: "최종 추천할 조합을 후보 목록(candidates)의 id로 지정한다. 최종 답을 쓰기 전에 반드시 한 번 부른다.",
    parameters: { type: "OBJECT", properties: {
      plan_id: { type: "STRING", enum: ids, description: "후보 id" },
      reason: { type: "STRING", description: "이 조합을 고른 이유 한두 문장 (비용·회수율·탄소·현장 조건·유사 사례 근거)" },
    }, required: ["plan_id", "reason"] } }];
}
const candidateView = ({ option, ...row }) => row;

export function runTool(name, args, ctx) {
  if (name === "choose_plan") {
    const row = (ctx.candidates ?? []).find(c => c.id === args?.plan_id);
    if (!row) return { error: "후보 목록에 없는 id입니다." };
    ctx.choice = { id: row.id, label: row.label, reason: String(args?.reason ?? "").slice(0, 400) };
    return { ok: true, chosen: row.label };
  }
  if (name === "get_building_summary") return ctx.summary;
  if (name === "find_similar_cases") {
    const k = Math.max(1, Math.min(5, Number(args?.k) || 3));
    return similarCases(ctx.target, ctx.cases, k).map(({ reasons, note, ...c }) => ({ ...c, similarity_pct: Math.round(c.similarity * 100), note: note.slice(0, 280), matched: reasons.filter(r => r.close).map(r => r.label) }));
  }
  if (name === "get_actual_records") return actualRecords(ctx.cases);
  if (name === "evaluate_methods") {
    const q2 = { ...ctx.q };
    if (typeof args?.blast_allowed === "boolean") q2.blastAllowed = args.blast_allowed;
    if (args?.site && SITES[args.site]) q2.site = args.site;
    const objective = OBJECTIVES[args?.objective] ? args.objective : ctx.objective;
    const digest = planDigest(planOptions(q2, ctx.p, objective), 3);
    return { conditions: { blast_allowed: q2.blastAllowed === true, site: SITE_LABEL[q2.site] ?? q2.site, objective: OBJECTIVES[objective] }, ...digest };
  }
  if (name === "get_checklist") return ctx.items.map(({ level, status, title, detail }) => ({ level, status, title, detail }));
  return { error: `알 수 없는 도구: ${name}` };
}

export const TOOL_LABEL = {
  get_building_summary: "건물 정보 확인",
  find_similar_cases: "유사 사례 조회",
  get_actual_records: "완료 공사 실적 조회",
  evaluate_methods: "공법 조합 재계산",
  get_checklist: "체크리스트 확인",
  choose_plan: "추천 조합 선택",
};

export const PROVIDERS = { gemini: "Gemini", claude: "Claude" };

// Gemini 스키마(대문자 type)를 Claude용 JSON Schema(소문자 type)로 바꾼다.
function toJsonSchema(schema) {
  if (Array.isArray(schema)) return schema.map(toJsonSchema);
  if (!schema || typeof schema !== "object") return schema;
  return Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, k === "type" && typeof v === "string" ? v.toLowerCase() : toJsonSchema(v)]));
}
export function claudeTools(ctx) {
  return agentTools(ctx).map(t => ({ name: t.name, description: t.description, input_schema: t.parameters ? toJsonSchema(t.parameters) : { type: "object", properties: {} } }));
}

function firstMessage(ctx) {
  return `대상 건물을 검토해 해체 공법을 추천해 주세요. 먼저 정리된 자료입니다.\n${JSON.stringify({
    building: ctx.summary,
    candidates: (ctx.candidates ?? []).map(candidateView),
    similar_cases: runTool("find_similar_cases", { k: 3 }, ctx),
    actual_records_count: (ctx.cases ?? []).filter(c => c.actual).length,
    current_ranking: ctx.digest,
    checklist: runTool("get_checklist", {}, ctx),
  })}\n필요하면 도구로 조건을 바꿔 확인한 뒤 최종 답을 써 주세요.`;
}
function callTool(name, args, ctx, onEvent) {
  onEvent({ type: "tool", name, args });
  let result;
  try { result = runTool(name, args, ctx); } catch (e) { result = { error: e.message }; }
  onEvent({ type: "tool-done", name, args, result });
  return result;
}

// 중계 서버(Cloudflare Worker)에 provider를 붙여 보내면 서버가 해당 키로 전달한다. 도구 호출을 받으면 실행해 돌려주고 반복한다.
export async function runAgent({ endpoint, ctx, provider = "gemini", onEvent = () => {}, fetchImpl = fetch, maxTurns = 6, signal }) {
  ctx.choice = null;
  const post = async body => {
    const res = await fetchImpl(endpoint, { method: "POST", headers: { "content-type": "application/json" }, signal, body: JSON.stringify({ provider, ...body }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || `AI 서버 오류 (${res.status})`);
    return data;
  };
  const finish = (text, turn) => {
    if (!text) throw new Error("AI가 빈 답을 보냈습니다.");
    return { text, turns: turn + 1, choice: ctx.choice, provider };
  };
  if (provider === "claude") {
    const messages = [{ role: "user", content: firstMessage(ctx) }];
    const tools = claudeTools(ctx);
    for (let turn = 0; turn < maxTurns; turn++) {
      const data = await post({ system: SYSTEM_PROMPT, messages, tools, max_tokens: 4096 }); // 최신 Claude 모델은 temperature를 거절한다(400)
      const blocks = Array.isArray(data?.content) ? data.content : [];
      const calls = blocks.filter(b => b.type === "tool_use");
      if (!calls.length) return finish(blocks.filter(b => b.type === "text").map(b => b.text).join("").trim(), turn);
      messages.push({ role: "assistant", content: blocks });
      messages.push({ role: "user", content: calls.map(call => ({
        type: "tool_result", tool_use_id: call.id, content: JSON.stringify(callTool(call.name, call.input ?? {}, ctx, onEvent)),
      })) });
    }
  } else {
    const contents = [{ role: "user", parts: [{ text: firstMessage(ctx) }] }];
    const tools = [{ functionDeclarations: agentTools(ctx) }];
    for (let turn = 0; turn < maxTurns; turn++) {
      const data = await post({ systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }, contents, tools, generationConfig: { temperature: 0.3, maxOutputTokens: 4096 } });
      const content = data?.candidates?.[0]?.content;
      const parts = content?.parts ?? [];
      const calls = parts.filter(p => p.functionCall);
      if (!calls.length) return finish(parts.filter(p => p.text && !p.thought).map(p => p.text).join("").trim(), turn);
      contents.push(content); // 생각 서명(thoughtSignature)까지 그대로 돌려줘야 한다
      contents.push({ role: "user", parts: calls.map(({ functionCall: call }) => ({ functionResponse: {
        name: call.name, ...(call.id ? { id: call.id } : {}), response: { result: callTool(call.name, call.args ?? {}, ctx, onEvent) },
      } })) });
    }
  }
  throw new Error("AI가 정해진 횟수 안에 답을 끝내지 못했습니다.");
}

// 제목·글머리표·굵게만 지원하는 안전한 마크다운 변환.
export function mdToHtml(text) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const out = [];
  let list = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    if (!bullet && list) { out.push("</ul>"); list = false; }
    if (!line) continue;
    const head = /^#{1,4}\s+(.*)$/.exec(line);
    if (head) out.push(`<h3>${inline(head[1])}</h3>`);
    else if (bullet) { if (!list) { out.push("<ul>"); list = true; } out.push(`<li>${inline(bullet[1])}</li>`); }
    else out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push("</ul>");
  return out.join("");
}

// AI 분석 진행률(%) 추정: 사이트 계산 단계 0~20%, AI 단계 20~97%, 끝나면 100%.
// AI 단계는 도구 호출 5번(4개 도구 + 추천 조합 선택)과 마지막 답 1번을 기본 6칸으로 보고,
// 지금 칸 안에서는 기다린 시간만큼 천천히 차오르되 다음 칸을 넘지 않는다.
export const AI_PROGRESS_UNITS = 6;
export function aiProgress({ phase, localDone = 0, localTotal = 1, callsDone = 0, waitingMs = 0, done = false }) {
  if (done) return 100;
  if (phase !== "agent") return Math.round(2 + 18 * Math.min(1, localDone / Math.max(1, localTotal)));
  const expected = Math.max(AI_PROGRESS_UNITS, callsDone + 2);
  const creep = Math.min(0.92, 1 - Math.exp(-waitingMs / 7000));
  return Math.min(97, Math.round(20 + 77 * (callsDone + creep) / expected));
}
