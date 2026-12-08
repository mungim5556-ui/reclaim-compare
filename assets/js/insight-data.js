// 데이터 인사이트용 가상 건물 데이터셋 생성.
// 건물 조건(용도·연면적·층수·대지·품 산정 방식)과 불확실 단가를 무작위로 바꿔 가며
// 건물마다 부재별 공법 1,000개 조합을 최적화하고, 그 결과(최적 조합)를 한 행으로 남긴다.
import { DEFAULT_CONCRETE_CASE, planOptions, quantitiesFromArea, paramValues, PRESS_FINISH_BASELINE, STRUCT_GROUPS, PLAN_GROUPS } from "./scenario.js?v=ifc-assigned-input-20261207";
import { ifcServiceInventory } from "./service-salvage.js?v=service-recovery-20261123";
import { variables, mulberry32 } from "./sensitivity.js?v=ifc-assigned-input-20261207";

export const USAGE_FLOORS = {
  "단독주택": [1, 3], "공동주택": [3, 25], "비주거 RC": [2, 20], "비주거 철골": [1, 8], "비주거 SRC": [5, 30],
};
// 데이터셋에 남기는 단가 (학습 특성). 나머지 단가도 무작위로 바꾸지만 저장하지 않는다.
export const INSIGHT_PARAMS = ["sel_extra_carpenter", "sel_service_pd_per_t", "sel_metal_pd_per_t", "breaker_thin_per_m3", "wire_saw_per_m2", "sm_cut_dpure",
  "sm_topple_dcost", "sm_topple_fixed", "sm_blast_d10", "sm_blast_fixed", "price_scrap", "int_board_ratio", "int_board_m2_per_day",
  "int_tile_ratio", "crew_size", "indirect_per_day", "rebar_kg_per_m3", "sched_struct_m2_per_day", "excavator_per_h", "co2_mixed_residue"];
const triangular = (u, a, c, b) => {
  if (b <= a) return a;
  const f = (c - a) / (b - a);
  return u < f ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c));
};

// 면적 모드와 가상 건물이 구조용 강재 및 창호를 같은 방식으로 집계한다.
export function applyAreaMaterialQuantities(q, p, rates, usage, { steelTons, alM2, pvcM2 } = {}) {
  q.steelWork = q.structure === "steel" || /철골|SRC/.test(usage);
  if (q.steelWork) {
    if (steelTons != null) q.t.metal = steelTons;
    q.structuralSteelTons = steelTons ?? (q.rebarFromConcrete ? 0 : q.t.metal);
  }
  const home = /^(단독|공동)주택$/.test(usage);
  q.windowMode = "both";
  q.windowArea = alM2 != null || pvcM2 != null ? (alM2 ?? 0) + (pvcM2 ?? 0) : q.area_m2 * p.window_ratio;
  q.pvcFrameTons = (pvcM2 ?? (alM2 == null && home ? q.windowArea : 0)) * rates.perArea.window_frame;
  q.alFrameTons = (alM2 ?? (pvcM2 == null && !home ? q.windowArea : 0)) * rates.perArea.window_frame;
  q.windowGlassTons = q.windowArea * rates.perArea.window_glass;
  q.t.glass = Math.max(q.t.glass, q.windowGlassTons);
  q.t.aluminum = Math.max(q.t.aluminum, q.alFrameTons);
  q.t.resin = Math.max(q.t.resin, q.pvcFrameTons);
  return q;
}

export function areaJob(rates, { usage, area, floors, site, labor, blastAllowed = false }, p = paramValues(rates)) {
  const home = /^(단독|공동)주택$/.test(usage);
  const q = {
    ...quantitiesFromArea(area, usage, rates), added: {}, area_m2: area, floors, site, labor, equipment: "auto",
    finishBaseline: labor === "quantity" ? PRESS_FINISH_BASELINE : undefined, scope: "unknown",
    structure: "rc", scaffold: true, fixedComparison: true, blastAllowed, sortScope: "raw",
    serviceInventory: ifcServiceInventory([]), serviceProfile: home ? "home" : "nonres", concreteCase: DEFAULT_CONCRETE_CASE,
    workSchedule: { crush: {}, selective: {} }, concreteCut: { crush: {}, selective: {} }, overlap: 0, parallelGain: 0,
  };
  return applyAreaMaterialQuantities(q, p, rates, usage);
}

export function insightSnapshotMatches(data, params) {
  return data.baseRates != null && Object.entries(data.baseRates).every(([key, value]) => params[key] === value);
}

export function mainStructuralMethod(plan, groups = STRUCT_GROUPS.map(group => group.key)) {
  const counts = new Map();
  for (const group of groups) {
    const method = plan.structure?.[group] ?? "crush";
    counts.set(method, (counts.get(method) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "crush";
}

export function isStructurePredictionEligible(method, plans) {
  return plans.candidates.some(option => mainStructuralMethod(option.plan, plans.activeGroups) === method);
}

// 최적 조합 한 건을 데이터 행으로 요약
export function summarize(plans) {
  const { best, crush, options } = plans;
  const full = options.find(o => PLAN_GROUPS.every(g => !plans.available[g.key] || o.plan[g.key])
    && STRUCT_GROUPS.every(g => o.plan.structure?.[g.key] === "crush"));
  const finishOnly = options.find(o => o.plan.finish && !o.plan.services && !o.plan.metal
    && STRUCT_GROUPS.every(g => o.plan.structure?.[g.key] === "crush"));
  const methods = STRUCT_GROUPS.map(g => best.plan.structure?.[g.key] ?? "crush");
  const structMain = mainStructuralMethod(best.plan, plans.activeGroups);
  return {
    finish: Boolean(best.plan.finish), services: Boolean(best.plan.services), metal: Boolean(best.plan.metal),
    wall: methods[0], slab: methods[1], frame: methods[2], structMain,
    partial: Boolean(best.plan.finish || best.plan.services || best.plan.metal) && !(full && best === full),
    delta: best.delta, crushTotal: crush.total, rate: best.rate, crushRate: crush.recovery.rate,
    co2Saved: crush.carbon.net - best.result.carbon.net,
    fullDelta: full?.delta ?? null, fullCo2Saved: full ? crush.carbon.net - full.result.carbon.net : null,
    finishOnlyDelta: finishOnly?.delta ?? null,
  };
}

export function generateDataset(rates, { n = 600, seed = 7, objective = "balance", onProgress } = {}) {
  const base = paramValues(rates), vars = variables(rates), rnd = mulberry32(seed);
  const usages = Object.keys(USAGE_FLOORS).filter(u => rates.wasteUnits[u]);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const usage = usages[Math.floor(rnd() * usages.length)];
    const [f0, f1] = USAGE_FLOORS[usage];
    const floors = f0 + Math.floor(rnd() * (f1 - f0 + 1));
    const footprint = Math.exp(Math.log(150) + rnd() * (Math.log(2500) - Math.log(150)));
    const area = Math.round(footprint * floors);
    const siteDraw = rnd();
    const site = siteDraw < 0.15 ? "wide" : siteDraw < 0.6 ? "normal" : siteDraw < 0.85 ? "tight" : "restricted";
    const labor = rnd() < 0.5 ? "paper" : "quantity";
    // 발파는 주변 여건이 확인된 현장에서만 검토한다 (사이트 기본은 꺼짐). 가상 건물의 30%만 검토 대상으로 둔다.
    const blast = rnd() < 0.3;
    const p = { ...base };
    for (const v of vars) p[v.key] = triangular(rnd(), v.min, Math.min(v.max, Math.max(v.min, base[v.key])), v.max);
    const q = areaJob(rates, { usage, area, floors, site, labor, blastAllowed: blast }, p);
    const plans = planOptions(q, p, objective);
    rows.push({ id: i + 1, usage, area, floors, site, labor, blast, params: Object.fromEntries(INSIGHT_PARAMS.filter(k => k in p).map(k => [k, p[k]])), ...summarize(plans) });
    onProgress?.(i + 1, n);
  }
  return { version: 3, objective, seed, n, generatedAt: new Date().toISOString().slice(0, 10),
    concreteCase: DEFAULT_CONCRETE_CASE, baseRates: base,
    variables: vars.filter(v => INSIGHT_PARAMS.includes(v.key)).map(({ key, label, unit }) => ({ key, label, unit })), rows };
}
