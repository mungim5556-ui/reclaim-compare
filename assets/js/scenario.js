// 일괄 압쇄 vs 전면 분별해체 비용 엔진. DOM을 쓰지 않는 순수 함수만 둔다.
// 물량 q = { area_m2, floors(지상 층수), concrete_m3, rebarFromConcrete, t: { concrete, metal, wood, resin, glass, board, mixed, copper, aluminum },
//          site(대지 조건: SITES의 키), labor(분별 추가 품 계산: "paper" | "quantity") }
// 단가 p = { 키: 숫자 } (rates.json의 params에서 value만 뽑은 것)
import { serviceItems, serviceSalvage } from "./service-salvage.js?v=service-recovery-20261123";

export const STREAMS = ["concrete", "masonry", "metal", "wood", "resin", "glass", "tile", "board", "panel", "mixed", "copper", "aluminum"];
export const STREAM_LABEL = {
  concrete: "폐콘크리트", masonry: "폐벽돌·조적", metal: "철근·강재", wood: "폐목재", resin: "폐합성수지", glass: "폐유리", tile: "폐타일·도자기",
  board: "폐보드", panel: "폐샌드위치패널", mixed: "혼합·기타", copper: "구리", aluminum: "알루미늄",
  excluded: "제외 (집계 안 함)",
};
// 물량에 넣지 않는 부재 (IFC의 기타 객체: 가구·설비·조경 등). STREAMS에는 들어가지 않는다.
export const EXCLUDED = "excluded";
// 분별해체에서 따로 떼어 내는 성상 (나머지는 구조체와 함께 압쇄)
export const SEPARATED = new Set(["wood", "resin", "glass", "board", "copper", "aluminum"]);

// 대지 조건은 자동 장비 가정에 쓰고, 장비·양중 방식은 현장별로 지정할 수 있다.
export const SITES = { wide: "넉넉함", normal: "보통", tight: "협소·도심", restricted: "진입 제한" };
export const EQUIPMENT = { auto: "대지 조건으로 추정", mixed: "소형·대형 지상 굴착기 각 1대", large: "대형 지상 장비", small: "소형 지상 장비", mounted: "탑재 장비 + 크레인" };
export const equipmentMode = (q) => q.equipment && q.equipment !== "auto"
  ? q.equipment : q.site === "tight" || q.site === "restricted" ? (q.fixedComparison ? "small" : "mounted") : "large";
export const smallSite = (q) => equipmentMode(q) !== "large";
export const separation = (p) => ({
  wood: p.rec_sel, resin: p.rec_sel_resin ?? p.rec_sel,
  glass: p.rec_sel_glass ?? 0, board: p.rec_sel_board ?? 0,
});
// 부재별 처리 방식 조합. 압쇄 기준선에서 각 부재 그룹을 따로 분리할지 정한다.
// 창호는 두 처리 방식 모두 선철거·매각하는 공통 공정이라 선택 항목에 넣지 않는다.
// 폐콘크리트 성상 개선(분별 성상 가정)은 내장 마감재의 가연물·이물질을 먼저 걷어 낸 결과로 본다.
export const PLAN_GROUPS = [
  { key: "finish", label: "내장 마감재", on: "선철거·성상별 분리 반출", off: "구조체와 함께 압쇄·혼합 반출",
    detail: "보드·타일·목재·합성수지를 분리합니다. 폐콘크리트 성상은 입력한 조건을 적용합니다." },
  { key: "services", label: "설비 배관·전선", on: "매립 구간까지 분리 회수", off: "노출 구간만 회수",
    detail: "동관·피복 전선 회수율 상승, 회수 인력 추가" },
  { key: "metal", label: "철근·강재·비철", on: "현장 선별 회수", off: "압쇄 잔재에서 일괄 회수",
    detail: "고철·알루미늄 회수율 상승, 선별 인력 추가" },
];
// 구조 부재 해체 공법 (시연용). 압쇄 대비 차이만 더한다: 작업비(원/t), 작업일(일/1,000t), 순수 폐콘크리트 비율(%p), 공법 고정비(1회).
export const STRUCT_GROUPS = [
  { key: "wall", label: "콘크리트 벽체", share: 0.45 },
  { key: "slab", label: "슬래브", share: 0.40 },
  { key: "frame", label: "기둥·보", share: 0.15 },
];
export const STRUCT_METHODS = [
  { key: "crush", label: "압쇄", detail: "유압 압쇄기로 위층부터 부숨" },
  { key: "mech", label: "기계·특수 공법", detail: "대형 브레이커 기준 · 철근 분리 범위 선택", referenceOnly: true },
  { key: "cut", label: "절단", detail: "와이어쏘·다이아몬드 커터로 블록 절단 후 인양" },
  { key: "topple", label: "전도", detail: "하부 절단 후 넘어뜨려 지상에서 파쇄", referenceOnly: true },
  { key: "blast", label: "발파", detail: "지지 부재 발파 후 자중 붕괴" },
];
export const FLOOR_STRUCT_METHODS = Object.freeze(["crush", "mech", "cut"]);
const STRUCT_GROUP_BY_KEY = new Map(STRUCT_GROUPS.map(group => [group.key, group]));
export const structMethodLabel = (key) => STRUCT_METHODS.find(m => m.key === key)?.label ?? key;
export const structMethodRecommendable = (key) => STRUCT_METHODS.some(method => method.key === key && !method.referenceOnly);
// 압쇄 대비 구조체 공법 작업비 (원/t). 철근콘크리트 2.4t/㎥.
//  기계·특수: 브레이커 표준시장단가(두께별) − 압쇄 표준시장단가. 장비만 비교할 때는 브레이커의 선별분을 뺀다.
//  절단: 와이어쏘 ㎡ 단가 × 톤당 절단면적 + 크레인 임대료 ÷ 하루 인양 물량 − 압쇄 단가.
export const RC_T_PER_M3 = 2.4;
export const SORT_SCOPES = { raw: "철근 분리 포함", matched: "장비만 · 선별 제외" };
export function structMethodDcost(p, method, groupKey, q) {
  const crush = (p?.crush_ssp_per_m3 ?? 0) / RC_T_PER_M3;
  if (method === "mech" && p?.breaker_thin_per_m3 != null) {
    const breaker = (groupKey === "frame" ? p.breaker_thick_per_m3 ?? p.breaker_thin_per_m3 : p.breaker_thin_per_m3) / RC_T_PER_M3;
    // 장비만 비교하는 경우 브레이커 단가 속 분리·선별분을 빼서 압쇄와 작업 범위를 맞춘다.
    const sort = q?.sortScope === "raw" ? 0 : (p.breaker_sort_part_per_m3 ?? p.ssp_sort_per_m3 ?? 0) / RC_T_PER_M3;
    return breaker - sort - crush;
  }
  if (method === "cut" && p?.wire_saw_per_m2 != null) {
    return p.wire_saw_per_m2 * (p.cut_m2_per_t ?? 0) + (p.cut_crane_per_day ?? p.crane_per_day ?? 0) / Math.max(1, p.cut_lift_t_per_day ?? 100) - crush;
  }
  if (method === "blast" && p?.sm_blast_d10 != null) {
    // 층수별 비교 공사비 차이(5·10·15층)를 선형 보간한다.
    const points = [[5, p.sm_blast_d5 ?? p.sm_blast_d10], [10, p.sm_blast_d10], [15, p.sm_blast_d15 ?? p.sm_blast_d10]];
    const floors = Number(q?.floors) || 10;
    if (floors <= 5) return points[0][1];
    if (floors >= 15) return points[2][1];
    const [[f0, v0], [f1, v1]] = floors <= 10 ? [points[0], points[1]] : [points[1], points[2]];
    return v0 + (v1 - v0) * (floors - f0) / (f1 - f0);
  }
  return p?.[`sm_${method}_dcost`] ?? 0;
}
// 대지가 협소·진입 제한이면 전도·발파는 적용하지 않는다
// 전도는 저층(기본 5층 이하), 발파는 중고층(기본 8층 이상)에서만 쓴다 (시연용 가정, 단가 탭의 sm_topple_max_floors)
export const TOPPLE_MAX_FLOORS = 5, BLAST_MIN_FLOORS = 8;
// 전도는 벽·기둥 같은 수직부재에만 쓴다 (슬래브 제외). 발파는 구조체 전체에 함께 적용한다.
export const structMethodFitsGroup = (method, groupKey) => !(method === "topple" && groupKey === "slab");
const structComboRealistic = (combo, groupCount) => {
  const blast = Object.values(combo).filter(m => m === "blast").length;
  return blast === 0 || blast === groupCount;
};
export const structMethodAllowed = (q, key, p) => !((key === "topple" || key === "blast") && (q.site === "tight" || q.site === "restricted"))
  && !(key === "topple" && Number(q.floors) > (p?.sm_topple_max_floors ?? TOPPLE_MAX_FLOORS))
  && !(key === "blast" && Number(q.floors) < (p?.sm_blast_min_floors ?? BLAST_MIN_FLOORS))
  // 발파는 주변 이격·진동 허용 여건이 확인된 현장에서만 쓴다 (사이트에서는 사용자가 허용해야 함)
  && !(key === "blast" && q.blastAllowed === false);
export const structureShares = (q) => q.structureShares ?? Object.fromEntries(STRUCT_GROUPS.map(g => [g.key, g.share]));

export const FULL_PLAN = Object.freeze(Object.fromEntries(PLAN_GROUPS.map(({ key }) => [key, true])));
export const NO_PLAN = Object.freeze(Object.fromEntries(PLAN_GROUPS.map(({ key }) => [key, false])));
export const planOf = (q, mode) => mode === "selective" ? { ...FULL_PLAN, ...(q.plan ?? {}) } : NO_PLAN;
function structureSelections(q, plan) {
  const floorSegments = plan.structureBySegment && q.structureSegments?.length ? q.structureSegments : null;
  if (!plan.structure && !floorSegments) return [];
  const shares = floorSegments ? null : structureShares(q);
  return (floorSegments ?? STRUCT_GROUPS).flatMap(segment => {
    const group = floorSegments ? STRUCT_GROUP_BY_KEY.get(segment.group) : segment;
    if (!group) return [];
    const override = floorSegments ? plan.structureBySegment[segment.key] : undefined;
    const method = FLOOR_STRUCT_METHODS.includes(override) ? override : plan.structure?.[group.key] ?? "crush";
    const share = floorSegments ? segment.share : shares[group.key] ?? 0;
    return method !== "crush" && Number.isFinite(share) && share > 0 ? [{ group, segment, method, share }] : [];
  });
}

export const planLabel = (plan) => {
  const on = PLAN_GROUPS.filter(({ key }) => plan[key]).map(({ label }) => label);
  const struct = STRUCT_GROUPS.filter(g => plan.structure?.[g.key] && plan.structure[g.key] !== "crush")
    .map(g => `${g.label} ${structMethodLabel(plan.structure[g.key])}`);
  const parts = [...(on.length ? [on.join("·") + " 분리"] : []), ...struct];
  return parts.length ? parts.join(" + ") : "일괄 압쇄";
};
// 분별 추가 품 계산 방식 (6.3의 3)
export const LABOR_METHODS = { paper: "논문 표 3·4의 차이 품 (현장 적용 가정)", quantity: "자재별 작업량과 일반해체 공수 차감" };

// 압쇄기로 허무는 구조체 부피(㎥): 콘크리트 + 조적
export const crushVolume = (q) => (q.concrete_m3 || 0) + (q.masonry_m3 || 0);

export function concreteCut(q, mode) {
  const input = q.concreteCut?.[mode] ?? {};
  if ("area" in input) {
    // 절단면적과 장비 시간은 공사 범위의 근거다. 기존 압쇄 부피와 전체 공기에서 비례 차감하지 않는다.
    const area = input.area ?? 0;
    const values = [area, input.hours, input.days, input.cost, input.liftingCost, input.avoidedHours];
    const active = values.some(value => value != null && value !== 0) || Boolean(input.liftingRequired || input.quoteIncomplete);
    const ready = !active || (area > 0 && values.every(value => value == null || (Number.isFinite(value) && value >= 0)));
    const liftingCost = input.liftingIncluded ? null : input.liftingCost ?? null;
    const scheduleInput = q.workSchedule?.[mode] ?? {};
    return {
      area,
      hours: input.hours ?? null,
      days: input.days ?? 0,
      daysMissing: active && input.days == null && scheduleInput.totalDays == null && scheduleInput.structureDays == null,
      cutCost: input.cost ?? null,
      liftingCost,
      liftingRequired: Boolean(input.liftingRequired),
      liftingIncluded: Boolean(input.liftingIncluded),
      cost: (input.cost ?? 0) + (liftingCost ?? 0),
      costBasis: input.costBasis ?? null,
      avoidedHours: input.avoidedHours ?? 0,
      active,
      ready,
      quoteMissing: active && (input.cost == null || Boolean(input.quoteIncomplete)
        || (Boolean(input.liftingRequired) && !input.liftingIncluded && liftingCost == null)),
    };
  }
  const volume = input.volume ?? 0;
  const cost = input.cost ?? 0;
  const days = input.days ?? 0;
  const active = volume > 0 || cost > 0 || days > 0;
  const ready = !active || (volume > 0 && volume <= (q.concrete_m3 ?? 0) && days > 0);
  return { volume, cost, days, active, ready, quoteMissing: active && input.cost == null };
}

function remainingCrushShare(q, mode) {
  const cut = concreteCut(q, mode);
  return cut.volume > 0 && cut.ready ? 1 - cut.volume / crushVolume(q) : 1;
}

// 구조체 해체 구간: 장비별 부피·하루 해체량·일수.
// 탑재 방식은 크레인으로 올린 장비가 위층을 허물고, 지상 장비가 닿는 하부 층은 대형 장비가 허문다
// (논현동 124-1 계획서 p.9·40·66·69: 탑재 R35Z 지붕~3층, 지상 DX-320 2~1층). 부피는 층수 비율로 나눈다.
export function crushSegments(q, p, method = "crush") {
  const share = remainingCrushShare(q, method);
  const volume = crushVolume(q) * share, mode = equipmentMode(q);
  if (mode === "mixed") return [
    { key: "small", label: "소형 지상 굴착기", days: q.smallHours * share / p.hours_per_day, price: q.smallPrice },
    { key: "large", label: "대형 지상 굴착기", days: q.largeHours * share / p.hours_per_day, price: q.largePrice },
  ];
  if (mode === "large") return [{ key: "large", label: "굴착기+압쇄기", volume, production: p.crush_m3_per_day, days: volume / p.crush_m3_per_day }];
  if (mode === "small") return [{ key: "small", label: "소형 굴착기+압쇄기", volume, production: p.crush_m3_per_day_small, days: volume / p.crush_m3_per_day_small }];
  const floors = Math.max(1, q.floors || 1);
  const ground = Math.min(floors, Math.max(0, q.groundFloors ?? p.mounted_ground_floors ?? 0));
  const lower = volume * ground / floors, upper = volume - lower;
  const production = q.fixedComparison
    ? ((q.mountedBucket != null ? q.mountedBucket > 0.3 : q.mountedLarge) ? p.crush_m3_per_day : p.crush_m3_per_day_small)
    : q.mountedProduction ?? p.crush_m3_per_day_small;
  return [
    { key: "mounted", label: "굴착기+압쇄기 (탑재 구간)", volume: upper, production, days: upper / production },
    { key: "ground", label: `굴착기+압쇄기 (지상 장비 구간, 하부 ${ground}개 층)`, volume: lower, production: p.crush_m3_per_day, days: lower / p.crush_m3_per_day },
  ].filter((segment) => segment.volume > 0 || segment.key === "mounted");
}

export function officeSalvage(q, p) {
  const pipeInstalled = q.pipeInstalled != null;
  const cableInstalled = q.cableInstalled != null;
  if (!q.officeRecovery && !pipeInstalled && !cableInstalled) return null;
  const pipeKg = pipeInstalled ? q.pipeInstalled * 1000 : q.officeRecovery ? q.area_m2 * p.office_pipe_kg_per_m2 : 0;
  const cableKg = cableInstalled ? q.cableInstalled * 1000 : q.officeRecovery ? q.area_m2 * p.office_cable_kg_per_m2 : 0;
  const recovery = (exposed, embedded) => exposed * p.office_exposed_recovery + (1 - exposed) * embedded;
  const pipeRate = recovery(p.office_pipe_exposed, p.office_pipe_embedded_recovery);
  const cableCrushRate = recovery(p.office_cable_exposed, p.office_cable_embedded_crush);
  const cableSelectiveRate = recovery(p.office_cable_exposed, p.office_cable_embedded_selective);
  const estimateCableCrush = cableKg > 0 && q.cableCommon == null && q.cableCrush == null;
  const estimateCableSelective = cableKg > 0 && q.cableCommon == null && q.cableSel == null;
  return {
    pipeKg, cableKg, pipeRate, cableCrushRate, cableSelectiveRate,
    pipeInstalled, cableInstalled,
    estimatePipe: pipeKg > 0 && q.copperPipeSold == null && (pipeInstalled || !(q.t?.copper > 0)),
    estimateCable: estimateCableCrush || estimateCableSelective,
    estimateCableCrush, estimateCableSelective,
  };
}

export function pvcFrameRecovery(q, selective) {
  if (q.pvcPrice == null) return 0;
  return q.windowMode ? 1 : ((selective ? q.pvcSel : q.pvcCrush) ?? 0) / 100;
}

export const paramValues = (rates) => Object.fromEntries(Object.entries(rates.params).map(([k, v]) => [k, v.value]));

const tons = (q) => Object.fromEntries(STREAMS.map((s) => [s, Number(q.t?.[s]) || 0]));

// IFC 콘크리트 톤수는 철근콘크리트 단위질량(2.4t/㎥, KDS 기준 24kN/㎥)으로 계산했으므로 철근 무게가 이미 들어 있다.
// 철근을 콘크리트 부피에서 따로 추정해 고철로 셀 때는 같은 무게를 폐콘크리트에서 빼야 이중 계상이 없다.
export const rebarTons = (q, kgPerM3) => ((q.concrete_m3 || 0) * (q.rebarKgPerM3 ?? kgPerM3)) / 1000;

// 물량 q의 성상별 톤수 (철근 분리 반영). 콘크리트에서 뺀 철근은 metal에 더한다.
// 모델에 철근을 그렸으면(q.rebarModeledTons) 그 무게는 이미 metal에 있으므로, 추정량 중 모자란 만큼만 더한다.
// 콘크리트 톤수에서는 철근 전체(추정량과 모델량 중 큰 값)를 뺀다 — 콘크리트 형상 부피는 철근을 빼지 않은 값이다.
export function streamTons(q, p) {
  const t = tons(q);
  if (q.copperPipeSold != null) t.copper = Math.max(t.copper, q.copperPipeSold);
  if (!q.rebarFromConcrete) return { t, rebar: 0, rebarAdded: 0 };
  const modeled = q.rebarModeledTons || 0;
  const rebar = Math.min(Math.max(rebarTons(q, p.rebar_kg_per_m3), modeled), t.concrete);
  const rebarAdded = Math.max(0, rebar - modeled);
  return { t: { ...t, concrete: t.concrete - rebar, metal: t.metal + rebarAdded }, rebar, rebarAdded };
}

function scrapRecovery(q, p, plan, { t, rebar }, selections) {
  const rate = plan.metal ? p.rec_scrap_sel : p.rec_scrap_crush;
  const structuralSteel = Math.min(Math.max(0, t.metal - rebar), q.structuralSteelTons ?? 0);
  const structuralSteelRate = p.rec_structural_steel ?? p.rec_scrap_sel;
  const standard = { rate, rebarRate: rate, structuralSteel, structuralSteelRate, extraRecovered: 0, coveredTons: 0 };
  if (q.sortScope !== "raw" || !(t.concrete > 0)) return standard;
  // DC112의 철근 분리는 해당 브레이커 공종에 지급한 콘크리트 물량에만 적용한다.
  const quotedShare = q.cleanPrice == null ? 0 : ((plan.finish ? q.cleanSel : q.cleanCrush) ?? 0) / 100;
  const breakerShare = Math.min(1, selections.filter(({ method }) => method === "mech")
    .reduce((sum, { share }) => sum + share, 0)) * (1 - quotedShare);
  if (!(breakerShare > 0)) return standard;
  // 면적 모드에서는 이미 분리된 전체 금속 물량 안에서만 철근을 추정한다.
  const steelTons = rebar || Math.min(Math.max(0, t.metal - structuralSteel), rebarTons(q, p.rebar_kg_per_m3 ?? 0));
  const breakerTons = steelTons * breakerShare;
  if (!(breakerTons > 0)) return standard;
  const inputRate = p.rec_breaker_rebar ?? p.rec_scrap_sel;
  const breakerRate = Math.max(0, Math.min(1, inputRate));
  // 별도 선별도 하는 철근은 회수 목표가 더 높은 쪽을 적용한다. 한 번 회수한 양을 다시 합산하지 않는다.
  const appliedRate = plan.metal ? Math.max(rate, breakerRate) : breakerRate;
  return { ...standard, breakerTons, breakerRate, rebarRate: rebar > 0 ? rate + (appliedRate - rate) * breakerShare : rate,
    extraRecovered: breakerTons * (appliedRate - rate), coveredTons: breakerRate >= rate ? breakerTons : 0 };
}

// 폐콘크리트 성상 배분(순수 / 건설폐재류 / 가연물 5% 이하). 분별안이 더 깨끗하다는 배분은 출처가 없는 가정이므로
// 기본값은 두 공법에 같은 배분을 쓰고, 분별안 가정은 사용자가 고르거나 처리장 견적(cleanSel·cleanPrice)으로 넣는다.
export const DEFAULT_CONCRETE_CASE = "same";
export const CONCRETE_CASES = {
  same: { label: "양 공법 동일", shares: [0.66, 0.26, 0.08] },
  standard: { label: "분별 중간 가정", shares: [0.71, 0.26, 0.03] },
  good: { label: "분별 선별 양호 가정", shares: [0.80, 0.18, 0.02] },
  studyB: {
    label: "조사 B안 · 성상 가정",
    shares: [0.80, 0.18, 0.02],
    crushShares: [0.62, 0.26, 0.12],
    methodShares: {
      cut: [0.88, 0.10, 0.02],
      topple: [0.58, 0.28, 0.14],
      blast: [0.50, 0.34, 0.16],
    },
  },
};

// Benchmark is the 04 apartment IFC under the phase-2 finish takeoff.
const REFERENCE_FINISH_RATIO = 57.21156 / 7968.550875802546;

export function concreteGradeLink(q, p) {
  if (!q.finishTakeoff) return { status: "no-takeoff" };
  if (!(q.t.concrete > 0)) return { status: "no-concrete" };
  if (Object.values(q.finishTakeoff).some(item => item.unverified)) return { status: "missing-finish" };
  const removed = selective => {
    const split = finishSeparations(q, q.t, p, selective);
    const routes = finishMaterialRoutes(q, q.t, selective, split);
    return Object.values(routes).reduce((total, route) => total + route.separate + route.preRemovalMixed, 0);
  };
  const extraTons = Math.max(0, removed(true) - removed(false));
  const ratio = extraTons / q.t.concrete;
  return { status: "linked", extraTons, ratio, factor: Math.min(1, ratio / REFERENCE_FINISH_RATIO) };
}

export function concreteGrades(p, selective, concreteCase = DEFAULT_CONCRETE_CASE, q, selections = []) {
  const profile = CONCRETE_CASES[concreteCase];
  const baseline = profile?.crushShares ?? CONCRETE_CASES.same.shares;
  const link = selective && concreteCase === "linked" && q ? concreteGradeLink(q, p) : null;
  const baseShares = link
    ? baseline.map((share, i) => share + (CONCRETE_CASES.good.shares[i] - share) * (link.factor ?? 0))
    : (selective ? profile?.shares ?? baseline : baseline);
  const gradedMethods = profile?.methodShares
    ? selections.filter(({ method }) => Object.hasOwn(profile.methodShares, method)) : [];
  const gradedShare = gradedMethods.reduce((sum, method) => sum + method.share, 0);
  const scale = Math.max(1, gradedShare);
  // B안 공법이 지정된 물량을 기초 배분에서 해당 공법의 세 성상으로 통째로 대체한다.
  const shares = baseShares.map((share, i) => gradedMethods.reduce((sum, method) =>
    sum + profile.methodShares[method.method][i] * method.share / scale, share * (1 - gradedShare / scale)));
  return [
    { name: "순수 폐콘크리트", share: shares[0], fee: p.fee_pure_concrete },
    { name: "건설폐재류 (가연물 제거)", share: shares[1], fee: p.fee_concrete },
    { name: "건설폐재류 (가연물 5% 이하)", share: shares[2], fee: p.fee_mixed_mineral },
  ];
}

export function steelDismantling(q) {
  const active = q.steelWork || q.structure === "steel";
  const complete = q.cutCommon != null || (q.cutCrush != null && q.cutSel != null);
  return {
    excluded: Boolean(active && !complete),
    crush: active && complete ? q.cutCrush ?? q.cutCommon : 0,
    selective: active && complete ? q.cutSel ?? q.cutCommon : 0,
  };
}

export function selectiveEquipmentHoursPerDay(p) {
  return p.selective_equipment_hours_per_day ?? 0;
}

function scheduledEquipmentSegments(q, p, mode, input) {
  const segments = crushSegments(q, p, mode);
  if (equipmentMode(q) === "mixed" || input.excavatorHours == null) return segments;
  const estimatedDays = segments.reduce((sum, segment) => sum + segment.days, 0);
  const actualDays = input.excavatorHours / p.hours_per_day;
  return segments.map((segment, index) => ({ ...segment,
    days: estimatedDays > 0 ? actualDays * segment.days / estimatedDays : index === 0 ? actualDays : 0 }));
}

// 설비(동관·전선) 설치 중량(t): 서비스 회수 추정 → 사무소 추정 → 모델 구리 순
export function serviceInstalledTons(q, p) {
  const services = serviceSalvage(q, p);
  if (services) return ((services.cable.kg ?? 0) + (services.copperPipe.kg ?? 0)) / 1000;
  const office = officeSalvage(q, p);
  if (office) return (office.pipeKg + office.cableKg) / 1000;
  return Number(q.t?.copper) || 0;
}

// 조합에서 켠 그룹의 추가 공수. 내장 마감재는 기존 분별 추가 품, 설비·금속은 중량당 추가 품(가정)을 쓴다.
export function planExtra(q, p, plan, selections) {
  const rows = [], issues = [];
  let persons = 0;
  if (plan.finish) {
    const finish = selExtra(q, p);
    rows.push(...finish.rows);
    issues.push(...finish.issues);
    persons += finish.persons;
  }
  if (plan.services) {
    const qty = q.serviceSeparationPd ?? serviceInstalledTons(q, p) * (p.sel_service_pd_per_t ?? 0);
    if (qty > 0) { rows.push({ item: "분리 추가: 설비 배관·전선 회수", qty, wage: "laborer" }); persons += qty; }
  }
  if (plan.metal) {
    const weights = streamTons(q, p);
    const { coveredTons } = scrapRecovery(q, p, plan, weights, selections ?? structureSelections(q, plan));
    const qty = q.metalSeparationPd ?? (weights.t.metal - coveredTons) * (p.sel_metal_pd_per_t ?? 0);
    if (qty > 0) { rows.push({ item: "분리 추가: 철근·강재·비철 선별", qty, wage: "laborer" }); persons += qty; }
  }
  return { rows, issues, persons };
}

export const laborWage = (p, wage) => p[`wage_${wage}`] ?? p.wage_laborer;

// 운반 탄소(C2)의 거리: 직접 입력한 운반거리 > 현장 위치(행정동)의 처리시설 거리 > 전국 기본값.
// 현장 위치는 탄소에만 쓴다. 운반비(haulCostBasis)는 입력 거리나 천마산 30km 계약 단가 그대로다.
const validKm = km => Number.isFinite(km) && km >= 0;
export function haulCarbonBasis(q, p) {
  if (validKm(q.haulDistanceKm)) return { distanceKm: q.haulDistanceKm, kgPerTonKm: p.co2_haul_kg_per_tkm ?? 0, basis: "input" };
  if (validKm(q.siteHaulKm)) return { distanceKm: q.siteHaulKm, kgPerTonKm: p.co2_haul_kg_per_tkm ?? 0, basis: "site" };
  return { distanceKm: p.haul_km_default ?? 30, kgPerTonKm: p.co2_haul_kg_per_tkm ?? 0, basis: "default" };
}

export function haulCostBasis(q, p) {
  const referenceKm = 30;
  const distanceKm = Number.isFinite(q.haulDistanceKm) && q.haulDistanceKm >= 0 ? q.haulDistanceKm : referenceKm;
  const ratePerTon = (p.load_per_t ?? 0) + (p.haul_per_t ?? 0) * (distanceKm / referenceKm);
  return { distanceKm, ratePerTon };
}

export function costScenario(q, p, mode) {
  const materialsOnly = Boolean(q.ifcSteelMaterialOnly);
  const plan = planOf(q, mode);
  const structuralSelections = materialsOnly ? [] : structureSelections(q, plan);
  const anyGroup = Object.values(plan).some(Boolean);
  // IFC 모델에는 철근이 없으므로 콘크리트 부피에서 추정하고, 그만큼 폐콘크리트 톤수에서 뺀다
  const { t, rebar } = streamTons(q, p);
  const metal = t.metal;
  const rows = [];
  const add = (group, item, qty, unit, price, sign = 1) => {
    const amount = sign * qty * price;
    rows.push({ group, item, qty, unit, price, amount });
    return amount;
  };

  const extra = anyGroup && !materialsOnly ? planExtra(q, p, plan, structuralSelections) : null;
  const issues = [];
  if (materialsOnly) issues.push("개방형 철골은 자재 처리·매각과 재활용 효과를 산정했습니다.");
  const unpricedDisposal = q.panelWeightMissing ? [{ item: "폐샌드위치패널 중량 미확인", tons: null }] : [];
  if (q.panelWeightMissing) issues.push("폐샌드위치패널이 감지되었습니다. 별도 처리비에 반영할 중량을 입력하세요.");
  if (q.structure === "other") issues.push("기타·복합 구조에 RC 공기와 장비식을 적용한 비교값입니다.");
  // 1. 인건비 — 공종별 일수 × 작업조 × 노임 (두 안 공통). 일수는 schedule()의 공기 규칙을 쓴다.
  const sched = schedule(q, p, mode), crew = crews(q, p);
  const days = sched.total;
  if (sched.unverifiedMethods.length) {
    issues.push(`${sched.unverifiedMethods.map(structMethodLabel).join("·")} 공정표가 없어 표시 공기와 간접비에 기본 압쇄 일정을 사용했습니다.`);
  }
  const workInput = materialsOnly ? {} : q.workSchedule?.[mode] ?? {};
  const cut = concreteCut(q, mode);
  const crushShare = remainingCrushShare(q, mode);
  const baseSegments = materialsOnly ? [] : scheduledEquipmentSegments(q, p, mode, workInput);
  const baseExcavatorHours = baseSegments.reduce((sum, segment) => sum + segment.days * p.hours_per_day, 0);
  const estimateExcavator = workInput.equipmentQuote == null && workInput.excavatorHours == null && equipmentMode(q) !== "mixed";
  const avoidedHoursApplied = cut.ready && estimateExcavator ? Math.min(cut.avoidedHours ?? 0, baseExcavatorHours) : 0;
  const segments = avoidedHoursApplied > 0 ? baseSegments.map(segment => ({
    ...segment, days: segment.days * (1 - avoidedHoursApplied / baseExcavatorHours),
  })) : baseSegments;
  const excavatorHours = baseExcavatorHours - avoidedHoursApplied;
  const noOrdinaryCrushing = crushShare === 0 || (avoidedHoursApplied > 0 && excavatorHours === 0);
  const equipmentCrewDays = noOrdinaryCrushing ? 0 : q.equipmentCrewPeriod === "all" ? Math.max(0, days - sched.cutting)
    : segments.reduce((sum, segment) => sum + segment.days, 0) / crew.excavators;
  if (!materialsOnly && cut.ready && cut.avoidedHours > avoidedHoursApplied) {
    issues.push(estimateExcavator ? "압쇄 굴착기 차감 시간을 해당 공법의 가동시간 이내로 적용했습니다."
      : "공법별 기본 장비 견적 또는 직접 입력한 굴착기 가동시간을 적용했습니다. 절단에 따른 굴착기 시간 차감은 기본 장비 산정에만 적용합니다.");
  }
  if (sched.assumedPhasesExceedTotal.length) {
    issues.push(`입력한 전체 공기를 넘는 추정 공종 일수를 확인하세요 (${sched.assumedPhasesExceedTotal.join(", ")}).`);
  }
  let labor = add("인건비", "상시 작업유도·감시", crew.standing * days, "인·일", p.wage_laborer)
    + add("인건비", "가설 설치 비계공", crew.setup * sched.setup, "인·일", p.wage_scaffold ?? p.wage_carpenter)
    + add("인건비", "내부 철거 인부", crew.interior * sched.interior, "인·일", p.wage_laborer)
    + add("인건비", "굴착기 연동 살수·신호", crew.structure * equipmentCrewDays, "인·일", p.wage_laborer)
    + add("인건비", "마무리 인부", crew.finish * sched.finish, "인·일", p.wage_laborer);
  if (extra) {
    for (const r of extra.rows) labor += add("인건비", r.item, r.qty, "인·일", laborWage(p, r.wage));
    issues.push(...extra.issues);
  }

  let equipment = 0;
  if (workInput.equipmentQuote != null) {
    equipment += add("장비비", "구조체 기본 장비 패키지 (굴착기·크레인 견적)", 1, "식", workInput.equipmentQuote);
  } else {
    for (const segment of segments) {
      // 기본 산정(견적·가동시간 입력 없음)이면 압쇄 표준시장단가 × 해체 부피. 가동시간은 공기 계산에만 쓴다.
      const volume = segment.days * segment.production;
      if (estimateExcavator && p.crush_ssp_per_m3 > 0 && Number.isFinite(volume) && segment.production > 0) {
        // 표준시장단가는 대형 장비(양호) 기준. 소형·탑재 장비 구간은 해체량 비율만큼 할증한다.
        const factor = Math.max(1, (p.crush_m3_per_day ?? segment.production) / segment.production);
        equipment += add("장비비", `${segment.label} · 압쇄 표준시장단가${factor > 1 ? ` ×${factor.toFixed(2)}` : ""}`, volume, "㎥", p.crush_ssp_per_m3 * factor);
      } else {
        equipment += add("장비비", segment.label, segment.days * p.hours_per_day, "h", segment.price ?? p.excavator_per_h);
      }
    }
  }
  if (!materialsOnly && workInput.equipmentQuote == null && equipmentMode(q) === "mounted") {
    // 크레인은 소형 장비를 올리고 내리는 탑재 구간에만 쓴다. 지상 장비 구간까지 세지 않는다.
    // 구조체 공기 중 탑재 구간이 차지하는 비율만큼 (구간 일수 비율)
    const segmentDays = baseSegments.reduce((sum, segment) => sum + segment.days, 0);
    const mountedShare = segmentDays > 0 ? (baseSegments.find((segment) => segment.key === "mounted")?.days ?? 0) / segmentDays : 1;
    const craneDays = q.craneDays == null ? sched.crushing * mountedShare : q.craneDays * crushShare;
    equipment += add("장비비", "이동식 크레인 (장비 탑재·양중)", craneDays, "일", p.crane_per_day);
    if (q.craneDays == null) issues.push(`크레인 사용 일수가 없어 탑재 구간 공정 ${craneDays.toFixed(1)}일을 적용했습니다.`);
  }

  if (!materialsOnly && anyGroup && q.selectiveEquipmentQuote != null) {
    equipment += add("장비비", "분별 선철거·선별 추가 장비 (견적)", 1, "식", q.selectiveEquipmentQuote);
  } else if (!materialsOnly && anyGroup) {
    const hours = q.selectiveEquipmentHours ?? sched.selective * selectiveEquipmentHoursPerDay(p);
    if (hours > 0) {
      const basis = q.selectiveEquipmentHours == null ? "추정" : "가동시간 입력";
      equipment += add("장비비", `분별 선철거·선별 소형 장비 (${basis})`, hours, "h", p.selective_equipment_per_h ?? 0);
    }
  }
  if (!materialsOnly && cut.active && cut.ready) {
    if (cut.area != null) {
      if (cut.cutCost != null) {
        const label = cut.costBasis === "reference" ? "콘크리트 특수절단 직접비 (공개 참고단가)"
          : cut.liftingIncluded ? "콘크리트 특수절단·인양 직접비 (견적)" : "콘크리트 특수절단 직접비 (견적)";
        equipment += add("장비비", label, 1, "식", cut.cutCost);
      }
      if (cut.liftingCost != null) equipment += add("장비비", "콘크리트 절단 부재 별도 인양비", 1, "식", cut.liftingCost);
    } else if (!cut.quoteMissing) {
      equipment += add("장비비", "콘크리트 절단·인양 도급비 (장비·인력 포함)", 1, "식", cut.cost);
    }
  }
  if (workInput.extraWorksCost != null) {
    equipment += add("장비비", "범위별 별도 공종 (인력·장비 포함 견적)", 1, "식", workInput.extraWorksCost);
  }

  if (!materialsOnly && (q.steelWork || q.structure === "steel")) {
    const steel = steelDismantling(q);
    if (!steel.excluded) equipment += add("장비비", "철골 절단·인양 도급비 (인력 포함)", 1, "식", plan.metal ? steel.selective : steel.crush);
  }
  const fin = plan.finish;
  const rates = separation(p);
  const split = Object.fromEntries(Object.entries(rates).map(([key, rate]) => [key, fin ? t[key] * rate : 0]));
  split.board = t.board * (fin ? (q.boardSel ?? (p.rec_sel_board ?? 0) * 100) : (q.boardCrush ?? 0)) / 100;
  split.tile = t.tile * ((fin ? q.tileSel : q.tileCrush) ?? 0) / 100;
  const pvcFrame = q.pvcFrameTons ?? 0;
  const alFrame = q.alFrameTons ?? 0;
  const windowGlass = q.windowMode ? q.windowGlassTons ?? 0 : 0;
  if (q.windowMode) split.glass = fin ? Math.max(0, t.glass - windowGlass) * rates.glass : 0;
  const alRecovered = q.windowMode ? alFrame : alFrame * ((fin ? q.alSel : q.alCrush) ?? 0) / 100;
  const pvcRecovered = pvcFrame * pvcFrameRecovery(q, fin);
  split.resin = (fin ? Math.max(0, t.resin - pvcFrame) * rates.resin : 0) + pvcRecovered;
  if (q.finishTakeoff) Object.assign(split, finishSeparations(q, t, p, fin));
  const finishRoutes = finishMaterialRoutes(q, t, fin, split);
  const mix = mixedWaste({
    ...t, glass: t.glass - windowGlass,
    board: t.board - (finishRoutes?.board.concreteCarryover ?? 0),
    tile: t.tile - (finishRoutes?.tile.concreteCarryover ?? 0),
  }, split, p, q);
  const specified = t.concrete * (fin ? q.cleanSel ?? 0 : q.cleanCrush ?? 0) / 100;
  const quoted = q.cleanPrice == null ? 0 : specified;
  if (specified && !quoted) issues.push("콘크리트 별도 반입 견적이 없어 공법별 성상 비율을 적용했습니다.");
  let disposal = add("처리비", "혼합건설폐기물", mix.tons, "t", mix.fee);
  const finishCarryover = (finishRoutes?.board.concreteCarryover ?? 0) + (finishRoutes?.tile.concreteCarryover ?? 0);
  if (finishCarryover) disposal += add("처리비", "폐콘크리트 동반 반입 · 마감재", finishCarryover, "t", p.fee_concrete);
  if (windowGlass) disposal += add("처리비", "혼합 반출 창호 유리", windowGlass, "t", p.fee_mixed_unverified);
  const methodGrades = CONCRETE_CASES[q.concreteCase]?.methodShares;
  const grades = concreteGrades(p, fin, q.concreteCase, q, structuralSelections);
  for (const grade of grades) {
    disposal += add("처리비", grade.name, (t.concrete - quoted) * grade.share, "t", grade.fee);
  }
  if (t.masonry > 0) disposal += add("처리비", "폐벽돌·조적 (건설폐재류)", t.masonry, "t", p.fee_concrete);
  if (quoted) disposal += add("처리비","별도 반입 콘크리트 (현장 견적)",quoted,"t",q.cleanPrice);
  if (t.panel > 0) {
    if (p.fee_panel >= 0) disposal += add("처리비", STREAM_LABEL.panel, t.panel, "t", p.fee_panel);
    else unpricedDisposal.push({ item: STREAM_LABEL.panel, tons: t.panel });
  }
  if (mix.needsQuote) issues.push("혼합잔재에 프로젝트 기본 처리단가를 적용했습니다.");

  const nf = plan.metal ? p.rec_nonferrous_sel : p.rec_nonferrous_crush;
  const copperRate = (plan.services ? p.rec_copper_sel : p.rec_copper_crush) ?? (plan.services ? p.rec_nonferrous_sel : p.rec_nonferrous_crush);
  const services = serviceSalvage(q, p);
  const pipe = services?.copperPipe;
  const cable = services?.cable;
  const serviceMode = plan.services ? "selective" : "crush";
  const soldPipe = pipe?.methods[serviceMode];
  const soldCable = cable?.methods[serviceMode];
  const copperSold = q.fixedComparison ? services ? (soldPipe.soldKg ?? 0) / 1000 : q.copperPipeSold ?? 0 : t.copper * copperRate;
  const quantityBasis = { ifc: "IFC 설치량·회수율 적용", input: "현장 설치량·회수율 적용", area: "연면적 추정" };
  const scrap = scrapRecovery(q, p, plan, { t, rebar }, structuralSelections);
  const { rate: scrapRate, rebarRate, structuralSteel, structuralSteelRate } = scrap;
  const sold = { metal: (metal - structuralSteel) * scrapRate + structuralSteel * structuralSteelRate + scrap.extraRecovered,
    copper: copperSold, aluminum: Math.max(0, t.aluminum - alFrame) * nf + alRecovered };
  let revenue = -add("매각수익", "고철", sold.metal, "t", p.price_scrap, -1)
    - (q.fixedComparison
      ? add("매각수익", soldPipe && !soldPipe.confirmed ? `동관 (${quantityBasis[pipe.source]})` : "확인된 동관", sold.copper * 1000, "kg", p.price_copper_pipe, -1)
      : add("매각수익", "구리", sold.copper, "t", p.price_copper, -1))
    - add("매각수익", "알루미늄", sold.aluminum - alRecovered, "t", p.price_aluminum, -1);
  if (alRecovered) revenue -= add("매각수익", "알루미늄 창틀", alRecovered * 1000, "kg", q.alPrice ?? p.price_aluminum / 1000, -1);
  if (pvcRecovered) {
    if (q.pvcPrice > 0) revenue -= add("매각수익", "PVC 창틀", pvcRecovered * 1000, "kg", q.pvcPrice, -1);
    else disposal += add("처리비", q.pvcPrice === 0 ? "PVC 창틀 무상 인수" : "PVC 창틀 처리", pvcRecovered * 1000, "kg", -q.pvcPrice);
  }
  let estimatedPipeSold = 0, cableSoldTons = 0;
  const cableResidue = (soldCable?.residueKg ?? 0) / 1000;
  if (services) {
    for (const [kind, label] of serviceItems) {
      if (services[kind].methods[serviceMode].overInstalled) issues.push(`${label} 계근 매각량이 입력한 설치량을 초과합니다. 두 값의 범위를 확인하세요.`);
    }
    revenue -= add("매각수익", soldCable.confirmed ? "별도 계근 폐전선" : `피복 폐전선 (${quantityBasis[cable.source]})`,
      soldCable.soldKg ?? 0, "kg", cable.price, -1);
    cableSoldTons = (soldCable.soldKg ?? 0) / 1000;
    disposal += add("처리비", "혼합 반출 · 미회수 피복 폐전선", cableResidue, "t", p.fee_mixed_unverified);
  } else {
    const cableSold = q[plan.services ? "cableSel" : "cableCrush"] ?? q.cableCommon ?? 0;
    const office = officeSalvage(q, p);
    const cablePrice = q.cablePrice ?? (q.fixedComparison || office ? p.price_waste_cable * 1000 : undefined);
    estimatedPipeSold = office?.estimatePipe ? office.pipeKg * office.pipeRate : 0;
    const estimateCable = plan.services ? office?.estimateCableSelective : office?.estimateCableCrush;
    const estimatedCableSold = estimateCable ? office.cableKg * (plan.services ? office.cableSelectiveRate : office.cableCrushRate) : 0;
    revenue -= add("매각수익", office?.pipeInstalled ? "동관 (현장 설치량 추정)" : "동관 (사무소 추정)", estimatedPipeSold, "kg", p.price_copper_pipe, -1);
    if (estimateCable) revenue -= add("매각수익", office.cableInstalled ? "피복 전선 (현장 설치량 추정)" : "피복 전선 (사무소 추정)", estimatedCableSold, "kg", cablePrice / 1000, -1);
    if (cableSold && cablePrice == null) issues.push("별도 계근 폐전선 인수 견적이 없어 수익에서 제외했습니다.");
    if (cablePrice != null) revenue -= add("매각수익", "별도 계근 폐전선", cableSold, "t", cablePrice, -1);
    cableSoldTons = estimatedCableSold / 1000 + (cablePrice != null ? cableSold : 0);
  }
  const embeddedRebar = rebar * (1 - rebarRate);
  if (embeddedRebar > 0) disposal += add("처리비", "폐콘크리트 동반 반입 · 미회수 철근", embeddedRebar, "t", p.fee_concrete);
  const unsoldSteel = Math.max(0, Math.max(0, metal - rebar - structuralSteel) * (1 - scrapRate)
    + structuralSteel * (1 - structuralSteelRate) - (rebar > 0 ? 0 : scrap.extraRecovered));
  const unsoldAl = Math.max(0, t.aluminum - sold.aluminum);
  const unsoldCopper = q.fixedComparison && pipe?.treatmentKg != null
    ? Math.max(0, t.copper - pipe.model.kg / 1000) + soldPipe.residueKg / 1000
    : Math.max(0, t.copper - sold.copper - estimatedPipeSold / 1000);
  const unsoldMetal = unsoldSteel + unsoldCopper + unsoldAl;
  if (unsoldMetal > 0) {
    const metalFee = q.fixedComparison ? p.fee_mixed_unverified : q.metalFee ?? p.fee_unsold_metal;
    if (metalFee >= 0) disposal += add("처리비", q.fixedComparison ? "혼합 반출 미회수 기타 금속" : "미매각 금속", unsoldMetal, "t", metalFee);
    else {
      const components = [
        ["별도 철강재", unsoldSteel],
        ["구리", unsoldCopper],
        ["알루미늄", unsoldAl]
      ].filter(([, weight]) => weight > 0);
      unpricedDisposal.push({ item: "미매각 금속", tons: unsoldMetal, components });
    }
  }

  for (const [key, net] of [["wood", p.net_wood], ["resin", p.net_resin]]) {
    const weight = key === "resin" ? split.resin - pvcRecovered : split[key];
    if (net >= 0) revenue -= add("매각수익", STREAM_LABEL[key], weight, "t", net, -1);
    else disposal += add("처리비", `분리 ${STREAM_LABEL[key]}`, weight, "t", -net);
  }
  for (const [key, quote] of [["glass", p.fee_glass_separate], ["board", q.boardFee ?? p.fee_board_separate], ["tile", q.tileFee ?? -1]]) {
    const weight = split[key];
    if (!(weight > 0)) continue;
    if (quote >= 0) disposal += add("처리비", `분리 ${STREAM_LABEL[key]}`, weight, "t", quote);
    else unpricedDisposal.push({ item: `분리 ${STREAM_LABEL[key]}`, tons: weight });
  }

  const transportQuote = materialsOnly ? undefined : anyGroup ? q.transportSel : q.transportCrush;
  // 두 공법 견적을 모두 입력하기 전에는 상차비와 30km 기준 거리에 비례한 운반비를 적용한다.
  // 처리비를 내고 반출하는 물량만 센다 (매각·무상 인수는 인수자가 가져감).
  const haulTons = rows.filter(row => row.group === "처리비" && row.price > 0)
    .reduce((sum, row) => sum + (row.unit === "t" ? row.qty : row.unit === "kg" ? row.qty / 1000 : 0), 0)
    + unpricedDisposal.reduce((sum, row) => sum + (row.tons ?? 0), 0);
  const { ratePerTon: haulRate } = haulCostBasis(q, p);
  const transport = materialsOnly ? 0 : q.transportCrush == null || q.transportSel == null
    ? (haulRate > 0 && haulTons > 0 ? add("운반비", "상차·운반 (톤당 계약단가)", haulTons, "t", haulRate) : 0)
    : add("운반비", "현장 수집·운반", 1, "식", transportQuote);

  // 구조 부재 해체 공법 (압쇄 대비 조정)
  const structure = { tons: {}, dPure: 0, days: sched.methodDays, cost: 0 };
  const concT = Math.max(0, t.concrete - quoted);
  const pureRoom = 1 - grades[2].share;
  const usedFixed = new Set();
  let methodCarbon = 0;
  for (const { group, segment, method: m, share } of structuralSelections) {
    const T = concT * share;
    if (!(T > 0)) continue;
    const label = `${segment.label ?? group.label} ${structMethodLabel(m)}`;
    structure.tons[group.key] = (structure.tons[group.key] ?? 0) + T;
    methodCarbon += T * (p[`co2_sm_${m}_kgpt`] ?? 0) / 1000;
    const dc = structMethodDcost(p, m, group.key, q);
    equipment += dc >= 0 ? add("장비비", `${label} (압쇄 대비 추가 작업비)`, T, "t", dc)
      : add("장비비", `${label} (압쇄 대비 절감)`, T, "t", -dc, -1);
    structure.cost += dc * T;
    if (!methodGrades || !Object.hasOwn(methodGrades, m)) {
      const pure = Math.min(pureRoom, Math.max(0, grades[0].share + (p[`sm_${m}_dpure`] ?? 0) / 100)) - grades[0].share;
      structure.dPure += pure * T;
      const feeGap = grades[0].fee - grades[1].fee;
      if (pure !== 0) disposal += add("처리비", `${label} 성상 변화 (순수 ${pure > 0 ? "+" : "−"}${Math.abs(pure * 100).toFixed(0)}%p)`, Math.abs(pure) * T, "t", feeGap * Math.sign(pure));
    }
    if (!usedFixed.has(m)) {
      usedFixed.add(m);
      const fixed = p[`sm_${m}_fixed`] ?? 0;
      if (fixed) equipment += add("장비비", `${structMethodLabel(m)} 준비 (설계·허가·방호, 1회)`, 1, "식", fixed);
    }
  }

  // 5. 간접비
  const indirect = add("간접비", "현장 간접비", days, "일", p.indirect_per_day);

  const daysApplied = workInput.structureDays == null && workInput.totalDays == null ? sched.cutting : 0;
  // 고품질 재활용 회수량: 매각 금속·분리 반출 자재·순수 폐콘크리트. 건설폐재류·혼합잔재는 넣지 않는다.
  const pureConcrete = (t.concrete - quoted) * grades[0].share + quoted + structure.dPure;
  const copperSoldTons = sold.copper + estimatedPipeSold / 1000;
  const recovered = {
    metal: sold.metal + sold.aluminum + copperSoldTons + cableSoldTons,
    separated: split.wood + split.resin + split.glass + (split.board ?? 0) + (split.tile ?? 0),
    concrete: pureConcrete,
  };
  const serviceKg = services ? (services.cable.kg ?? 0) + Math.max(0, (services.copperPipe.kg ?? 0) - t.copper * 1000) : 0;
  const generatedTons = STREAMS.reduce((sum, key) => sum + (t[key] || 0), 0) + serviceKg / 1000;
  const recoveredTons = recovered.metal + recovered.separated + recovered.concrete;
  // 콘크리트·조적을 뺀 나머지 자재(금속·마감재·설비)의 회수율. 전체 회수율은 폐콘크리트 성상이 좌우한다.
  const otherGenerated = generatedTons - (t.concrete || 0) - (t.masonry || 0);
  const recovery = { ...recovered, tons: recoveredTons, generated: generatedTons,
    rate: generatedTons > 0 ? Math.min(1, recoveredTons / generatedTons) : 0,
    otherRate: otherGenerated > 0 ? Math.min(1, (recovered.metal + recovered.separated) / otherGenerated) : 0 };
  // 탄소 (tCO2e, 시연용 추정): 장비 연료 + 구조체 공법 차이 + 혼합잔재 처리 + 운반 − 재활용으로 피한 1차 생산
  const k = (key, fallback = 0) => p[key] ?? fallback;
  const ops = excavatorHours * k("co2_excavator_lph") * k("co2_diesel_kg_per_l") / 1000;
  const method = methodCarbon;
  const residue = (mix?.tons ?? 0) * k("co2_mixed_residue");
  // C2 운반: 처리비를 내고 반출하는 톤수 × 거리 × 배출계수 (매각 자재는 인수자가 가져가므로 제외)
  const haulBasis = haulCarbonBasis(q, p);
  const haul = materialsOnly ? 0 : haulTons * haulBasis.distanceKm * haulBasis.kgPerTonKm / 1000;
  const credit = {
    steel: sold.metal * k("co2_scrap_steel"),
    aluminum: sold.aluminum * k("co2_scrap_al"),
    copper: (sold.copper + estimatedPipeSold / 1000 + cableSoldTons * k("co2_cable_cu_share")) * k("co2_scrap_cu"),
    concrete: pureConcrete * k("co2_pure_concrete"),
  };
  const creditTotal = credit.steel + credit.aluminum + credit.copper + credit.concrete;
  const carbon = { ops, method, residue, haul, haulKm: haulBasis.distanceKm, haulBasis: haulBasis.basis, credit, creditTotal,
    emitted: ops + method + residue + haul, net: ops + method + residue + haul - creditTotal, residueTons: mix?.tons ?? 0, haulTons };
  return { mode, plan, structure, carbon, recovery, scrap, labor, equipment, disposal, transport, transportQuote, haulTons, revenue, indirect, days, unpricedDisposal, equipmentCrewDays, excavatorHours, schedule: sched, cut: { ...cut, avoidedHoursApplied, daysApplied }, crews: crew, mixed: mix, finishRoutes, split, sold, embeddedRebar, concreteIntake: t.concrete + embeddedRebar + finishCarryover, concreteGrades: grades, unsoldMetal, services, cableResidue, issues, total: labor + equipment + disposal + transport + indirect - revenue, rows: rows.filter((r) => r.qty > 0) };
}

function finishSeparations(q, t, p, selective) {
  const boardRate = selective ? q.boardSel ?? (p.rec_sel_board ?? 0) * 100 : q.boardCrush ?? 0;
  const tileRate = (selective ? q.tileSel : q.tileCrush) ?? 0;
  const fraction = rate => Math.max(0, Math.min(1, rate / 100));
  return {
    board: (q.boardFee ?? p.fee_board_separate) >= 0 ? t.board * fraction(boardRate) : 0,
    tile: (q.tileFee ?? -1) >= 0 ? t.tile * fraction(tileRate) : 0,
  };
}

// Unknown pre-removal residue is priced as mixed until concrete co-loading is confirmed.
export function finishMaterialRoutes(q, t, selective, separated) {
  if (!q.finishTakeoff) return null;
  const mixRate = q.finishDemolitionMixedShare ?? 1;
  const routes = {};
  for (const key of ["board", "tile"]) {
    const total = t[key];
    const separate = separated[key];
    const removed = Math.max(separate, total * (selective ? 1 : q.finishBaseline[key]));
    const remaining = Math.max(0, total - removed);
    const demolitionMixed = remaining * mixRate;
    routes[key] = {
      total, separate, preRemovalMixed: removed - separate,
      demolitionMixed, concreteCarryover: remaining - demolitionMixed,
    };
  }
  return routes;
}

// 두 공법의 잔재에 같은 판정 규칙을 적용한다. 혼합·기타의 미확인 성상은 견적 대상으로 둔다.
export function mixedWaste(t, split, p, q = {}) {
  const wood = t.wood - split.wood, resin = t.resin - split.resin;
  const glass = t.glass - split.glass, tile = (t.tile ?? 0) - (split.tile ?? 0), board = t.board - split.board;
  const mineral = t.mixed * (q.mixedMineral ?? 0);
  const otherCombustible = t.mixed * (q.mixedCombustible ?? 0);
  const unknown = Math.max(0, t.mixed - mineral - otherCombustible);
  const combustible = wood + resin + otherCombustible;
  const tons = t.mixed + glass + tile + board + wood + resin;
  const share = tons > 0 ? combustible / tons : 0;
  const composition = [["mineral", mineral], ["glass", glass + tile], ["board", board]].sort((a, b) => b[1] - a[1]);
  const [main, mainTons] = composition[0];
  const unclassified = unknown > 1e-9 || mainTons === 0 || Math.abs(composition[1][1] - mainTons) < 1e-9;
  const over = share > p.mixed_combustible_limit + 1e-12;
  if (!tons) return { tons, share, main: "none", fee: 0, rule: "잔재 없음" };
  if (over || unclassified) {
    const quote = p.fee_mixed_quote;
    const rule = over ? "가연물 한도 초과" : "주성상 확인 필요";
    return { tons, share, main: unclassified ? "unknown" : main, unknown, fee: quote >= 0 ? quote : p.fee_mixed_unverified, rule, needsQuote: !(quote >= 0) };
  }
  const fees = {
    mineral: combustible > 0 ? [p.fee_mixed_mineral, "건설폐재류+가연물"] : [p.fee_concrete, "건설폐재류"],
    glass: [p.fee_mixed_inert, "불연성 중심 혼합잔재"],
    board: [p.fee_board_mixed, "보드·판넬 중심 혼합잔재"],
  };
  const [fee, rule] = fees[main];
  return { tons, share, main, unknown, fee, rule };
}

// 일반해체 내부 철거 공수 중 분별 작업과 겹치는 부분 (인·일) = 내부 철거 작업조 × 면적 비례 일수.
// 공정표의 최소 일수(sched_interior_min)는 작은 건물에도 하루를 잡는 일정 하한이지 실제 철거 작업량이 아니므로 빼지 않는다.
// (최소 1일치를 빼면 64㎡ 건물에서 6인·일이 빠져 분별 추가 공수가 항상 0이 된다.)
export function generalInteriorPd(q, p) {
  return p.crew_interior * p.sched_interior_per_1000m2 * q.area_m2 / 1000;
}

export const PRESS_FINISH_BASELINE = { board: 0.6, tile: 1 };

function boardTilePd(q, p) {
  return {
    board: (q.finishAreas?.board ?? q.area_m2 * p.int_board_ratio) / p.int_board_m2_per_day,
    tile: (q.finishAreas?.tile ?? q.area_m2 * p.int_tile_ratio) / p.int_tile_m2_per_day,
  };
}

function sharedFinishShares(q) {
  const common = (q.sharedFinish ?? 0) / 100;
  return q.finishBaseline ?? { board: common, tile: common };
}

function sharedFinishPd(q, p) {
  const { board, tile } = boardTilePd(q, p);
  const shares = sharedFinishShares(q);
  return board * shares.board + tile * shares.tile;
}

function windowWork(q, p) {
  const areas = q.finishAreas ?? {};
  const knownArea = (areas.pvc ?? 0) + (areas.aluminum ?? 0);
  const totalArea = q.windowArea ?? ((areas.pvc != null || areas.aluminum != null) ? knownArea : q.area_m2 * p.window_ratio);
  const otherArea = Math.max(0, totalArea - knownArea);
  const framePd = (areas.pvc ?? 0) * p.window_pvc_pd_per_m2 + (areas.aluminum ?? 0) * p.window_al_pd_per_m2
    + otherArea * p.window_frame_pd_per_m2;
  const pvcOpening = p.window_pvc_opening_pd_per_m2 ?? p.window_frame_pd_per_m2;
  const alOpening = p.window_al_opening_pd_per_m2 ?? p.window_frame_pd_per_m2;
  const openingArea = knownArea + otherArea;
  const openingPd = q.glassPdPerM2 != null ? openingArea * q.glassPdPerM2
    : (areas.pvc ?? 0) * pvcOpening + (areas.aluminum ?? 0) * alOpening + otherArea * (pvcOpening + alOpening) / 2;
  return { framePd, openingPd, openingArea };
}

function windowPd(q, p) {
  const { framePd, openingPd } = windowWork(q, p);
  return framePd + (q.windowMode ? openingPd : 0);
}

export function windowOpeningRate(q, p) {
  if (!q.windowMode) return null;
  const { openingPd, openingArea } = windowWork(q, p);
  return openingArea > 0 ? openingPd / openingArea : q.glassPdPerM2 ?? null;
}

function commonFinishPd(q, p) {
  const windowWork = q.windowMode === "both" ? windowPd(q, p) : 0;
  return Math.max(sharedFinishPd(q, p) + windowWork, q.generalFinishPd ?? generalInteriorPd(q, p));
}

export function selExtra(q, p) {
  const A = q.area_m2;
  if (q.labor !== "quantity") {
    const baseCarpenter = A * p.sel_extra_carpenter;
    const baseLaborer = A * p.sel_extra_laborer;
    const total = baseCarpenter + baseLaborer;
    const commonWindow = q.windowMode === "both" ? Math.min(total, windowPd(q, p)) : 0;
    const remaining = total > 0 ? (total - commonWindow) / total : 0;
    const rows = [
      { item: "분별 추가 목공", qty: baseCarpenter * remaining, wage: "carpenter" },
      { item: "분별 추가 보통인부", qty: baseLaborer * remaining, wage: "laborer" },
    ];
    return { method: "paper", commonWindow, rows, persons: rows[0].qty + rows[1].qty,
      issues: ["표 3·4 차이 품의 현장 적용 및 천장 모르타르·바닥 타일 기재 의도는 확인이 필요합니다."] };
  }

  const areas = q.finishAreas ?? {};
  const hasFrameAreas = areas.pvc != null || areas.aluminum != null;
  const { board, tile } = boardTilePd(q, p);
  const windows = windowPd(q, p);
  const commonShares = sharedFinishShares(q);
  const sharedWindows = q.windowMode === "both" ? windows : 0;
  const woodFloor = (areas.woodFloor ?? 0) * (p.int_wood_floor_pd_per_m2 ?? 0);
  const pvcFloor = (areas.pvcFloor ?? 0) * (p.int_pvc_floor_pd_per_m2 ?? 0);
  const finishBeforeFloor = board + tile + windows;
  const gross = finishBeforeFloor + woodFloor + pvcFloor;
  // 자재별 공수는 보드·타일·창틀을 "떼어 내는 총공수"다. 일반해체(두 안 공통)의 내부 철거 인부도 같은 범위를
  // 철거하므로, 그대로 더하면 분별안에서 같은 작업을 두 번 센다. 입력값이 없으면 두 안에 이미 들어간
  // 내부 철거 공수를 같은 범위의 일반해체 공수로 보고 뺀다 (0을 입력하면 차감하지 않는다).
  const interiorPd = generalInteriorPd(q, p);
  const baseline = commonFinishPd(q, p);
  const extraBeforeFloor = Math.max(0, finishBeforeFloor - baseline);
  const persons = extraBeforeFloor + woodFloor + pvcFloor;
  const issues = [];
  // 창틀은 PVC·알루미늄 중 하나라도 확인되면 나머지를 0으로 보므로 추정이 아니다
  const estimated = [areas.board == null && "보드", areas.tile == null && "타일", !hasFrameAreas && "창틀"].filter(Boolean);
  if (estimated.length) issues.push(`${estimated.join("·")} 면적을 연면적 비율로 추정했습니다.`);
  if (q.generalFinishPd == null && !q.finishBaseline) issues.push(`같은 범위의 일반해체 공수가 없어 두 안 공통 내부 철거 공수 중 면적 비례분 ${interiorPd.toFixed(1)}인·일을 잠정 차감했습니다. 일반해체에서 보드·타일·창틀을 철거하지 않으면 0을 입력하세요.`);
  if (baseline > finishBeforeFloor) issues.push("일반해체 공수가 더 커 공통 범위의 추가 공수는 0인·일로 적용했습니다.");
  // 공통 선철거분을 먼저 빼고, 일반해체 추정분의 남은 차감분은 각 작업에 비례해 배분한다.
  const extraBoard = board * (1 - commonShares.board);
  const extraTile = tile * (1 - commonShares.tile);
  const extraWindow = windows - sharedWindows;
  const beforeGeneral = extraBoard + extraTile + extraWindow;
  const factor = beforeGeneral > 0 ? extraBeforeFloor / beforeGeneral : 0;
  const interior = extraBoard * factor * (0.016 / 0.028) + pvcFloor * (0.006 / 0.010);
  const tiler = extraTile * factor * (0.041 / 0.068);
  const carpenter = q.carpenterShare == null ? 0 : persons * q.carpenterShare / 100;
  // 요청한 현장 직종 비율이 있으면 그 비율을 표준 조합보다 먼저 쓴다.
  const rows = q.carpenterShare != null ? [
    { item: "분별 추가: 내장재·창틀 보통인부", qty: persons - carpenter, wage: "laborer" },
    { item: "분별 추가: 내장재·창틀 목공", qty: carpenter, wage: "carpenter" },
  ] : [
    { item: "분별 추가: 석고판·PVC계 바닥재 내장공", qty: interior, wage: "interior_finisher" },
    { item: "분별 추가: 타일공", qty: tiler, wage: "tiler" },
    { item: "분별 추가: 내장재·창틀 보통인부", qty: persons - interior - tiler, wage: "laborer" },
  ];
  return { method: "quantity", interiorPd, rows, gross, baseline, persons, issues, woodFloor, pvcFloor };
}

// 현장별 공정표와 별도로, 조사 원단위로 착수부터 반출 완료까지의 공기를 비교한다.
export function methodScheduleResearch(area, p, { rebarCut = false, crews = 1, parallelGain = 1 } = {}) {
  const production = rebarCut ? p.crush_m3_per_day_with_rebar_cut : p.crush_m3_per_day;
  const volumePerM2 = p.rc_concrete_m3_per_m2;
  const blastVariable = p.research_blast_days_per_1000m2;
  const fixedDays = {
    crush: p.research_crush_fixed_days,
    topple: p.research_topple_fixed_days,
    blast: p.research_blast_fixed_days,
  };
  if (![area, production, volumePerM2, blastVariable].every(v => Number.isFinite(v) && v > 0)
    || !Object.values(fixedDays).every(v => Number.isFinite(v) && v >= 0)
    || !Number.isInteger(crews) || crews < 1
    || !Number.isFinite(parallelGain) || parallelGain < 0 || parallelGain > 1) return null;

  const effectiveCrews = 1 + (crews - 1) * parallelGain;
  const crushVariable = 1000 * volumePerM2 / production;
  const variableDays = { crush: crushVariable, topple: crushVariable, blast: blastVariable };
  const methods = Object.fromEntries(Object.entries(fixedDays).map(([key, days]) => [key, {
    fixedDays: days,
    variableDaysPer1000m2: variableDays[key],
    totalDays: days + variableDays[key] * area / (1000 * effectiveCrews),
  }]));

  const fixedDifference = fixedDays.blast - fixedDays.crush;
  const variableDifference = crushVariable - blastVariable;
  const intersection = variableDifference === 0 ? null : 1000 * effectiveCrews * fixedDifference / variableDifference;
  const crossoverM2 = Number.isFinite(intersection) && intersection > 0 ? intersection : null;
  return {
    area, crews, effectiveCrews, production, volumePerM2, methods, crossoverM2,
    blastFasterAboveCrossover: crossoverM2 === null ? null : variableDifference > 0,
  };
}

const fieldScheduleKeys = ["totalDays", "setupDays", "interiorDays", "structureDays", "finishDays", "excavatorHours"];

function researchSchedule(q, p, method) {
  if (q.basis !== "원단위" || ![undefined, "unknown", "above", "full"].includes(q.scope)
    || (q.structure != null && q.structure !== "rc") || q.basementIncluded || q.steelWork || q.openSteelFrame
    || q.knownAsbestos || q.asbestosStatus === "present" || q.structureFactor != null
    || equipmentMode(q) !== "large" || !(q.concrete_m3 > 0)
    || Math.abs(q.concrete_m3 * RC_T_PER_M3 - (q.t?.concrete ?? 0)) > 1e-6
    || (q.masonry_m3 ?? 0) > 0 || (method === "crush" && q.height > 10)
    || ["crush", "selective"].some(mode => concreteCut(q, mode).volume > 0
      || fieldScheduleKeys.some(key => q.workSchedule?.[mode]?.[key] != null))) return null;
  const estimate = methodScheduleResearch(q.area_m2, p, { crews: excavators(q, p), parallelGain: q.parallelGain ?? 0 });
  if (!estimate) return null;
  const { fixedDays, totalDays } = estimate.methods[method];
  return { method, estimateDays: totalDays, fixedDays, variableDays: totalDays - fixedDays,
    crews: estimate.crews, effectiveCrews: estimate.effectiveCrews };
}

function alternateMethodTiming(q, p, plan, research, selections) {
  const unverifiedMethods = [...new Set(selections.filter(({ method }) => method === "topple" || (method === "blast" && research?.method !== "blast"))
    .map(({ method }) => method))];
  // 혼합 적용하는 기계·절단 공법은 기존 톤당 일수 차이를 쓴다.
  const adjusted = selections.filter(({ method }) => method === "mech" || method === "cut");
  if (!adjusted.length) return { methodDays: 0, unverifiedMethods };
  const { t } = streamTons(q, p);
  const quotedShare = q.cleanPrice == null ? 0 : (plan.finish ? q.cleanSel ?? 0 : q.cleanCrush ?? 0) / 100;
  const tons = Math.max(0, t.concrete * (1 - quotedShare));
  if (!(tons > 0)) return { methodDays: 0, unverifiedMethods };
  const methods = new Set(adjusted.map(({ method }) => method));
  const fixed = [...methods].reduce((sum, method) => sum + (p[`sm_${method}_fixed_days`] ?? 0), 0);
  const variable = adjusted.reduce((sum, { method, share }) => sum + tons * share / 1000 * (p[`sm_${method}_ddays`] ?? 0), 0);
  return { methodDays: fixed + variable, unverifiedMethods };
}

// 현장 모델의 가설·내부 철거·마무리 일수를 조사 고정일 안에 배분한다.
// 별도로 식별할 수 없는 고정일은 준비·기타로 두고 전체 공기에 포함한다.
function modeledSchedule(q, p, mode) {
  const k = q.area_m2 / 1000;
  const floors = (q.scope === "below" ? q.basementFloors : q.floors) || 1;
  const plan = planOf(q, mode);
  const selections = structureSelections(q, plan);
  const fullBlast = !Object.keys(plan.structureBySegment ?? {}).length && STRUCT_GROUPS.every(({ key }) => plan.structure?.[key] === "blast")
    && structMethodAllowed(q, "blast", p);
  const research = fullBlast && concreteCut(q, mode).active ? null : researchSchedule(q, p, fullBlast ? "blast" : "crush");
  let setup = p.sched_setup_base + p.sched_setup_per_1000m2 * k;
  const commonPd = q.labor === "quantity"
    ? (q.windowMode ? commonFinishPd(q, p) : sharedFinishPd(q, p))
    : q.windowMode === "both" ? Math.max(generalInteriorPd(q, p), windowPd(q, p)) : 0;
  let interior = Math.max(p.sched_interior_min, p.sched_interior_per_1000m2 * k, commonPd / Math.max(1, p.crew_interior));
  let finish = p.sched_finish_base + p.sched_finish_per_1000m2 * k;
  let preparation = 0;
  if (research) {
    const commonDays = setup + interior + finish;
    if (commonDays > research.fixedDays) {
      const fraction = research.fixedDays / commonDays;
      setup *= fraction;
      interior *= fraction;
      finish *= fraction;
    } else preparation = research.fixedDays - commonDays;
  }
  const m2PerDay = p.sched_struct_m2_per_day;
  const parallel = excavators(q, p) > 1 ? (q.parallelGain ?? 0) : 0;
  const capacity = 1 + (excavators(q, p) - 1) * parallel;
  const cut = concreteCut(q, mode);
  const crushShare = remainingCrushShare(q, mode);
  const cutting = cut.ready ? cut.days : 0;
  const areaDays = (p.sched_struct_base + p.sched_struct_per_floor * floors + q.area_m2 / (m2PerDay * capacity)) * crushShare;
  const volumeDays = crushSegments(q, p, mode).reduce((sum, segment) => sum + segment.days, 0) / capacity;
  const defaultCrushing = equipmentMode(q) === "mixed"
    ? (q.smallHours + q.largeHours - (q.concurrentHours ?? 0)) * crushShare / p.hours_per_day
    : Math.max(volumeDays, areaDays * (q.structureFactor ?? 1));
  const baseCrushing = research?.variableDays ?? defaultCrushing;
  const timing = alternateMethodTiming(q, p, plan, research, selections);
  const crushing = Math.max(0, baseCrushing + timing.methodDays);
  const methodDays = crushing - baseCrushing;
  const structure = crushing + cutting;
  const selective = mode === "selective" ? planExtra(q, p, plan, selections).persons / p.crew_size : 0;
  const extension = selective * (1 - (q.overlap ?? 0));
  return { setup, interior, structure, crushing, cutting, areaDays, volumeDays, finish, preparation, selective, extension, research,
    methodDays, unverifiedMethods: timing.unverifiedMethods, total: setup + interior + structure + finish + preparation + extension };
}

const schedulePhases = { setup: "가설", interior: "내부 철거", structure: "구조체", finish: "마무리" };
const scheduleInputLabels = {
  totalDays: "전체 작업일", setupDays: "가설 작업일", interiorDays: "내부 철거 작업일",
  structureDays: "구조체 작업일", finishDays: "마무리 작업일", excavatorHours: "굴착기 총 가동시간",
  equipmentQuote: "구조체 기본 장비 견적", extraWorksCost: "범위별 별도 공종 견적",
};

export function workScheduleIssues(q) {
  const issues = [];
  for (const [mode, label] of [["crush", "압쇄"], ["selective", "분별"]]) {
    const input = q.workSchedule?.[mode];
    if (!input) continue;
    for (const [key, name] of Object.entries(scheduleInputLabels)) {
      if (input[key] != null && (!Number.isFinite(input[key]) || input[key] < 0 || (key === "totalDays" && input[key] === 0))) {
        issues.push(`${label} ${name} 값을 확인하세요.`);
      }
    }
    if (input.structureDays != null && (input.structureDays < concreteCut(q, mode).days || (input.structureDays === 0 && (crushVolume(q) > 0 || q.steelWork)))) {
      issues.push(`${label} 구조체 작업일에 범위 내 구조체 해체와 절단·인양 작업일을 포함하세요.`);
    }
    if (input.totalDays != null) {
      for (const [phase, name] of Object.entries(schedulePhases)) {
        if (input[phase + "Days"] > input.totalDays) issues.push(`${label} ${name} 작업일이 전체 작업일을 초과합니다.`);
      }
      if (concreteCut(q, mode).days > input.totalDays) issues.push(`${label} 절단·인양 작업일이 전체 작업일을 초과합니다.`);
    }
  }
  return issues;
}

export function schedule(q, p, mode) {
  if (q.ifcSteelMaterialOnly) return {
    setup: 0, interior: 0, structure: 0, finish: 0, crushing: 0, cutting: 0,
    areaDays: 0, volumeDays: 0, preparation: 0, selective: 0, extension: 0, methodDays: 0,
    total: 0, modelTotal: 0, phaseDays: 0, phaseDifference: 0, research: null,
    unverifiedMethods: [], assumedPhasesExceedTotal: [],
    sources: { setup: "excluded", interior: "excluded", structure: "excluded", finish: "excluded", total: "excluded" },
  };
  const modeled = modeledSchedule(q, p, mode);
  const input = q.workSchedule?.[mode] ?? {};
  const reference = mode === "selective" ? q.workSchedule?.crush ?? {} : {};
  const before = reference.structureDays != null ? modeledSchedule(q, p, "crush") : null;
  const result = { ...modeled, sources: {}, modelTotal: modeled.total };
  for (const phase of Object.keys(schedulePhases)) {
    const entered = input[phase + "Days"], base = reference[phase + "Days"];
    const adjustment = phase === "structure" && before ? modeled.structure - before.structure : 0;
    result[phase] = entered ?? (base == null ? modeled[phase] : Math.max(phase === "structure" ? modeled.cutting : 0, base + adjustment));
    result.sources[phase] = entered != null ? "input" : base != null ? "crush-reference" : modeled.research ? "research" : "estimate";
  }
  result.crushing = Math.max(0, result.structure - result.cutting);
  result.phaseDays = result.setup + result.interior + result.structure + result.finish + result.preparation + result.extension;
  if (input.totalDays != null || input.structureDays != null) {
    result.methodDays = 0;
    result.unverifiedMethods = [];
  }
  if (input.totalDays != null) {
    result.total = input.totalDays;
    result.sources.total = "input";
  } else if (reference.totalDays != null) {
    const crush = schedule(q, p, "crush");
    result.total = Math.max(result.setup, result.interior, result.structure, result.finish, result.extension,
      reference.totalDays + result.phaseDays - crush.phaseDays);
    result.sources.total = "crush-reference";
  } else {
    result.total = result.phaseDays;
    result.sources.total = modeled.research ? "research" : "estimate";
  }
  result.phaseDifference = result.phaseDays - result.total;
  result.assumedPhasesExceedTotal = Object.entries(schedulePhases)
    .filter(([phase]) => result.sources[phase] !== "input" && result[phase] > result.total)
    .map(([, label]) => label);
  return result;
}

// 굴착기 대수: 대지가 넉넉할 때만 큰 건물에 장비를 더 넣는다 (계획서: 965㎡ 1대, 4,515㎡ 학교 2대).
// 보통·협소·진입 제한 대지는 1대 (민서, 11/14 회의록)
export const excavators = (q, p) => equipmentMode(q) === "mixed" ? 2 : (q.site === "wide" && !smallSite(q) ? Math.max(1, Math.ceil(q.area_m2 / p.area_per_excavator)) : 1);

// 공종별 하루 작업조 인원. 살수공과 구조체 보조 인부는 굴착기 대수에 비례한다.
export function crews(q, p) {
  const n = excavators(q, p);
  return { excavators: n, standing: p.crew_standing, setup: q.scaffold === false ? 0 : p.crew_setup, interior: p.crew_interior, structure: p.crew_per_excavator * n, finish: p.crew_finish };
}

// 보드·타일 철거 공수의 비용과 효과가 짝이 맞는지 확인한다. 기본값에서는 떼어 낸 보드·타일을 따로 처리하지 않고
// (분리율 0, 별도 견적 없음) 콘크리트 성상 배분도 두 공법 동일이라, 철거 비용만 들어가고 효과는 0으로 잡힌다.
// 반환: 그 비용(인건비 + 늘어난 공기의 간접비·상시 인원)과, 같은 금액을 콘크리트 성상 개선으로 상쇄하려면
// 건설폐재류에서 순수 폐콘크리트로 옮겨야 하는 비율(%p). 해당 없으면 null.
export function unbenefitedFinishLabor(q, p) {
  if (q.labor !== "quantity") return null;
  const boardSeparated = (q.boardSel ?? (p.rec_sel_board ?? 0) * 100) > (q.boardCrush ?? 0) && q.t?.board > 0 && (q.boardFee ?? p.fee_board_separate) >= 0;
  const tileSeparated = (q.tileSel ?? 0) > (q.tileCrush ?? 0) && q.t?.tile > 0 && q.tileFee >= 0;
  const concreteBenefit = (q.concreteCase === "linked"
    ? concreteGradeLink(q, p).factor > 0
    : (q.concreteCase ?? DEFAULT_CONCRETE_CASE) !== "same") || (q.cleanSel ?? 0) > 0 && q.cleanPrice != null;
  if (boardSeparated || tileSeparated || concreteBenefit) return null;
  const without = { ...q, finishAreas: { ...q.finishAreas, board: 0, tile: 0 } };
  const cost = compare(q, p).delta - compare(without, p).delta;
  if (!(cost > 1)) return null;
  const concrete = streamTons(q, p).t.concrete, saving = p.fee_concrete - p.fee_pure_concrete;
  const sharePoints = concrete > 0 && saving > 0 ? (cost / (concrete * saving)) * 100 : null;
  return { cost, sharePoints };
}

export function compare(q, p) {
  const crush = costScenario(q, p, "crush");
  const selective = q.baselinePlan && q.plan === q.baselinePlan ? crush : costScenario(q, p, "selective");
  const scenarios = selective === crush ? [crush] : [crush, selective];
  const unpricedCuts = scenarios.filter(result => result.cut.quoteMissing).map(result => result.mode);
  const unscheduledCuts = scenarios.filter(result => result.cut.daysMissing).map(result => result.mode);
  const partialTransport = (crush.transportQuote == null) !== (selective.transportQuote == null);
  const hasUnpricedDisposal = crush.unpricedDisposal.length > 0 || selective.unpricedDisposal.length > 0;
  const a = crush.schedule, b = selective.schedule;
  const deltaDays = a.sources.total === "estimate" && b.sources.total === "estimate"
    ? b.extension + (b.structure - a.structure) + (b.setup - a.setup) + (b.interior - a.interior) + (b.finish - a.finish)
    : selective.days - crush.days;
  return { crush, selective, partialTransport, hasUnpricedDisposal, unpricedCuts, unscheduledCuts, delta: selective.total - crush.total, deltaDays };
}

// 비구조 부재(분리/압쇄) × 구조 부재(공법 5종) 의 모든 조합을 계산한다. 물량이 없는 그룹·현장에서 못 쓰는 공법은 뺀다.
// 균형 기준은 일괄 압쇄 대비 추가 고품질 회수량에 톤당 가치를 부여한다.
export const OBJECTIVES = { balance: "경제성 + 재활용 균형", cost: "순비용 최소", recovery: "재활용 최대" };
export const compareCarbonPlans = (a, b) => a.co2 - b.co2 || a.total - b.total;
export function planScore(option, objective, p, baselineRecoveredTons = 0) {
  if (objective === "recovery") return -option.rate;
  if (objective === "cost") return option.total;
  const recoveredTons = option.tons ?? option.result?.recovery?.tons;
  const valuePerTon = p.recovery_value_per_t ?? p.recovery_value_per_ton;
  if (valuePerTon != null && Number.isFinite(recoveredTons)) return option.total - (recoveredTons - baselineRecoveredTons) * valuePerTon;
  return option.total - option.rate * 100 * (p.recovery_value_per_pp ?? 0);
}

export function compareScoredPlans(a, b, objective) {
  const delta = a.score - b.score;
  if (objective === "recovery") return delta || a.total - b.total;
  if (objective === "balance" && Math.abs(delta) < 1e-6) return 0;
  return delta;
}

export function evaluatePlanOption(q, p, { plan, baseline }) {
  return baseline ? costScenario({ ...q, plan: undefined }, p, "crush") : costScenario({ ...q, plan }, p, "selective");
}

export function planOptions(q, p, objective = "balance") {
  const { t } = streamTons(q, p);
  const finishTons = ["wood", "resin", "glass", "board", "tile"].reduce((sum, key) => sum + (t[key] || 0), 0);
  const available = {
    finish: finishTons > 0 || q.area_m2 > 0,
    services: serviceInstalledTons(q, p) > 0,
    metal: t.metal > 0 || (t.aluminum || 0) > 0,
  };
  const keys = PLAN_GROUPS.map(({ key }) => key).filter(key => available[key]);
  const methods = STRUCT_METHODS.map(m => m.key).filter(key => structMethodAllowed(q, key, p));
  const shares = structureShares(q);
  const activeStructure = (t.concrete || 0) > 0 ? STRUCT_GROUPS.filter(g => shares[g.key] > 0) : [];
  const baselineStructure = Object.fromEntries(STRUCT_GROUPS.map(g => [g.key, "crush"]));
  const structCombos = activeStructure.reduce((acc, g) => acc.flatMap(c => methods.filter(m => structMethodFitsGroup(m, g.key))
    .map(m => ({ ...c, [g.key]: m }))), [baselineStructure]).filter(combo => structComboRealistic(combo, activeStructure.length));
  const crush = evaluatePlanOption(q, p, { baseline: true });
  const make = (plan, result, baseline = false) => ({
    plan, label: baseline && q.ifcSteelMaterialOnly ? "일반해체 자재 기준" : planLabel(plan), result, total: result.total, days: result.days, rate: result.recovery.rate,
    tons: result.recovery.tons, co2: result.carbon.net, delta: result.total - crush.total, baseline,
    recommendable: Object.values(plan.structure).every(structMethodRecommendable) && !result.schedule.unverifiedMethods?.includes("blast"),
  });
  const options = [];
  for (let mask = 0; mask < 1 << keys.length; mask++) {
    for (const structure of structCombos) {
      const plan = { ...NO_PLAN, structure };
      keys.forEach((key, i) => { plan[key] = Boolean(mask & (1 << i)); });
      const isCrush = mask === 0 && Object.values(structure).every(m => m === "crush");
      if (isCrush) continue;
      options.push(make(plan, evaluatePlanOption(q, p, { plan })));
    }
  }
  const baseline = make({ ...NO_PLAN, structure: baselineStructure }, crush, true);
  const all = [baseline, ...options];
  const candidates = all.filter(option => option.recommendable);
  const carbonMinimum = candidates.reduce((a, b) => compareCarbonPlans(b, a) < 0 ? b : a);
  const sorted = [...candidates].sort((a, b) => a.total - b.total || b.rate - a.rate);
  let bestRate = -Infinity;
  for (const option of sorted) {
    option.pareto = option.rate > bestRate + 1e-9;
    if (option.pareto) bestRate = option.rate;
  }
  for (const option of all) option.score = planScore(option, objective, p, baseline.tons);
  const best = candidates.reduce((a, b) => compareScoredPlans(b, a, objective) < 0 ? b : a);
  const isOnly = (option, key) => Object.entries(option.plan).every(([k, v]) => k === "structure"
    ? Object.values(v).every(m => m === "crush") : v === (k === key));
  const single = Object.fromEntries(keys.map(key => [key, options.find(option => isOnly(option, key))]));
  // 한 그룹만 바꾼 조합 (수동 선택·감축 곡선용). 추천 후보에 없는 조합(발파 일부 적용)은 따로 계산하되 추천에는 넣지 않는다.
  const structSingle = Object.fromEntries(STRUCT_GROUPS.map(g => [g.key, Object.fromEntries((activeStructure.includes(g) ? methods : []).filter(m => m !== "crush" && structMethodFitsGroup(m, g.key)).map(m => {
    const structure = Object.fromEntries(STRUCT_GROUPS.map(h => [h.key, h.key === g.key ? m : "crush"]));
    const found = options.find(o => PLAN_GROUPS.every(pg => !o.plan[pg.key]) && STRUCT_GROUPS.every(h => o.plan.structure[h.key] === structure[h.key]));
    if (found || (t.concrete || 0) <= 0) return [m, found];
    const plan = { ...NO_PLAN, structure };
    return [m, { ...make(plan, costScenario({ ...q, plan }, p, "selective")), recommendable: false, outsideCandidates: true }];
  }))]));
  return { crush, baseline, options, all, candidates, best, carbonMinimum, single, structSingle, methods, available, keys, objective,
    activeGroups: activeStructure.map(g => g.key) };
}

// 면적 × 표준품셈 원단위로 물량을 추정 (IFC가 없을 때, 또는 모델 검산용)
export function quantitiesFromArea(area_m2, usage, rates) {
  const u = rates.wasteUnits[usage];
  const t = Object.fromEntries(STREAMS.map((k) => [k, (u[k] || 0) * area_m2]));
  return { area_m2, floors: 1, concrete_m3: t.concrete / rates.density.concrete, rebarFromConcrete: false, t, basis: "원단위" };
}

// 논문(박지선 외 2023) 계산을 그대로 따라 한다. 단위: 천원. 반올림 위치도 논문과 같다.
export function paperMode(c) {
  const A = c.area_m2, k = (won) => Math.round(won / 1000);
  const construction = ["general", "selective"].map((m) =>
    k(Math.round(A * c.productivity_per_m2[m].carpenter) * c.wage.carpenter) + k(Math.round(A * c.productivity_per_m2[m].laborer) * c.wage.laborer));
  const w = c.waste_t_per_m2, d = c.disposal_won_per_t;
  const common = k(A * w.concrete * d.concrete) + k(A * w.wood * d.wood) + k(A * w.resin * d.resin);
  const disposal = [common + k(A * w.mixed * d.mixed_general), common + k(A * w.mixed * d.mixed_selective)];
  const [sx, sy, sz] = c.revenue.wood.sheet_m;
  const sheets = Math.floor(Math.round(A * w.wood) / (sx * sy * sz * c.revenue.wood.density));
  const revenue = k(sheets * c.revenue.wood.won_per_sheet) + k(Math.round(A * w.resin) * c.revenue.resin.won_per_t);
  const delta = construction[1] - construction[0] - (disposal[0] - disposal[1]) - revenue;
  return { construction, disposal, revenue, sheets, delta };
}
