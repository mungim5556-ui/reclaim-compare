// 데이터 인사이트용 가상 건물 데이터셋 생성.
// 건물 조건(용도·연면적·층수·대지·품 산정 방식)과 불확실 단가를 무작위로 바꿔 가며
// 건물마다 부재별 공법 1,000개 조합을 최적화하고, 그 결과(최적 조합)를 한 행으로 남긴다.
import { planOptions, quantitiesFromArea, paramValues, PRESS_FINISH_BASELINE, STRUCT_GROUPS, PLAN_GROUPS } from "./scenario.js?v=blastsite-20261205";
import { ifcServiceInventory } from "./service-salvage.js?v=service-recovery-20261123";
import { variables, mulberry32 } from "./sensitivity.js?v=insight-20261203";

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

// 앱의 면적 모드와 같은 입력으로 물량을 만든다
export function areaJob(rates, { usage, area, floors, site, labor }) {
  const home = /^(단독|공동)주택$/.test(usage);
  return {
    ...quantitiesFromArea(area, usage, rates), added: {}, area_m2: area, floors, site, labor, equipment: "auto",
    finishBaseline: labor === "quantity" ? PRESS_FINISH_BASELINE : undefined, scope: "unknown",
    structure: /철골/.test(usage) ? "steel" : "rc", scaffold: true, windowMode: "both", fixedComparison: true,
    serviceInventory: ifcServiceInventory([]), serviceProfile: home ? "home" : "nonres", concreteCase: "good",
    workSchedule: { crush: {}, selective: {} }, concreteCut: { crush: {}, selective: {} }, overlap: 0, parallelGain: 0,
    steelWork: /철골|SRC/.test(usage),
  };
}

// 최적 조합 한 건을 데이터 행으로 요약
export function summarize(plans) {
  const { best, crush, options } = plans;
  const full = options.find(o => PLAN_GROUPS.every(g => !plans.available[g.key] || o.plan[g.key])
    && STRUCT_GROUPS.every(g => o.plan.structure?.[g.key] === "crush"));
  const finishOnly = options.find(o => o.plan.finish && !o.plan.services && !o.plan.metal
    && STRUCT_GROUPS.every(g => o.plan.structure?.[g.key] === "crush"));
  const methods = STRUCT_GROUPS.map(g => best.plan.structure?.[g.key] ?? "crush");
  const counts = methods.reduce((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {});
  const structMain = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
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
    const site = rnd() < 0.3 ? "tight" : "normal";
    const labor = rnd() < 0.5 ? "paper" : "quantity";
    const p = { ...base };
    for (const v of vars) p[v.key] = triangular(rnd(), v.min, Math.min(v.max, Math.max(v.min, base[v.key])), v.max);
    const q = areaJob(rates, { usage, area, floors, site, labor });
    const plans = planOptions(q, p, objective);
    rows.push({ id: i + 1, usage, area, floors, site, labor, params: Object.fromEntries(INSIGHT_PARAMS.filter(k => k in p).map(k => [k, p[k]])), ...summarize(plans) });
    onProgress?.(i + 1, n);
  }
  return { version: 1, objective, seed, n, generatedAt: new Date().toISOString().slice(0, 10), variables: vars.filter(v => INSIGHT_PARAMS.includes(v.key)).map(({ key, label, unit }) => ({ key, label, unit })), rows };
}
