// 화면과 상태. 계산은 scenario.js / sensitivity.js / classify.js가 한다.
import { SORT_SCOPES, PLAN_GROUPS, STRUCT_GROUPS, STRUCT_METHODS, FLOOR_STRUCT_METHODS, OBJECTIVES, structMethodLabel, structMethodAllowed, structureShares, planOptions, planScore, selectiveEquipmentHoursPerDay, costScenario, concreteCut, steelDismantling, compare, paramValues, quantitiesFromArea, paperMode, schedule, methodScheduleResearch, STREAMS, STREAM_LABEL, SEPARATED, SITES, LABOR_METHODS, EQUIPMENT, equipmentMode, selExtra, CONCRETE_CASES, concreteGrades, streamTons, PRESS_FINISH_BASELINE, workScheduleIssues } from "./scenario.js?v=research-20261207";
import { VALIDATION_SCHEMA, MIN_CASES, SCOPES, PERIOD_UNITS, BENCHMARKS, validationCases, comparableCases, calibrateStructure, benchmark } from "./calibration.js?v=research-20261207";
import { variables, tornado, breakEven, simulate, histogram } from "./sensitivity.js?v=research-20261207";
import { CARBON_REFS, DECISION_GROUPS, abatementOptions, abatementCurve, carbonPriceSweep, decisionRobustness } from "./decision-insight.js?v=research-20261207";
import { classify, quantitiesFromElements, connectFinishTakeoff, supplement, checkAgainstUnits, elementResults, isStructuralSteelPart, reconcileElementResults, toCsv, groupKey, CATEGORY_LABEL, isOpenSteelFrame } from "./classify.js?v=research-20261207";
import { planScatter, COST_PARTS, REVENUE_COLOR, stackedBars, tornadoChart, histChart, legend, mil, num, formatCostDifference } from "./charts.js?v=reclaim-workspace-20261203";
import { ifcBuildingUse, ifcScopeElements } from "./ifc.js?v=floors-20261203";
import { structureLevels } from "./structure-levels.js?v=floors-20261203";
import { createIfcPreview } from "./ifc-preview.js?v=ifc-lines-20261203";
import { MAP_KEYS, MAP_COLOR, MAP_LABEL, elementMethod, methodById, methodTotals, mapLevels, planBounds, floorPlanSvg } from "./method-map.js?v=revit-methods-20261204";
import { reportHtml, kstStamp, fitSchedules, scheduleBasisLabel, steelScheduleBasis } from "./report.js?v=steel-schedule-20261123";
import { identifyIfcServices, ifcServiceInventory, serviceItems, serviceSalvage } from "./service-salvage.js?v=service-recovery-20261123";
import { concreteCutCandidates } from "./concrete-cut.js?v=equipment-compare-20261123";
import { concreteCutControls, concreteCutInput, cutProjectFields } from "./cut-controls.js?v=concrete-cut-20261123";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const json = async (f) => (await fetch(`assets/data/${f}`)).json();
const [rates, paper, validationDoc, kalisCases] = await Promise.all([
  json("rates.json?v=research-20261207"), json("paper2023_case.json"), json("plan-validation.json?v=cheonmasan-20261204"),
  json("plans/kalis/index.json?v=scope-report-20261123").then(d => d.items ?? []).catch(() => []),
]);
const sampleCases = validationCases(validationDoc);
const defaults = paramValues(rates);

const TABS = [["model", "건물·부재"], ["methods", "부재별 공법"], ["compare", "결과 비교"], ["impact", "환경 효과"], ["insight", "데이터 인사이트"], ["export", "내보내기"]];
const ANALYSIS_TABS = [["evidence", "근거·민감도"], ["rates", "단가"], ["validation", "검증·보정"]];
const STREAM_COLOR = { masonry: "#aa7259", concrete: "#9c9084", metal: "#4a6fa5", wood: "#b0783c", resin: "#c05a9a", glass: "#58b8d8", tile: "#9180a6", panel: "#ad9c5a", board: "#d9b23a", mixed: "#6f747d", copper: "#c8642a", aluminum: "#b8c4d0", excluded: "#d6d3ce" };
const METHOD_COLOR = { 분별: "#1baf7a", 압쇄: "#9c9084" };

// 저장소가 막힌 환경(공유 페이지 등)에서도 동작하도록 감싼다
const store = (() => { try { const s = window.localStorage; s.getItem("rc.state"); return s; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; } })();
const saved = (() => { try { return JSON.parse(store.getItem("rc.state")) || {}; } catch { return {}; } })();
const oldDefaults = { crew_size: 20, window_frame_pd_per_m2: 0.0229, indirect_per_day: 500000, crew_standing: 3, crew_per_excavator: 1 };
const loadedParams = Object.fromEntries(Object.entries(saved.p || {}).filter(([k, v]) => (
  Object.hasOwn(defaults, k) && Number.isFinite(v) && !rates.params[k].locked
  && (saved.rateRevision >= 2 || oldDefaults[k] !== v)
)));
let personalRates = { ...defaults, ...loadedParams };
const caseMap = new Map(sampleCases.map((row) => [row.id, row]));
const localCases = new Map();
try {
  const local = JSON.parse(store.getItem("rc.validation") || "null");
  if (local) for (const row of validationCases(local)) {
    const oldSample = local.revision !== 2 && caseMap.has(row.id)
      && (!row.verified || row.source === "논현동 124-1 해체계획서 p.9·19·40·118");
    if (!oldSample) localCases.set(row.id, row);
  }
} catch { /* 손상된 브라우저 데이터는 기본 목록으로 복구한다. */ }
const allCases = () => [...new Map([...caseMap, ...localCases]).values()];
const WINDOW_ASSUMPTION = "가정: 압쇄 현장도 창틀 선철거·매각";
const frameMaterials = [["al", "알루미늄", "aluminum"], ["pvc", "PVC", "resin"]];
const frameFields = frameMaterials.flatMap(([key]) => ["Count","Kg","Crush","Sel","Price"].map(suffix => key + suffix));
const disposalFields = ["boardWeight", "tileWeight", "boardCrush", "boardSel", "tileCrush", "tileSel", "boardFee", "tileFee", "metalFee"];
const concreteCutModes = [["crush", "압쇄", "Crush"], ["selective", "분별", "Sel"]];
const basementCapOwners = { above: "지상부에 귀속", below: "지하부에 귀속" };
const heightSources = { field: "현장 입력", plan: "해체계획서", "ifc-geometry": "IFC 형상 추정" };
const concreteCutFields = concreteCutModes.flatMap(([, , suffix]) => ["Volume", "Cost", "Days"].map(field => "rcCut" + field + suffix));
const workScheduleFields = {
  totalDays: "전체 작업일",
  structureDays: "구조체 작업일",
  setupDays: "가설 작업일",
  interiorDays: "내부 철거 작업일",
  finishDays: "마무리 작업일",
  excavatorHours: "굴착기 합산 가동시간 (h)",
  equipmentQuote: "구조체 굴착기·크레인 견적 (원)",
  extraWorksCost: "별도 공종 견적 (원)",
};
const workKey = (field, suffix) => "work" + field[0].toUpperCase() + field.slice(1) + suffix;
const workFields = concreteCutModes.flatMap(([, , suffix]) => Object.keys(workScheduleFields).map(field => workKey(field, suffix)));
const caseFields = ["scopeConfirmed", "basementCapOwner", "includeFoundation", "asbestosStatus", ...workFields, ...cutProjectFields, "selectiveEquipmentQuote", "selectiveEquipmentHours", "height", "equipment", "scope", "structure", "scaffold", "equipmentCrewPeriod", "craneDays", "parallelGain", "overlap", "mixedMineral", "mixedCombustible",
  "cleanCrush", "cleanSel", "cleanPrice", "transportCrush", "transportSel", "cableCrush", "cableSel", "cablePrice", "cableCommon", "copperPipeSold", "pipeInstalled", "cableInstalled", "officeMaterials", "estimateServiceArea", ...frameFields, ...disposalFields, "glassPdPerM2", "mountedBucket", "mountedLarge", "carpenterShare", "boardM2", "tileM2", "pvcM2", "alM2", "generalFinishPd", "panelTons", "groundFloors", "mountedProduction", "smallHours", "largeHours", "smallPrice", "largePrice", "concurrentHours", "cutSel", "cutCrush", "cutCommon", "steelTons", ...concreteCutFields, "openSteelCrushQuote", "openSteelSelectiveQuote", "openSteelCrushDays", "openSteelSelectiveDays"];
const defaultSiteInputs = { equipment: "auto", scope: "unknown", structure: "rc", scaffold: "yes", site: "normal", equipmentCrewPeriod: "structure" };
const settings = ["area", "floors", "usage", "site", "labor", "sortScope", "blastAllowed", ...caseFields];
const projectFields = [...settings, "areaConfirmed", "areaBasis", "overrides", "supplement", "seed", "caseId", "useCalibration", "calibrationType"];
const state = {
  tab: "model", objective: "balance", source: null, fileName: "", model: null, elements: [], overrides: {},
  manualPlan: null, manualGroup: "slab", manualFloor: "", resultFocus: "manual", impactFocus: "balance",
  area: saved.area || 2400, floors: saved.floors || 5, usage: saved.usage || "공동주택", supplement: false,
  site: saved.site in SITES ? saved.site : "normal", labor: saved.labor in LABOR_METHODS ? saved.labor : "paper",
  sortScope: saved.sortScope in SORT_SCOPES ? saved.sortScope : "matched", blastAllowed: saved.blastAllowed === true,
  equipment: "auto", scope: "unknown", structure: "rc", scaffold: "yes", equipmentCrewPeriod: "structure",
  ...Object.fromEntries(caseFields.filter(key => saved[key] != null && !workFields.includes(key) && !cutProjectFields.includes(key) && !["scopeConfirmed","basementCapOwner","includeFoundation","asbestosStatus"].includes(key)).map(key => [key, saved[key]])),
  p: personalRates, seed: 1, colorMode: "stream", busy: "", error: "",
  cases: allCases(), caseMessage: "", calibrationType: "plan", useCalibration: false,
};
let viewer = null, sim = null, mapViewer = null, mapState = { d: null, floor: "", hidden: new Set() };
const uploadedIfc = () => state.source === "ifc" && !state.plan;

function normalizeManualPlan(plans, structureSegments, selection) {
  if (!selection) return plans.baseline.plan;
  const structure = Object.fromEntries(STRUCT_GROUPS.map(({ key }) => [
    key, plans.structSingle[key]?.[selection.structure[key]] ? selection.structure[key] : "crush",
  ]));
  const byGroup = Object.fromEntries(PLAN_GROUPS.map(({ key }) => [key, Boolean(plans.available[key] && selection[key])]));
  const overrides = selection.structureBySegment ?? {};
  const structureBySegment = Object.fromEntries(structureSegments.flatMap(segment => {
    const method = overrides[segment.key];
    return segment.floor && FLOOR_STRUCT_METHODS.includes(method) && method !== structure[segment.group]
      ? [[segment.key, method]] : [];
  }));
  return { ...byGroup, structure, ...(Object.keys(structureBySegment).length ? { structureBySegment } : {}) };
}

function priceManualPlan(plans, q, structureSegments, plan) {
  if (!plan.structureBySegment) {
    return plans.all.find(({ plan: candidate }) => PLAN_GROUPS.every(({ key }) => candidate[key] === plan[key])
      && STRUCT_GROUPS.every(({ key }) => candidate.structure[key] === plan.structure[key]))?.result ?? plans.crush;
  }

  // IFC 물량비로 층을 나누고, 프로젝트에서 사용하던 그룹별 물량은 유지한다.
  const shares = structureShares(q);
  const allocation = STRUCT_GROUPS.flatMap(({ key }) => {
    const rows = structureSegments.filter(segment => segment.group === key);
    const modeled = rows.reduce((sum, row) => sum + row.share, 0);
    return modeled > 0
      ? rows.map(row => ({ ...row, share: shares[key] * row.share / modeled }))
      : [{ key, group: key, share: shares[key] }];
  });
  const allCrush = allocation.every(row => (plan.structureBySegment[row.key] ?? plan.structure[row.group]) === "crush");
  if (allCrush && PLAN_GROUPS.every(({ key }) => !plan[key])) return plans.crush;
  return costScenario({ ...q, structureSegments: allocation, plan }, state.p, "selective");
}

function manualPlanWithMethod(d, key, floor, method) {
  const { manualPlan, structureSegments } = d;
  if (PLAN_GROUPS.some(group => group.key === key)) return { ...manualPlan, [key]: method === "on" };
  const next = { ...manualPlan, structure: { ...manualPlan.structure }, structureBySegment: { ...manualPlan.structureBySegment } };
  if (floor) {
    const segment = structureSegments.find(row => row.group === key && row.floor === floor);
    next.structureBySegment[segment.key] = method;
  } else {
    next.structure[key] = method;
    for (const row of structureSegments) if (row.group === key) delete next.structureBySegment[row.key];
  }
  return normalizeManualPlan(d.plans, structureSegments, next);
}

function manualMethodVariants(d, key, floor) {
  const { plans, q, structureSegments } = d;
  const hasGroup = STRUCT_GROUPS.some(group => group.key === key);
  let methods;
  if (hasGroup) {
    if (floor && !structureSegments.some(segment => segment.floor === floor && segment.group === key)) return new Map();
    methods = floor ? FLOOR_STRUCT_METHODS : plans.methods;
    methods = methods.filter(method => method === "crush" || plans.structSingle[key]?.[method]);
  } else {
    methods = plans.available[key] ? ["off", "on"] : ["off"];
  }
  return new Map(methods.map(method => {
    const plan = manualPlanWithMethod(d, key, floor, method);
    return [method, priceManualPlan(plans, q, structureSegments, plan)];
  }));
}

function manualStructureLabel(d, key) {
  const base = d.manualPlan.structure[key];
  const byFloor = d.manualPlan.structureBySegment ?? {};
  const methods = new Set(d.structureSegments.filter(segment => segment.group === key)
    .map(segment => byFloor[segment.key] ?? base));
  if (!methods.size) return structMethodLabel(base);
  return methods.size > 1 ? "층별 공법" : structMethodLabel(methods.values().next().value);
}

function manualFloorOverrides(d) {
  const overrides = d.manualPlan.structureBySegment ?? {};
  return d.structureSegments.filter(segment => Object.hasOwn(overrides, segment.key))
    .map(segment => [segment.label, structMethodLabel(overrides[segment.key])]);
}

function recommendationsByObjective(plans, params) {
  return Object.fromEntries(Object.keys(OBJECTIVES).map(objective => {
    if (objective === plans.objective) return [objective, plans.best];
    let best = plans.options[0], bestScore = Infinity;
    for (const option of plans.options) {
      const score = planScore(option, objective, params);
      if (score < bestScore - 1e-6) {
        best = option;
        bestScore = score;
      }
    }
    return [objective, best];
  }));
}

let recommendationCache;
function projectRecommendations(q) {
  // 화면 이동·층 선택·내 공법 변경에서는 추천 조합을 다시 계산할 필요가 없다.
  const key = JSON.stringify([q, state.p, state.objective]);
  if (recommendationCache?.key === key) return recommendationCache;
  const plans = planOptions(q, state.p, state.objective);
  recommendationCache = { key, plans, recommendations: recommendationsByObjective(plans, state.p) };
  return recommendationCache;
}
const save = () => {
  if (uploadedIfc()) return;
  const values = Object.fromEntries(settings.map((key) => [key, state[key]]));
  personalRates = state.p;
  const p = Object.fromEntries(Object.entries(personalRates).filter(([key, value]) => value !== defaults[key]));
  try {
    if (state.plan && state.fileKey) {
      const project = { ...Object.fromEntries(projectFields.map(k => [k, state[k]])), supplementSelected: true, planApplied: true, planEquipmentRevision: 2, planConditionsRevision: 1 };
      store.setItem(state.fileKey, JSON.stringify(project));
    }
    for (const field of cutProjectFields) delete values[field];
    store.setItem("rc.state", JSON.stringify({ ...values, p, rateRevision: 3 })); }
  catch { /* 저장 불가여도 계산은 된다 */ }
};

// Exact uploads from the plan validation set. Partial scopes require a scoped IFC.
const uploadedPlanScopes = {
  "5149423472c717fc72e4db992187cc7a3f9650164a097389a0d8adfb8a45fea9": { usage: "비주거 RC" }, // 서대신동 474-47
  "932494c18be9ca9681ac97b101b9a1c172f1efd7a976a5d73d68dc77e49d986a": { caseFile: "01-house.json" },
  "de0ee7556962d356f80a317b79999a7ba21808488b606bf5769ffde48df54e0e": { caseFile: "02-shops.json" },
  "9955b8c35f7769961e315c49ceb6fc3d808df810237e2d744d312a93e91c9f51": { caseFile: "03-multifamily-transfer.json" },
  "7183f1414672ee0c8bb7f3aad2f07ca4fe31f00c722099531d36b45868cd25ce": { caseFile: "04-apartment.json" },
  "751394708fd409fd752605514aabf4e49b1eac1b3a337d3a71aa8cdf334dcc97": { caseFile: "05-office-above.json" },
  "38391477cec44a75adc05399b68c22e76cea1ab49a35f5a340804cc42d0081cc": { caseFile: "06-office-below.json" },
  "3978b62f946ea890f42872a89f95d2a280da1473ebf45aaa013174f756022fc3": { area: 102.3, scope: "above", usage: "비주거 RC" }, // 노량진 지상 해체 범위
  db1384a717b94437e38e4d544447fc94f7dd76d0835ea30d19ba6d3e6aba3073: { area: 23191.57, usage: "비주거 철골", finishFallbackDisabled: true, serviceAreaExcluded: true,
    planReference: {
      wasteTons: { concrete: 25000, mixed: 100, wood: 150, resin: 10 },
      wasteScope: "주1동·부속동 포함 범위 미확인",
      wastePage: 17,
      asbestosArea: { roof: 26752, ceiling: 18750 },
      asbestosPage: 147,
    },
  },
  "5082779404a13f81a1a1cf5a12d0bdb8074e2e43adcdeb8155cbb31a75f6f8a8": { area: 965.04, scope: "above", equipment: "mounted", site: "tight", validationId: "nonhyeon-124-1" },
  "1018a28b042f0d3f92c5c9c4e3ca688c7f3dfd68f9d639c000a72c3ea5d2ce16": { partialArea: 350 },
  e3f77ea809a0dcb4b5fe738638fbdf54919a8eb00e14718f1213d7a8d9bdb513: { partialArea: 266.08 },
};

async function sha256(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
}

function validRate(key, value) {
  const meta = rates.params[key];
  const signed = key === "net_wood" || key === "net_resin" || (key.startsWith("co2_") && meta.min < 0);
  const nonzero = /per_day$|per_1000m2$/.test(key) && !key.startsWith("sched_") && key !== "indirect_per_day" && key !== "crane_per_day"
    || ["crew_size", "area_per_excavator", "hours_per_day", "crush_m3_per_day_small", "sched_struct_m2_per_day",
      "rc_concrete_m3_per_m2", "crush_m3_per_day_with_rebar_cut"].includes(key);
  return Number.isFinite(value) && (signed || value >= 0) && (!nonzero || value > 0) && (meta.unit !== "비율" || value <= 1);
}

const opts = (options, value) => Object.entries(options).map(([key, label]) =>
  `<option value="${key}" ${value === key ? "selected" : ""}>${label}</option>`).join("");
const numeric = (key, label, { max = "", placeholder = "미입력" } = {}) =>
  `<label class="field">${label}<input class="input" type="number" ${key === "pvcPrice" ? "" : 'min="0"'} ${max === "" ? "" : `max="${max}"`} step="any" placeholder="${placeholder}" data-set="${key}" value="${state[key] ?? ""}"></label>`;
function heightInput() {
  if (state.scope === "below") return {};
  if (Number.isFinite(state.height) && state.height > 0) return { height: state.height, heightBasis: "field" };
  const building = state.reference?.plan?.building;
  if (building?.floors_above !== 0 && Number.isFinite(building?.height_m) && building.height_m > 0) {
    return { height: building.height_m, heightBasis: "plan" };
  }
  if (!state.model?.basementOnlyCandidate && state.model?.aboveHeight_m > 0) {
    return { height: state.model.aboveHeight_m, heightBasis: state.model.aboveHeightBasis ?? "ifc-geometry" };
  }
  return {};
}

function projectInputs() {
  return {
    area_m2: state.area, floors: state.floors, site: state.site, labor: state.labor, equipment: state.equipment,
    finishBaseline: state.labor === "quantity" ? PRESS_FINISH_BASELINE : undefined,
    scope: state.scope, structure: state.structure, ...heightInput(), scaffold: state.scaffold === "yes", equipmentCrewPeriod: state.equipmentCrewPeriod,
    smallHours: state.smallHours, largeHours: state.largeHours, smallPrice: state.smallPrice, largePrice: state.largePrice, concurrentHours: state.concurrentHours, cutSel: state.cutSel, cutCrush: state.cutCrush, cutCommon: state.cutCommon,
    craneDays: state.craneDays, groundFloors: state.groundFloors, mountedProduction: state.mountedProduction, parallelGain: (state.parallelGain ?? 0) / 100, overlap: (state.overlap ?? 0) / 100,
    mixedMineral: (state.mixedMineral ?? 0) / 100, mixedCombustible: (state.mixedCombustible ?? 0) / 100,
    transportCrush: state.transportCrush, transportSel: state.transportSel,
    selectiveEquipmentQuote: state.selectiveEquipmentQuote, selectiveEquipmentHours: state.selectiveEquipmentHours,
    workSchedule: Object.fromEntries(concreteCutModes.map(([mode, , suffix]) => [mode,
      Object.fromEntries(Object.keys(workScheduleFields).map(field => [field, state[workKey(field, suffix)]])),
    ])),
    concreteCut: Object.fromEntries(concreteCutModes.map(([mode, , suffix]) => [mode, {
      volume: state["rcCutVolume" + suffix], cost: state["rcCutCost" + suffix], days: state["rcCutDays" + suffix],
    }])),
    cleanCrush: state.cleanCrush, cleanSel: state.cleanSel, cleanPrice: state.cleanPrice, cableCrush: state.cableCrush, cableSel: state.cableSel, cablePrice: state.cablePrice, cableCommon: state.cableCommon, copperPipeSold: state.copperPipeSold, pipeInstalled: state.pipeInstalled, cableInstalled: state.cableInstalled, ...Object.fromEntries([...frameFields, ...disposalFields, "glassPdPerM2", "mountedBucket", "mountedLarge"].map(key => [key, state[key]])), carpenterShare: state.carpenterShare,
    generalFinishPd: state.generalFinishPd, concreteCase: "good", caseId: state.caseId || state.plan?.source?.validation_id,
  };
}

function derive() {
  if (!state.source) return null;
  let classified = [], scopedServices = [], q, openSteelFrame = false;
  const basementCapOwner = state.basementCapOwner ?? state.reference?.basementCapOwner ?? "below";
  if (state.source === "ifc") {
    const scopeOptions = {
      basementCapOwner,
      includeFoundation: state.includeFoundation !== false,
    };
    const included = ifcScopeElements(state.elements, state.scope, scopeOptions);
    scopedServices = ifcScopeElements(state.model.services ?? [], state.scope, scopeOptions)
      .filter(entry => !["above", "below"].includes(state.scope) || entry.floor != null);
    classified = included.map((e) => classify(e, rates, state.overrides, /^(단독|공동)주택$/.test(state.usage) ? "resin" : "aluminum"));
    classified = identifyIfcServices(classified, scopedServices);
    const raw = quantitiesFromElements(classified.filter(el => el.serviceKind !== "cable"), state.area);
    openSteelFrame = isOpenSteelFrame(classified);
    q = state.supplement && !openSteelFrame ? supplement(raw, state.usage, rates) : { ...raw, t: { ...raw.t }, added: {} };
    q.raw = raw;
    q.supplemented = state.supplement && !openSteelFrame;
  } else q = { ...quantitiesFromArea(state.area, state.usage, rates), added: {} };
  Object.assign(q, projectInputs(), { fixedComparison: true, officeRecovery: officeRecoveryEnabled(), sortScope: state.sortScope, blastAllowed: state.blastAllowed === true });
  if (state.model?.basementCapCount > 0) q.basementCapOwner = basementCapOwner;
  q.serviceInventory = ifcServiceInventory(scopedServices);
  const planBuilding = state.reference?.plan?.building;
  const planUse = ifcBuildingUse(`${planBuilding?.usage ?? ""} ${planBuilding?.name ?? ""}`, "", "");
  const serviceAreaExcluded = state.model?.serviceAreaExcluded || state.uploadedPlanScope?.serviceAreaExcluded || planUse.serviceAreaExcluded;
  if (state.estimateServiceArea !== false && !openSteelFrame && !serviceAreaExcluded && !["below", "partial"].includes(q.scope)) {
    q.serviceProfile = /^(단독|공동)주택$/.test(state.usage) ? "home" : "nonres";
  }
  const cutCandidates = state.source === "ifc" && !openSteelFrame ? concreteCutCandidates(classified, state.model, state.scope) : [];
  const cutPlan = concreteCutInput(state, state.source === "ifc" ? cutCandidates : null);
  const usesCutPlan = Boolean(state.cutRows?.length || state.cutScopeChecked);
  if (usesCutPlan) q.concreteCut = cutPlan.scenarios;
  const hasCut = concreteCutModes.some(([mode]) => concreteCut(q, mode).active);
  q.cutPlanningStatus = state.cutScopeChecked ? (hasCut ? "확인된 절단면" : "추가 절단 없음 확인")
    : usesCutPlan || cutCandidates.length > 0 || q.concrete_m3 > 0 ? "절단 범위 미확인" : null;
  const sourcePlan = state.reference?.plan;
  if (state.plan && q.equipment === "mounted" && !/탑재/.test(state.plan.demolition?.method ?? "")) q.equipment = "auto";
  q.basementIncluded = usesBasement(q.scope, state.model);
  q.basementFloors = state.model?.basementFloors ?? 0;
  q.asbestosStatus = state.asbestosStatus ?? "unknown";
  const hazard = sourcePlan?.hazards;
  q.knownAsbestos = hazard?.asbestos === true ? hazard : null;
  q.copperModeledTons = q.t.copper;
  if (q.copperPipeSold != null) q.t.copper = Math.max(q.t.copper, q.copperPipeSold);
  if (q.boardWeight != null) q.t.board = q.boardWeight;
  if (q.tileWeight != null) q.t.tile = q.tileWeight;
  q.steelWork = q.structure === "steel" || (state.source === "area" && /철골|SRC/.test(state.usage))
    || classified.some(el => ["beam", "column"].includes(el.category) && el.stream === "metal");
  if (state.steelTons != null && q.steelWork && state.source === "area") q.t.metal = state.steelTons;
  if (q.steelWork) {
    q.structuralSteelTons = state.source === "ifc"
      ? classified.reduce((weight, el) => weight + el.parts.reduce((sum, part) =>
        sum + (isStructuralSteelPart(el, part) ? part.tons : 0), 0), 0)
      : state.steelTons ?? (q.rebarFromConcrete ? 0 : q.t.metal);
  }
  q.windowMode = "both";
  if (state.source === "ifc") {
    const stairBodies = classified.filter(el => el.category === "stair" && el.bounds);
    q.overlappingTreads = classified.filter(el => el.guessedConcreteTread && el.bounds && stairBodies.some(stair =>
      stair.bounds.min.every((min, axis) => min <= el.bounds.min[axis] + 0.005
        && stair.bounds.max[axis] >= el.bounds.max[axis] - 0.005))).length;
    const windows = classified.filter(el => el.category === "window" || el.parts.some(part => part.windowAssembly));
    q.windowArea = windows.reduce((sum, el) => sum + el.area, 0);
    q.windowGlassTons = 0;
    q.alFrameTons = 0;
    q.pvcFrameTons = 0;
    for (const el of windows) for (const part of el.parts) {
      if (part.stream === "glass") q.windowGlassTons += part.tons;
      if (part.stream === "aluminum") q.alFrameTons += part.tons;
      if (part.stream === "resin") q.pvcFrameTons += part.tons;
    }
  } else {
    q.windowArea = state.alM2 != null || state.pvcM2 != null
      ? (state.alM2 ?? 0) + (state.pvcM2 ?? 0) : state.area * state.p.window_ratio;
    const residential = /^(단독|공동)주택$/.test(state.usage);
    q.pvcFrameTons = (state.pvcM2 ?? (state.alM2 == null && residential ? q.windowArea : 0)) * rates.perArea.window_frame;
    q.alFrameTons = (state.alM2 ?? (state.pvcM2 == null && !residential ? q.windowArea : 0)) * rates.perArea.window_frame;
    q.windowGlassTons = q.windowArea * rates.perArea.window_glass;
    q.t.glass = Math.max(q.t.glass, q.windowGlassTons);
    q.t.aluminum = Math.max(q.t.aluminum, q.alFrameTons);
    q.t.resin = Math.max(q.t.resin, q.pvcFrameTons);
  }
  const frameAdjustments = [];
  let frameLimit = "";
  for (const [key, label, stream] of frameMaterials) {
    const automaticFrame = Boolean(q.windowMode);
    const hasInput = automaticFrame ? state[key+"Count"] != null || state[key+"Kg"] != null : frameFields.some(field => field.startsWith(key) && state[field] != null);
    if (!hasInput) continue;
    const count = state[key+"Count"], kg = state[key+"Kg"];
    if (!Number.isInteger(count) || count < 1 || !(kg > 0) || (!automaticFrame && (state[key+"Crush"] == null || state[key+"Sel"] == null || state[key+"Price"] == null))) {
      frameLimit = label + (automaticFrame ? " 창틀의 개수와 세트당 순중량을 모두 입력하세요." : " 창틀의 개수, 세트당 순중량, 두 공법의 회수율과 인수단가를 확인하세요.");
      continue;
    }
    const tons = count * kg / 1000;
    const modeledFrames = classified.filter(el => (el.category === "window" || el.parts.some(part => part.windowAssembly)) && (key === "al" || el.layers.some(l => /pvc|vinyl|염화비닐/i.test(l.name))))
      .reduce((sum, el) => sum + el.parts.filter(part => part.stream === stream).reduce((a, part) => a + part.tons, 0), 0);
    const previousFrame = q[key+"FrameTons"] ?? modeledFrames;
    const other = Math.max(0, (q.raw?.t[stream] ?? q.t[stream]) - previousFrame);
    q.t[stream] = Math.max(q.t[stream] - previousFrame, other + tons);
    if (q.raw) {
      q.raw = { ...q.raw, t: { ...q.raw.t, [stream]: other + tons } };
      if (q.added[stream] != null) q.added[stream] = q.t[stream] - q.raw.t[stream];
    }
    q[key+"FrameTons"] = tons;
    const difference = tons - previousFrame;
    const pricePerTon = key === "al" ? (q.alPrice == null ? state.p.price_aluminum : q.alPrice * 1000) : (q.pvcPrice ?? 0) * 1000;
    if (difference !== 0) frameAdjustments.push({
      globalId: "", tag: "", category: "adjustment", floor: "", stream,
      method: label + " 창틀 수동 보정", tons: difference,
      disposal: difference * Math.max(0, -pricePerTon), revenue: difference * Math.max(0, pricePerTon),
    });
  }
  const manualAreas = { board: state.boardM2, tile: state.tileM2, pvc: state.pvcM2, aluminum: state.alM2 };
  if (state.plan?.rebar_kg_per_m3?.value && state.p.rebar_kg_per_m3 === defaults.rebar_kg_per_m3) q.rebarKgPerM3 = state.plan.rebar_kg_per_m3.value;
  q.finishAreas = { ...q.finishAreas, ...Object.fromEntries(Object.entries(manualAreas).filter(([, value]) => value != null)) };
  if (state.source === "ifc" && !openSteelFrame && q.labor === "quantity") {
    q.finishFallbackDisabled = Boolean(state.uploadedPlanScope?.finishFallbackDisabled) || q.scope === "below";
    if (q.knownAsbestos && q.asbestosStatus === "present" && state.scope === state.reference.scope) {
      const affected = q.knownAsbestos.affected_m2 ?? {};
      const positive = value => Number.isFinite(value) && value > 0 ? value : 0;
      q.finishAreaExclusions = { board: positive(affected.ceiling) + positive(affected.wall), floor: positive(affected.floor) };
    }
    connectFinishTakeoff(q, q.raw, rates, state.p);
  }
  q.panelWeightMissing = state.panelTons == null && classified.some(el => el.parts.some(part => part.stream === "panel" && !(part.tons > 0)));
  q.t.panel = state.panelTons ?? q.t.panel;
  if (state.useCalibration) {
    const cal = calibrateStructure(state.cases, q, state.p, state.calibrationType);
    if (cal.ready) q.structureFactor = cal.factor;
  }
  const incompleteCut = concreteCutModes.find(([mode]) => !concreteCut(q, mode).ready);
  const partialArea = state.source === "ifc" ? state.uploadedPlanScope?.partialArea : undefined;
  const areaLimit = partialArea
    ? `계획서의 부분 해체 범위는 ${num(partialArea, 2)}㎡입니다. 대상 부재만 포함한 IFC를 올려 주세요.`
    : state.source === "ifc" && !openSteelFrame && state.areaBasis === "bbox" && !state.areaConfirmed
      ? "IFC의 외곽 치수로 면적을 추정했습니다. 모델 탭에서 해체 대상 면적을 확인해 입력하세요."
      : "";
  const scopeLimit = state.source === "ifc" && ["below", "partial"].includes(q.scope) && !state.scopeConfirmed
    ? "모델 탭에서 해체 대상 IFC 범위와 면적을 확인하세요." : "";
  const basementLimit = q.scope === "below" && concreteCutModes.some(([mode]) => q.workSchedule[mode].totalDays == null
      || q.workSchedule[mode].structureDays == null || q.workSchedule[mode].extraWorksCost == null
      || (q.workSchedule[mode].equipmentQuote == null && q.workSchedule[mode].excavatorHours == null && q.equipment !== "mixed"))
    ? "지하부는 양 공법의 전체·구조체 작업일, 구조체 장비비 또는 가동시간, 흙막이·되메우기 등 별도 공종 견적이 필요합니다." : "";
  const scheduleIssue = workScheduleIssues(q)[0];
  const comparisonLimit = frameLimit || state.planExample?.comparisonLimit || state.reference?.example?.comparisonLimit || areaLimit || scopeLimit
    || (state.source === "ifc" && !classified.length ? "선택한 범위에 계산할 IFC 부재가 없습니다." : "")
    || (q.scope === "below" && state.source === "ifc" && !(state.model.basementFloors > 0) ? "IFC에서 지하층을 식별할 수 없습니다. 대상 부재만 포함한 IFC는 부분해체를 선택해 범위를 확인하세요." : "")
    || basementLimit || cutPlan.issues[0] || scheduleIssue
    || (incompleteCut && (usesCutPlan ? `${incompleteCut[1]}안 절단면적과 견적의 입력 범위를 확인하세요.`
      : `${incompleteCut[1]}안 콘크리트 절단·인양 부피는 전체 콘크리트 부피 이하로 입력하고, 작업일수를 함께 입력하세요.`))
    || (q.structure === "unknown" && "현장 조건에서 계획서의 구조형식을 확인하세요.")
    || (q.equipment === "mixed" && (!(q.smallHours > 0 && q.largeHours > 0) || q.smallPrice == null || q.largePrice == null || (q.concurrentHours ?? 0) > Math.min(q.smallHours, q.largeHours)) && "두 굴착기의 가동시간과 시간당 단가를 입력하세요. 동시 작업시간은 짧은 쪽 가동시간 이하여야 합니다.");
  // 부재별 처리 방식 조합을 모두 계산하고, 순비용이 가장 낮은 조합을 비교 기준(추천 조합)으로 둔다.
  const { plans, recommendations } = openSteelFrame || comparisonLimit
    ? { plans: null, recommendations: null } : projectRecommendations(q);
  const { levels: structureLevelsList, segments: structureSegments } = structureLevels(classified, state.model?.storeys);
  const manualPlan = plans && normalizeManualPlan(plans, structureSegments, state.manualPlan);
  const manualResult = plans && priceManualPlan(plans, q, structureSegments, manualPlan);
  if (plans) q.plan = plans.best.plan;
  const cmp = plans ? compare(q, state.p) : null;
  const planReference = state.source === "ifc" ? state.uploadedPlanScope?.planReference : undefined;
  const finishUnverified = Object.values(q.finishTakeoff ?? {}).some(item => item.unverified);
  const includedCostResult = !cmp ? null : cmp.delta === 0 ? "tie" : cmp.delta < 0 ? "selective" : "crush";
  const scopeLabel = SCOPES[q.scope] ?? SCOPES.unknown;
  const comparisonScope = scopeLabel + " · " + num(q.area_m2, 2) + "㎡" + (state.scope !== "below" ? " · 지상 " + num(q.floors) + "층" : "");
  const review = [];
  const serviceEstimate = serviceSalvage(q, state.p);
  if (Object.values(serviceEstimate).some(item => item.source === "area" && Object.values(item.methods).some(result => !result.confirmed))) {
    review.push("동관·폐전선 매각에 연면적 원단위를 사용했습니다. 설치량과 인수 견적을 확인하세요.");
  } else if (Object.values(serviceEstimate).some(item => item.kg > 0 && Object.values(item.methods).some(result => !result.confirmed))) {
    review.push("동관·폐전선 매각량에 비교용 회수율을 적용했습니다. 회수에 드는 작업비와 계근량을 확인하세요.");
  }
  if (Object.values(serviceEstimate).some(item => item.model.unknownCount > 0 && item.source === "ifc")) {
    review.push("일부 IFC 배관·전선의 수량정보가 부족해 산출 가능한 부재만 집계했습니다.");
  }
  if (state.source === "ifc" && (!state.scopeConfirmed || q.scope === "unknown")) review.push("IFC에 포함된 부재가 실제 해체 범위와 일치하는지 확인이 필요합니다.");
  if (q.basementCapOwner && ["above", "below"].includes(q.scope) && !state.scopeConfirmed) {
    review.push(`경계 슬래브·지붕 후보를 ${q.basementCapOwner === "below" ? "지하부" : "지상부"}에 귀속했습니다. 해체계획서의 범위와 대조하세요.`);
  }
  if (state.source === "ifc" && !state.areaConfirmed) review.push("해체 면적은 IFC에서 산정한 값입니다. 계획서나 현장 면적과 대조하세요.");
  if (state.reference?.plan?.hazards?.other === true) review.push("계획서에 기타 유해물질이 기록되어 있습니다. 포함 공종과 견적을 확인하세요.");
  if (planReference) review.push("계획서의 바닥 슬래브, 석면 등 별도 공종을 포함한 견적이 필요합니다.");
  if (finishUnverified) review.push("일부 마감재의 물량 및 분별 작업이 미산정입니다.");
  if (steelDismantling(q).excluded) review.push("구조용 철골 절단·인양 도급비가 누락됐습니다.");
  if (q.steelWork && concreteCutModes.some(([mode]) => q.workSchedule[mode].totalDays == null)) review.push("철골 절단·인양 범위가 반영된 공법별 전체 작업일을 공정표에서 확인하세요.");
  if (cmp && (cmp.crush.transportQuote == null || cmp.selective.transportQuote == null)) review.push("공법별 운반 견적이 모두 입력되기 전까지 운반비는 양쪽 소계에서 제외됩니다.");
  if (q.cutPlanningStatus === "절단 범위 미확인") review.push("콘크리트 절단 대상 범위가 미확인입니다.");
  if (cmp?.unpricedCuts.length) review.push("콘크리트 절단 견적 또는 인양비 적용 조건이 미확정입니다.");
  if (concreteCutModes.some(([mode]) => concreteCut(q, mode).daysMissing)) review.push("절단·인양으로 늘어나는 작업일이 미확인입니다.");
  if (Object.values(cutPlan.groupCosts).some(group => group.reference)) review.push("콘크리트 절단에 교량 계약 참고단가를 적용했습니다. 건물의 현장 견적을 확인하세요.");
  if (cmp?.hasUnpricedDisposal) review.push("일부 폐기물의 처리비가 소계에서 빠졌습니다.");
  if (cmp && [cmp.crush, cmp.selective].some(result => result.mixed.needsQuote)) review.push("혼합잔재에 비교용 처리단가를 적용했습니다. 성상과 인수 견적을 확인하세요.");
  if (q.asbestosStatus === "unknown") review.push("석면 조사 결과를 확인하세요.");
  if (concreteCutModes.some(([mode]) => q.workSchedule[mode].extraWorksCost == null)) {
    if (q.asbestosStatus === "present") review.push("석면 제거·처리 등 별도 공종 견적이 필요합니다.");
    if (q.basementIncluded) review.push("지하부 흙막이·되메우기 등 별도 공종 견적이 필요합니다.");
  }
  if (state.source === "ifc" && q.scope !== "below" && !state.model.basementOnlyCandidate && q.height == null) {
    review.push("IFC의 지상 높이를 산정하지 못했습니다. 해체계획서나 현장 자료에서 높이를 확인해 입력하세요.");
  } else if (q.equipment === "auto" && q.height > 10 && concreteCutModes.some(([mode]) => q.workSchedule[mode].equipmentQuote == null)) {
    review.push("높이 10m 초과 건물의 장비 운용 방식과 견적을 해체계획서에서 확인하세요.");
  }
  if (q.basementIncluded && concreteCutModes.some(([mode]) => q.workSchedule[mode].totalDays == null || q.workSchedule[mode].structureDays == null)) {
    review.push("지하부가 포함된 공정은 공법별 전체·구조체 작업일을 입력해 대조하세요.");
  }
  for (const [mode, label] of concreteCutModes) {
    const result = cmp?.[mode], phases = result?.schedule;
    if (phases?.assumedPhasesExceedTotal?.length) review.push(label + "의 추정 공종 일수가 입력한 전체 작업일을 넘습니다. 공종별 작업일을 확인하세요.");
    else if (phases?.sources?.total !== "estimate" && phases?.phaseDifference > 0.01
        && ["setup","interior","structure","finish"].some(key => phases.sources[key] === "estimate")) {
      review.push(label + " 공정 일부는 기본 산식입니다. 전체 작업일과 겹치는 공정을 공정표에서 확인하세요.");
    }
  }
  const basis = cmp && review.length ? "포함 항목 기준" : null;
  const recommended = cmp && !review.length ? includedCostResult : null;
  return { classified, q, cutCandidates, cutPlan, openSteelFrame, comparisonLimit, comparisonScope, cmp, plans, recommended, includedCostResult, review, basis, frameAdjustments, finishUnverified, planReference,
    manualPlan, manualResult, recommendations, structureLevels: structureLevelsList, structureSegments };
}

/* ---------------- 모델 ---------------- */
// 해체계획서 데이터(JSON) → 구조체 IFC를 만들어 그대로 읽어 들인다
async function loadPlan(plan, name, planExample = null) {
  try {
    if (plan.schema !== "reclaim-plan/1") throw new Error('schema가 "reclaim-plan/1"이 아닙니다');
    const { planToIfc, planConditions } = await import("./plan.js?v=scope-height-20261123");
    const b = plan.building || {};
    const conditions = planConditions(plan, { sites: SITES, equipments: EQUIPMENT });
    Object.assign(conditions.values, planExample?.inputs);
    if (!/탑재/.test(plan.demolition?.method ?? "") && conditions.values.equipment === "mounted") delete conditions.values.equipment;
    await loadIfc(new TextEncoder().encode(planToIfc(plan)).buffer, `${name} → 자동 생성 구조체 모델`, b.demolition_area_m2 || b.area_m2, plan, conditions, planExample);
  } catch (e) {
    state.error = `계획서 데이터를 읽지 못했습니다: ${e.message}`; render();
  }
}

function planAreaFor(plan, scope, referenceScope) {
  if (!plan || scope !== referenceScope) return undefined;
  const value = plan.building?.demolition_area_m2 ?? plan.building?.area_m2;
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

function modelAreaFor(model, scope) {
  if (!model) return {};
  if (scope === "below") return { area: model.basementArea, basis: model.basementBasis };
  if (scope === "above") return { area: model.aboveArea, basis: model.aboveBasis ?? model.gross.basis };
  return model.gross;
}

function referenceFor(plan, example, conditions) {
  return plan ? { plan, example, scope: conditions?.values.scope ?? "unknown", basementCapOwner: conditions?.values.basementCapOwner } : null;
}

function workReference() {
  const ref = state.reference;
  const input = ref?.plan.demolition?.work_schedule;
  if (input && state.scope === ref.scope) {
    const configured = Object.fromEntries(concreteCutModes.flatMap(([mode]) => {
      const fields = Object.keys(workScheduleFields).filter(key => Number.isFinite(input[mode]?.[key]) && input[mode][key] >= 0);
      return fields.length ? [[mode, Object.fromEntries(fields.map(key => [key, input[mode][key]]))]] : [];
    }));
    if (Object.keys(configured).length) return configured;
  }
  const row = sampleCases.find(item => item.id === state.uploadedPlanScope?.validationId);
  if (!row || state.scope !== row.scope || !row.total_days) return null;
  return { crush: { totalDays: row.total_days, structureDays: row.structure_days } };
}

function usesBasement(scope, model) {
  return scope === "below" || (scope !== "above" && (model?.basementFloors ?? 0) > 0);
}

let loadVersion = 0;
async function loadIfc(buffer, name, area, plan = null, conditions = null, planExample = null) {
  const version = ++loadVersion;
  state.busy = "IFC를 읽는 중입니다…"; state.error = ""; state.formError = ""; render();
  try {
    const { parseIfc } = await import("./ifc.js?v=floors-20261203");
    const model = await parseIfc(buffer);
    if (!model.elements.some(e => e.category !== "other" && e.volume > 0)) throw new Error("비용 산정에 사용할 건축 부재 물량을 찾지 못했습니다.");
    const digest = globalThis.crypto?.subtle ? await sha256(buffer) : null;
    const uploadedPlanScope = !plan && digest ? uploadedPlanScopes[digest] : undefined;
    let sourcePlan = plan, sourceExample = planExample;
    if (uploadedPlanScope?.caseFile) {
      sourceExample = kalisCases.find(item => item.file.endsWith("/" + uploadedPlanScope.caseFile));
      try {
        sourcePlan = await json("plans/kalis/" + uploadedPlanScope.caseFile + "?v=scope-height-20261123");
        const { planConditions } = await import("./plan.js?v=scope-height-20261123");
        conditions = planConditions(sourcePlan, { sites: SITES, equipments: EQUIPMENT });
        Object.assign(conditions.values, sourceExample?.inputs);
        if (!/탑재/.test(sourcePlan.demolition?.method ?? "") && conditions.values.equipment === "mounted") delete conditions.values.equipment;
      } catch {
        sourcePlan = null;
      }
    }
    const b = sourcePlan?.building;
    const reference = referenceFor(sourcePlan, sourceExample, conditions);
    const initialScope = uploadedPlanScope?.scope ?? reference?.scope ?? (model.basementOnlyCandidate ? "below" : "unknown");
    const referenceArea = planAreaFor(sourcePlan, initialScope, reference?.scope);
    const resolvedArea = area || referenceArea || uploadedPlanScope?.area;
    const detectedArea = modelAreaFor(model, initialScope);
    const fileKey = plan && digest ? "rc.ifc." + digest + JSON.stringify(plan.building) : null;
    if (version !== loadVersion) return;
    let previous;
    if (fileKey) {
      try { previous = JSON.parse(store.getItem(fileKey)); } catch {}
    }
    if (previous && !previous.supplementSelected) previous.supplement = false;
    if (previous && previous.basementCapOwner == null && previous.includeBasementCap === false) previous.basementCapOwner = "above";
    if (previous && previous.height === b?.height_m) delete previous.height;
    if (previous && previous.planEquipmentRevision !== 2 && /탑재|크레인/.test(plan?.demolition?.method || "")) {
      if (previous.equipment === "mounted") delete previous.equipment;
      if (previous.site === "tight" && !plan.demolition.site) delete previous.site;
    }
    const previousInputs = Object.fromEntries(projectFields.filter(key => previous?.[key] != null).map(key => [key, previous[key]]));
    Object.assign(state, { fileKey, plan, planExample, source: "ifc", model, elements: model.elements, fileName: name, overrides: {}, caseId: "", manualPlan: null, manualGroup: "slab", manualFloor: "", resultFocus: "manual", impactFocus: "balance",
      p: plan ? personalRates : { ...defaults },
      ...Object.fromEntries(caseFields.map((key) => [key, undefined])),
      uploadedPlanScope, reference, scopeConfirmed: Boolean(plan || sourcePlan || uploadedPlanScope?.scope),
      includeFoundation: true,
      asbestosStatus: sourcePlan?.hazards?.asbestos === true ? "present" : sourcePlan?.hazards?.asbestos === false ? "clear" : "unknown",
      areaBasis: resolvedArea ? "plan" : detectedArea.basis,
      areaConfirmed: Boolean(resolvedArea),
      area: resolvedArea || Math.round((detectedArea.area || model.gross.area) * 100) / 100,
      floors: initialScope === "below" ? 0 : (Number.isInteger(b?.floors_above) && b.floors_above >= 0 ? b.floors_above : model.aboveFloors ?? model.floors) });
    const usage = b?.wasteUnit in rates.wasteUnits ? b.wasteUnit
      : ifcBuildingUse(b?.usage, b?.name).usage ?? model.usage ?? "공동주택";
    Object.assign(state, { ...defaultSiteInputs, scope: initialScope, structure: plan ? "unknown" : defaultSiteInputs.structure, usage,
      labor: "quantity", supplement: false, seed: 1, useCalibration: false, calibrationType: "plan" },
      // 계획서의 현장·장비 조건은, 이 기능 이전에 저장된 값(기본값 "보통")보다 우선한다. 이후 사용자가 고친 값은 유지한다.
      conditions?.values, previousInputs,
      Object.fromEntries(["usage", "scope", "equipment", "site"].filter(key => uploadedPlanScope?.[key] != null).map(key => [key, uploadedPlanScope[key]])));
    if (conditions && !previous?.planApplied) Object.assign(state, conditions.values);
    if (previous && !previous.planConditionsRevision) {
      for (const key of ["structure", "scope"]) {
        if (previous[key] === defaultSiteInputs[key]) state[key] = conditions?.values[key] ?? "unknown";
      }
    }
    state.needsMountedProduction = conditions?.needsMountedProduction ?? false;
    state.planNotes = conditions?.notes ?? [];
    state.tab = "model"; state.colorMode = "stream";
  } catch (e) {
    if (version !== loadVersion) return;
    state.tab = "model";
    state.error = `IFC를 읽지 못했습니다: ${e.message}`;
  }
  state.busy = ""; sim = null; save(); render();
}

function scopeInputs(d) {
  const reference = state.reference;
  const modeled = modelAreaFor(state.model, state.scope);
  const referenceArea = planAreaFor(reference?.plan, state.scope, reference?.scope);
  const workingPlan = workReference();
  return `<fieldset><legend>해체 범위와 면적</legend>
    <label class="field">해체 범위 <select class="select" data-set="scope">${opts(SCOPES, state.scope)}</select></label>
    ${state.source === "ifc" ? `<p>부분해체는 대상 부재만 들어 있는 IFC를 사용하세요.</p>
      <p class="caption muted">IFC 산정 면적 ${modeled.area > 0 ? num(modeled.area,2) + "㎡" : "미확인"}${referenceArea ? " · 계획서 대상 면적 " + num(referenceArea,2) + "㎡" : ""} · 계산 면적 ${num(state.area,2)}㎡ (${state.areaBasis === "plan" ? "계획서" : state.areaBasis === "field" ? "현장 입력" : "IFC 추정"})</p>
      ${state.model.basementCapCount > 0 ? `<label class="field">경계 슬래브·지붕 후보 (${num(state.model.basementCapCount)}개)
        <select class="select" data-set="basementCapOwner">${opts(basementCapOwners, d.q.basementCapOwner)}</select></label>
        <p class="caption muted">지상·지하를 따로 계산할 때 선택한 범위에 한 번만 집계합니다. 실제 철거 대상은 해체계획서에서 확인하세요.</p>` : ""}
      ${state.scope === "below" ? `<label><input type="checkbox" data-set="includeFoundation" ${state.includeFoundation !== false ? "checked" : ""}> 기초 포함</label>` : ""}
      ${state.scope !== "unknown" ? `<label><input type="checkbox" data-set="scopeConfirmed" ${state.scopeConfirmed ? "checked" : ""}> 선택한 IFC 부재가 해체 대상 범위와 일치함을 확인</label>` : ""}
      ${reference ? `<p>연결된 계획서 · ${esc(reference.plan.source?.document ?? reference.plan.building?.name ?? "현장 계획서")}</p>` : ""}
      ${uploadedIfc() ? '<label class="btn btn-outline">현재 IFC에 계획서 JSON 연결<input type="file" id="scope-plan" accept=".json" hidden></label>' : ""}` : ""}
    ${workingPlan ? `<p>계획서 ${concreteCutModes.filter(([mode]) => workingPlan[mode]).map(([mode, label]) =>
      label + " " + (workingPlan[mode].totalDays ?? "–") + "작업일 / 구조체 " + (workingPlan[mode].structureDays ?? "–") + "일").join(" · ")}
      <button class="btn" data-act="apply-work-reference">공정표 입력값 반영</button></p>` : ""}
    <label class="field">석면 조사 결과 <select class="select" data-set="asbestosStatus">${opts({unknown:"미확인", present:"함유 자재 확인", clear:"함유 자재 없음 확인"}, state.asbestosStatus ?? "unknown")}</select></label>
    ${d?.q.knownAsbestos ? `<p class="caption muted">계획서 석면 조사 · ${esc(d.q.knownAsbestos.source ?? "함유 자재 확인")}. 해당 작업은 공법별 별도 공종 견적에 입력하세요.</p>` : ""}
  </fieldset>`;
}

function scheduleInputs(d) {
  return `<fieldset><legend>공법별 공정표·장비·별도 공종</legend>
    <p>공기는 작업일로 입력합니다. 공종이 겹치면 공종별 작업일의 합이 전체 작업일보다 길 수 있습니다. 지상 공정에서 비운 항목은 기본 산식으로 추정합니다.</p>
    <p class="caption muted">구조체 장비 견적에는 굴착기·크레인만 입력하세요. 철골·콘크리트 절단과 분별 보조 장비는 아래의 해당 입력란을 사용합니다. 석면·흙막이·되메우기 등은 별도 공종 견적에 입력하세요. 확인한 불필요 공종의 비용은 0원을 입력합니다.</p>
    <div class="form-grid">${concreteCutModes.map(([mode, label, suffix]) =>
      `<fieldset><legend>${label}</legend>${Object.entries(workScheduleFields).map(([field, name]) => {
        const result = d?.cmp?.[mode];
        const estimate = { totalDays: result?.days, structureDays: result?.schedule.structure, setupDays: result?.schedule.setup, interiorDays: result?.schedule.interior, finishDays: result?.schedule.finish, excavatorHours: result?.excavatorHours }[field];
        return numeric(workKey(field, suffix), name, { placeholder: estimate == null ? "미입력" : num(estimate,2) + " · 현재 산정" });
      }).join("")}</fieldset>`).join("")}</div>
  </fieldset>`;
}

function researchSchedulePanel(q) {
  if (q?.openSteelFrame || q?.steelWork || state.structure === "steel" || state.scope === "below") return "";
  const p = state.p;
  const estimate = methodScheduleResearch(state.area, p);
  const withRebar = methodScheduleResearch(state.area, p, { rebarCut: true });
  if (!estimate || !withRebar) return "";

  const { crush, topple, blast } = estimate.methods;
  const rows = [
    ["압쇄 · 철근 절단 제외", crush, "표준품셈 · 천마산 1건"],
    ["압쇄 · 철근 절단 포함", withRebar.methods.crush, "표준품셈 · 천마산 1건"],
    ["전도 후 지상 파쇄", topple, "잠정 가정"],
    ["발파 후 잔재 처리", blast, "남산 1건에서 환산"],
  ];
  const crossover = estimate.crossoverM2 == null
    ? "현재 계수에서 두 공기가 같아지는 양의 연면적은 없습니다."
    : `철근 절단 제외 압쇄와 발파의 공기가 같아지는 연면적은 약 <b>${num(estimate.crossoverM2)}㎡</b>입니다. 이보다 ${estimate.blastFasterAboveCrossover ? "넓으면" : "좁으면"} 참고식에서 발파 공기가 더 짧습니다.`;
  return `<section class="card workspace-panel" aria-labelledby="schedule-research-title">
    <h2 id="schedule-research-title">공법별 공기 조사</h2>
    <p class="lead">연면적 ${num(estimate.area)}㎡ · 장비 1조 기준. 고정 공기에 연면적에 비례하는 작업기간을 더합니다.</p>
    <div class="table-wrap"><table class="tbl">
      <thead><tr><th scope="col">공법</th><th scope="col" class="r">고정 (일)</th><th scope="col" class="r">변동 (일/1,000㎡)</th><th scope="col" class="r">합계 (일)</th><th scope="col">근거</th></tr></thead>
      <tbody>${rows.map(([label, value, basis]) => `<tr><th scope="row">${label}</th><td class="r">${num(value.fixedDays, 1)}</td>
        <td class="r">${num(value.variableDaysPer1000m2, 1)}</td><td class="r">${num(value.totalDays, 1)}</td><td>${basis}</td></tr>`).join("")}</tbody>
    </table></div>
    <p>${crossover}</p>
    <p class="caption muted">압쇄 생산성 ${num(estimate.production, 1)}㎥/일(철근 절단 포함 ${num(withRebar.production, 1)}㎥/일)과 잠정 콘크리트 원단위 ${num(estimate.volumePerM2, 3)}㎥/㎡를 사용합니다. 전도 변동 공기는 기본 압쇄와 같습니다. 계수는 ‘단가’에서 수정할 수 있습니다.</p>
    <p class="caption muted">허가 이후 착수부터 비교합니다. 표준품셈 생산성의 상차·운반은 별도이며 사례의 작업일·달력일과 공정 범위는 추가 확인이 필요합니다. 조사 사례 최저 ${p.research_blast_min_case_floors}층은 관측값입니다. 현장 공정표와 공법 추천에는 기존 현장 입력 및 적용 조건을 사용합니다.</p>
  </section>`;
}

function modelWorkbench(d) {
  const inventory = [["벽체", ["wall"]], ["슬래브", ["slab"]], ["기둥·보", ["column", "beam"]],
    ["내장 마감재", ["covering"]], ["설비 배관", ["pipe"]], ["철근", ["rebar"]]];
  const isIfc = state.source === "ifc";
  return `<div class="model-workspace workspace-panel">
    <section class="model-info">
      <h2>모델 정보</h2>
      <div class="drop" id="drop">
        <p class="model-file">${isIfc ? esc(state.fileName) : state.source === "area" ? "면적 기반 분석" : "IFC 파일을 선택하거나 여기에 놓으세요."}</p>
        <label class="btn btn-primary model-upload">IFC 파일 불러오기 <span aria-hidden="true">↑</span><input type="file" id="file" accept=".ifc"></label>
        <button class="btn btn-outline" data-act="sample">예시 모델 불러오기</button>
        <button class="btn btn-outline" data-act="area">IFC 없이 면적으로 계산</button>
        ${state.busy ? `<p role="status" class="badge badge-info">${esc(state.busy)}</p>` : ""}
        ${state.error ? `<p role="alert" class="badge badge-danger">${esc(state.error)}</p>` : ""}
      </div>
      <dl class="model-meta"><dt>건물 용도</dt><dd>${d ? esc(state.usage) : "—"}</dd><dt>해체 대상 면적</dt><dd>${d ? num(state.area, 2) + " m²" : "—"}</dd><dt>지상 층수</dt><dd>${d ? num(state.floors) + "층" : "—"}</dd></dl>
    </section>
    <div class="model-preview">${isIfc ? viewerBox() : `<figure class="model-placeholder"><img src="assets/img/reclaim-model.webp" alt=""><figcaption>예시 모델</figcaption></figure>`}</div>
    <section class="model-members">
      <h2>인식된 부재</h2>
      ${isIfc ? `<ul class="model-inventory">${inventory.map(([label, categories]) => `<li><span>${label}</span><strong>${num(d.classified.filter(el => categories.includes(el.category)).length)}</strong></li>`).join("")}</ul>
        <p class="model-inventory-total"><span>인식된 전체 부재</span><strong>${num(d.classified.length)}개</strong></p>`
      : `<p class="muted">${d ? "IFC를 불러오면 모델 부재를 확인할 수 있습니다." : "IFC를 불러오면 인식된 부재가 여기에 표시됩니다."}</p>`}
    </section>
  </div>
  <div class="workspace-actions model-next"><span>${isIfc ? "현장 조건과 인식된 부재를 확인하세요." : "IFC 또는 연면적으로 분석을 시작하세요."}</span>
    <button class="btn btn-primary" data-tab="methods" ${!d ? "disabled" : ""}>부재별 공법 선택 <span aria-hidden="true">↗</span></button></div>`;
}

function modelTab(d) {
  const input = `
    ${modelWorkbench(d)}
    <section class="card model-settings">
      <h2>물량과 현장 조건</h2>
      <details class="plan-source"><summary>해체계획서 데이터로 모델 만들기</summary>
        <div class="row no-print">
          <label class="btn btn-outline">계획서 데이터(JSON) 고르기<input type="file" id="planfile" accept=".json" hidden></label>
          <button class="btn btn-outline" data-act="plan-sample">계획서 예시 (가상 건물)</button>
          ${kalisCases.length ? `<select class="select" id="plancase" aria-label="국토안전관리원 해체계획서 사례">
            <option value="">국토안전관리원 사례 ${kalisCases.length}건</option>
            ${kalisCases.map(c => `<option value="${esc(c.file)}">${esc(c.label)} · ${esc(c.floors)} · ${num(c.area_m2)}㎡</option>`).join("")}
          </select>` : ""}
        </div>
      </details>
      <div class="form-grid" style="margin-top:16px">
        <div class="field"><label>해체 대상 면적 (㎡)</label><input class="input" type="number" min="1" step="any" data-set="area" value="${state.area}">${state.source === "ifc" && !d?.openSteelFrame && !state.areaConfirmed ? '<button class="btn" data-act="confirm-area">현재 면적 확인</button>' : ""}</div>
        <div class="field"><label>지상 층수 (공기 계산용)</label><input class="input" type="number" min="0" step="1" data-set="floors" value="${state.floors}"></div>
        <div class="field"><label>용도·구조 (원단위 기준)</label><select class="select" data-set="usage">${Object.keys(rates.wasteUnits).map((u) => `<option ${u === state.usage ? "selected" : ""}>${u}</option>`).join("")}</select></div>
        <div class="field"><label>대지 조건 (장비 구성)</label><select class="select" data-set="site">${Object.entries(SITES).map(([k, v]) => `<option value="${k}" ${k === state.site ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="field"><label>발파 해체 검토</label><label class="row"><input type="checkbox" data-set="blastAllowed" ${state.blastAllowed ? "checked" : ""} ${state.site === "tight" || state.site === "restricted" ? "disabled" : ""}> 주변 이격·진동 허용 여건이 확인된 현장</label><span class="caption muted">인접 건물이 가깝거나 유동인구가 많은 도심은 발파를 쓰지 않으므로 기본은 꺼 둡니다.</span></div>
        ${state.source === "ifc" ? `<div class="field"><label>모델에 없는 내장재</label><label class="row"><input type="checkbox" data-set="supplement" ${d?.openSteelFrame ? "disabled" : state.supplement ? "checked" : ""}> ${d?.openSteelFrame ? "개방형 철골 · 보충 생략" : "원단위로 보충한다"}</label></div>` : ""}
      </div>
      <details id="site-details" style="margin-top:14px"><summary>현장 조건·자재 면적 입력</summary>
        <div class="field"><label>분별 추가 품 계산</label><select class="select" data-set="labor">${Object.entries(LABOR_METHODS).map(([k, v]) => `<option value="${k}" ${k === state.labor ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        ${scopeInputs(d)}
        ${scheduleInputs(d)}
        <div class="form-grid" style="margin-top:12px">
          ${state.scope === "below" ? "" : numeric("height", "지상 높이 (m)", { placeholder: d?.q.heightBasis && d.q.heightBasis !== "field" ? `${num(d.q.height, 2)} · ${heightSources[d.q.heightBasis]}` : "미확인" })}
          <label class="field">구조체 <select class="select" data-set="structure">${opts({ unknown: "미확인", steel: "철골·철골 혼합 (절단·인양)", rc: "철근콘크리트", other: "기타·복합 구조" }, state.structure)}</select></label>
          <label class="field">장비 운용 방식 <select class="select" data-set="equipment">${opts(EQUIPMENT, state.equipment)}</select></label>
          <label class="field">가설 비계 <select class="select" data-set="scaffold">${opts({ yes: "비계공 투입", no: "비계공 0명" }, state.scaffold)}</select></label>
          <label class="field">굴착기 연동 살수·신호 배치 기간 <select class="select" data-set="equipmentCrewPeriod">${opts({ structure: "굴착기 가동시간 기준 (기본값)", all: "전체 작업일" }, state.equipmentCrewPeriod)}</select></label>
          ${state.equipment === "mixed" ? numeric("smallHours", "소형 1대 가동시간 (h)") + numeric("smallPrice", "소형 시간당 단가 (원/h)") + numeric("largeHours", "대형 1대 가동시간 (h)") + numeric("largePrice", "대형 시간당 단가 (원/h)") + numeric("concurrentHours", "확인된 동시 가동시간 (h, 기본 0)") : ""}
          ${(d?.q.steelWork || state.structure === "steel") ? (state.source === "area" ? numeric("steelTons", "확인된 구조용 강재 중량 (t, 원단위 강재 대체)") : "") + numeric("cutCommon", "양 공법 공통 철골 절단·인양 견적 (원)") + numeric("cutCrush", "압쇄안 개별 철골 견적 (원, 공통 견적 대체)") + numeric("cutSel", "분별안 개별 철골 견적 (원, 공통 견적 대체)") + `<p>공통 견적 한 건을 양쪽에 적용합니다. 공통 견적 없이 개별 견적을 넣을 때는 두 공법의 견적이 모두 있어야 반영합니다.</p>` : ""}
          ${numeric("craneDays", "탑재 해체 크레인 사용 일수")}
          ${numeric("groundFloors", "탑재 방식 · 지상 장비로 해체하는 하부 층수", { placeholder: `기본 ${state.p.mounted_ground_floors}개 층` })}
          ${numeric("mountedBucket", "탑재 굴착기 버킷 용량 (㎥)", { placeholder: "미입력 시 소형 장비 가정" })}
          ${numeric("parallelGain", "추가 굴착기 1대당 병렬 효율 (%)", { max: 100, placeholder: "기본 0%" })}
          ${numeric("overlap", "분별 추가 작업의 타 공정 병행률 (%)", { max: 100, placeholder: "기본 0%" })}
          ${numeric("mixedMineral", "혼합·기타 중 확인된 건설폐재류 (%)", { max: 100 })}
          ${numeric("mixedCombustible", "혼합·기타 중 확인된 가연물 (%)", { max: 100 })}
          <p>별도 반입 콘크리트에만 처리장 견적을 적용합니다. 나머지 폐콘크리트에만 공법별 배분을 적용합니다. 조적은 건설폐재류 단가를 적용합니다.</p>
          ${numeric("cleanCrush","압쇄 · 별도 반입 콘크리트 (%)",{max:100})}
          ${numeric("cleanSel","분별 · 별도 반입 콘크리트 (%)",{max:100})}
          ${numeric("cleanPrice","동일 반입 조건 처리장 견적 (원/t)")}
          <fieldset><legend>동관·폐전선 매각</legend>
          <p>IFC 설치량에 공법별 회수율을 적용합니다. 수량이 없으면 건물 용도와 해체 대상 연면적으로 추정합니다. 계근 중량이 있으면 그 값을 우선합니다.</p>
          <div class="form-grid">${numeric("copperPipeSold", "동관 · 양 공법 공통 매각 (t)")}
          ${numeric("cableCommon", "폐전선 · 양 공법 공통 매각 (t)")}
          ${numeric("cablePrice", "폐전선 · 순매입 견적 (원/t)", { placeholder: num(state.p.price_waste_cable * 1000) })}</div>
          <details><summary>두 공법의 폐전선 매각량이 다른 경우</summary><div class="form-grid">${numeric("cableCrush", "압쇄 매각 (t, 공통값 대체)")}${numeric("cableSel", "분별 매각 (t, 공통값 대체)")}</div></details>
          <details><summary>설치 중량으로 매각량 추정</summary>
          <p>설비 도면이나 내역서로 확인한 설치 중량을 입력하면 단가 탭의 회수율 가정을 적용합니다. 매각량을 입력한 품목은 그 값을 우선 사용합니다.</p>
          <div class="form-grid">${numeric("pipeInstalled", "동관 설치 중량 (t)")}
          ${numeric("cableInstalled", "폐전선 설치 중량 (t, 피복 포함)")}</div>
          <label><input type="checkbox" data-set="estimateServiceArea" ${state.estimateServiceArea !== false ? "checked" : ""}> IFC 설비 물량이 없으면 연면적으로 추정</label>
          </details>
          </fieldset>
          ${numeric("selectiveEquipmentHours", "분별 추가 보조 장비 총 가동시간 (h)", { placeholder: "미입력 시 추가 작업일로 추정" })}
          ${numeric("selectiveEquipmentQuote", "분별 선철거·선별 추가 장비 견적 (원)", { placeholder: "입력 시 가동시간 산정 대체" })}
          ${numeric("transportCrush", "일괄 압쇄 수집·운반 견적 (원, VAT 별도)")}
          ${numeric("transportSel", "전면 분별 수집·운반 견적 (원, VAT 별도)")}
          <p class="caption muted">현장에서 처리장까지 별도로 지불하는 수집·운반비만 입력하세요. 처리 견적에 포함된 운반비는 0원을 입력하고, 비용 자체를 모르면 비워두세요.</p>
          <fieldset><legend>창틀 회수 · 현장 확인값</legend>
          ${d?.q.windowMode ? `<p>${WINDOW_ASSUMPTION}. 주택의 재질 미확인 창틀은 PVC, 그 외는 알루미늄으로 추정합니다. 창호 유리는 혼합 반출합니다.</p>${numeric("glassPdPerM2","유리 철거 공수 (인·일/㎡)",{placeholder:"미입력 시 프로젝트 기본 창틀 품"})}` : ""}
          <p>유리·보강철을 제외한 프레임 중량을 입력하세요. 규격이 여러 개면 전체 순중량을 총 세트 수로 나눈 값을 사용하세요. 계근한 전체 중량은 1묶음으로 입력할 수 있습니다. 공법별 회수율이 같으면 같은 %를 입력하세요.</p>
          ${frameMaterials.map(([key,label]) => `<h3>${label} 창틀</h3><div class="form-grid">${numeric(key+"Count","세트 수")}${numeric(key+"Kg","세트당 순중량 (kg)")}${d?.q.windowMode ? (key === "al" ? "<p>알루미늄 창틀은 양 공법에서 전량 매각합니다.</p>" : "<p>PVC 창틀은 인수단가 입력 시 양 공법에 전량 적용합니다.</p>") : numeric(key+"Crush","압쇄 회수율 (%)",{max:100}) + numeric(key+"Sel","분별 회수율 (%)",{max:100})}${numeric(key+"Price",key === "pvc" ? "인수단가 (원/kg, 매각 + · 무상 0 · 처리비 −)" : "매입단가 (원/kg)", key === "al" && state.source === "ifc" ? {placeholder: "미입력 시 단가 탭 알루미늄 단가"} : key === "pvc" ? { placeholder: "문헌 참고 " + num(state.p.price_pvc_reference) + "원/kg" } : {})}</div>`).join("")}
          <p>현장 물량은 식별된 IFC 창틀 물량을 대체합니다. 원단위 추정량에는 확인한 창틀이 포함된 것으로 계산합니다. 철거 공수는 작업량 방식의 창틀 면적과 일반해체 공수로 계산합니다.</p></fieldset>
          ${numeric("panelTons", "폐샌드위치패널 확인 중량 (t)")}
          ${(state.source === "ifc" || state.labor === "quantity") ? [
            numeric("boardM2", "보드 면적 (㎡)", { placeholder: "IFC 또는 면적비" }),
            numeric("tileM2", "타일 면적 (㎡)", { placeholder: "IFC 또는 면적비" }),
            numeric("pvcM2", "PVC 창틀 면적 (㎡)", { placeholder: "IFC 또는 면적비" }),
            numeric("alM2", "알루미늄 창틀 면적 (㎡)", { placeholder: "IFC 또는 면적비" }),
            numeric("carpenterShare","추가 공수 중 목공 (%)",{max:100}),
            numeric("generalFinishPd", "동일 범위의 일반해체 공수 (인·일)", { placeholder: "기본: 내부 철거 공수 차감" }),
          ].join("") : ""}
        </div>
        <p class="caption muted" style="margin-top:8px">비율 합계에서 남는 혼합·기타 물량은 성상 미확인으로 계산합니다. 높이는 비교 기록에 쓰입니다. 장비 방식은 현장 조건에 맞춰 지정하세요. 작업량 방식의 공란 면적은 식별된 IFC 물량 또는 면적비를 사용합니다.</p>
      </details>
      ${state.formError ? `<p class="badge badge-danger">${esc(state.formError)}</p>` : ""}
      ${state.source === "ifc" ? `<p class="caption muted" style="margin-top:8px">연면적과 층수는 모델에서 읽어 넣어 두었습니다. 연면적은 ${state.model?.gross?.basis === "slab" ? "바닥 슬래브 면적의 합" : "모델에 바닥 슬래브가 없어 외곽 크기 × 층수로 잡은 값(실제보다 클 수 있음)"}, 층수는 층 이름에서 식별한 지하·옥상 레벨을 제외해 추정합니다. 실제 값과 다르면 고치세요.${state.model?.lengthScale && state.model.lengthScale !== 1 ? ` 이 파일의 길이 단위는 ${state.model.lengthScale === 0.001 ? "mm" : `${state.model.lengthScale} m`}이며 m로 바꿔 계산했습니다.` : ""}</p>` : ""}
      ${state.planNotes?.length ? `<p class="caption muted">계획서에서 가져온 현장 조건: ${esc(state.planNotes.map(note => note.replace(/\.+$/, "")).join(" · "))}. 실제와 다르면 현장 조건·자재 면적 입력에서 고치세요.</p>` : ""}
      ${state.source === "ifc" && state.model?.volumeCheck ? (({ qto, mesh, medianDiff, over10 }) => `<p class="caption muted">부재 부피: IFC 수량(Qto) ${num(qto)}개 · 형상 계산 ${num(mesh)}개.${qto && medianDiff != null ? ` Qto와 형상 부피 차이 중앙값 ${num(medianDiff * 100, 1)}%${over10 ? `, 10% 넘게 다른 부재 ${num(over10)}개 (Qto 값을 사용)` : ""}.` : ""}${!qto ? " Revit 내보내기에서 \"기본 수량 내보내기(Export base quantities)\"를 켜면 Revit이 계산한 부피를 씁니다." : ""}</p>`)(state.model.volumeCheck) : ""}
    </section>
    ${researchSchedulePanel(d?.q)}`;
  if (!d) return input;

  const { q, classified } = d;
  const cableTons = (q.serviceInventory.cable.kg ?? 0) / 1000;
  const total = STREAMS.reduce((s, k) => s + q.t[k], 0) + cableTons;
  // 비교 계산과 같은 기준: 콘크리트 톤수에서 추정 철근을 빼서 철근·강재 행에 넣는다
  const { t: shown, rebar, rebarAdded } = streamTons(q, state.p);
  const units = rates.wasteUnits[state.usage];
  const check = state.source === "ifc" && !d.openSteelFrame
    ? checkAgainstUnits({ ...q.raw, rebarKgPerM3: q.rebarKgPerM3 }, state.usage, rates, state.p.rebar_kg_per_m3) : [];
  const off = check.filter(c => !c.estimatedRebarTons && (c.ratio < 0.5 || c.ratio > 2));
  const estimatedMetal = check.find(c => c.estimatedRebarTons > 0);
  const streamRows = STREAMS.filter((s) => shown[s] > 0).map((s) => {
    const added = q.added[s] || 0, u = units[s];
    const label = s === "metal" && rebarAdded > 0 ? `${STREAM_LABEL[s]} <span class="muted">(철근 추정 ${num(rebarAdded, 1)}t 포함)</span>` : s === "concrete" && rebar > 0 ? `${STREAM_LABEL[s]} <span class="muted">(철근 제외)</span>` : STREAM_LABEL[s];
    return `<tr><td><i class="dot" style="background:${STREAM_COLOR[s]}"></i> ${label}</td>
      <td class="r">${num(shown[s] - added, 1)}</td><td class="r">${added ? num(added, 1) : "–"}</td><td class="r">${num(shown[s], 1)}</td>
      <td class="r">${num(shown[s] / q.area_m2, 4)}</td><td class="r">${u != null ? num(u, 4) : s === "masonry" ? "별도 원단위 없음" : "–"}</td>
      <td>${SEPARATED.has(s) ? '<span class="badge badge-success">분별 대상</span>' : ""}</td></tr>`;
  }).join("");

  let groups = "";
  if (state.source === "ifc") {
    const g = new Map();
    for (const el of classified) {
      const k = groupKey(el), x = g.get(k) || { el, n: 0, tons: 0, guessed: false };
      x.n++; x.tons += el.tons; x.guessed ||= el.guessed;
      x.missingWeight ||= el.parts.some(part => part.stream === "panel" && !(part.tons > 0));
      g.set(k, x);
    }
    groups = `<section class="card"><h2>부재 그룹별 성상</h2>
      <p class="lead" style="margin-bottom:12px">재료 이름으로 성상을 자동 분류했습니다. 틀린 곳은 직접 고치세요. <span class="badge badge-warning">추정</span>은 재료 이름으로 알 수 없어 부재 종류로 정한 것입니다.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>부재</th><th>재료 (IFC)</th><th class="r">개수</th><th class="r">톤</th><th>성상</th></tr></thead><tbody>
      ${[...g].sort((a, b) => b[1].tons - a[1].tons).map(([k, x]) => `<tr><td>${CATEGORY_LABEL[x.el.category]}</td><td>${esc(x.el.layers.map((l) => l.name).join(" + ") || "(재료 없음)")} ${x.guessed ? `<span class="badge badge-warning">${x.el.guessedConcreteTread ? "콘크리트 추정" : x.el.category === "window" ? "창틀 기본 재질 적용" : "추정"}</span>` : ""}</td>
        <td class="r">${num(x.n)}</td><td class="r">${x.missingWeight ? `${x.tons > 0 ? num(x.tons, 2) + " + " : ""}중량 미확인` : num(x.tons, 2)}</td>
        <td><select class="select sm" data-override="${esc(k)}"><option value="">자동 (${x.el.parts.length > 1 && !state.overrides[k] ? "층별" : STREAM_LABEL[x.el.stream]})</option>${[...STREAMS, "excluded"].map((s) => `<option value="${s}" ${state.overrides[k] === s ? "selected" : ""}>${STREAM_LABEL[s]}</option>`).join("")}</select></td></tr>`).join("")}
      </tbody></table></div></section>`;
  }

  const legacyCut = !state.cutRows?.length && !state.cutScopeChecked && concreteCutFields.some(key => state[key] != null)
    ? `<details><summary>이전에 입력한 부피 기준 견적</summary>
      <p>이전 입력은 압쇄 부피 비율로 굴착기 시간과 공기를 조정합니다. 새 절단면을 등록하면 확인한 절단면과 작업시간 기준을 적용합니다.</p>
      ${concreteCutModes.map(([, label, suffix]) => `<fieldset><legend>${label}안</legend><div class="form-grid">${numeric("rcCutVolume" + suffix, "절단·인양 콘크리트 (㎥)", { max: q.concrete_m3 })}${numeric("rcCutCost" + suffix, "절단·인양 도급 견적 (원)")}${numeric("rcCutDays" + suffix, "절단·인양 작업일수")}</div></fieldset>`).join("")}</details>` : "";
  return `${input}
    ${concreteCutControls(state, d, legacyCut)}
    <section class="kpis">
      <div class="card kpi"><div class="v">${num(total)} t</div><div class="l">예상 폐기물·자재 총량</div></div>
      <div class="card kpi"><div class="v">${num(total / q.area_m2, 3)}</div><div class="l">t/㎡ (원단위 합계 ${num(Object.values(units).reduce((a, b) => a + b, 0), 3)})</div></div>
      <div class="card kpi"><div class="v">${num(q.concrete_m3)} ㎥</div><div class="l">구조체 콘크리트 부피</div></div>
      <div class="card kpi"><div class="v">${num(STREAMS.filter((s) => SEPARATED.has(s)).reduce((s, k) => s + q.t[k], 0), 1)} t</div><div class="l">분별 대상 물량</div></div>
    </section>
    ${off.length ? `<div class="disclaimer"><div><strong>원단위 검산:</strong> ${off.map((c) => `${STREAM_LABEL[c.stream]} ${num(c.ratio * 100)}%`).join(", ")} — 모델 물량이 표준품셈 원단위와 2배 이상 차이 납니다. 모델에 해당 자재가 빠졌거나 분류가 틀렸을 수 있습니다.${state.supplement ? " 목재·합성수지·혼합폐기물의 부족분은 원단위로 채웠습니다." : ""}</div></div>` : ""}
    ${estimatedMetal ? `<p class="caption muted">철근·강재 원단위 검산은 철근 추정분 ${num(estimatedMetal.estimatedRebarTons, 2)}t을 포함한 참고값입니다. ${num(estimatedMetal.model, 4)}t/㎡ · 원단위 ${num(estimatedMetal.unit, 4)}t/㎡.</p>` : ""}
    ${(() => { const ex = classified.filter((e) => e.stream === "excluded"); return ex.length ? `<p class="caption muted">기타 객체 ${num(ex.length)}개(가구·가전·위생기구·조경 등, 모델 값 ${num(ex.reduce((a, e) => a + e.tons, 0))} t)는 건물 부재가 아니고 부피를 믿기 어려워 물량에서 뺐습니다. 넣으려면 아래 부재 그룹 표에서 성상을 고르세요.</p>` : ""; })()}
    ${planCard(q)}
    <section class="card"><h2>성상별 물량</h2>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>성상</th><th class="r">${state.source === "ifc" ? "모델 (t)" : "원단위 (t)"}</th><th class="r">보충 (t)</th><th class="r">합계 (t)</th><th class="r">t/㎡</th><th class="r">표준품셈 원단위</th><th></th></tr></thead>
      <tbody>${streamRows}${cableTons > 0 ? `<tr><td>피복 폐전선</td><td class="r">${num(cableTons, 3)}</td><td class="r">–</td><td class="r">${num(cableTons, 3)}</td><td class="r">${num(cableTons / q.area_m2, 4)}</td><td>IFC 수량</td><td></td></tr>` : ""}</tbody><tfoot><tr><td>합계</td><td></td><td></td><td class="r">${num(total, 1)}</td><td class="r">${num(total / q.area_m2, 4)}</td><td></td><td></td></tr></tfoot></table></div>
      ${q.rebarFromConcrete ? `<p class="caption muted" style="margin-top:8px">${q.rebarModeledTons > 0 ? `모델에 그린 철근 ${num(q.rebarModeledTons, 1)}t을 쓰고, 콘크리트 1㎥당 ${num(q.rebarKgPerM3 ?? state.p.rebar_kg_per_m3)}kg 기준 추정량에 모자란 ${num(rebarAdded, 1)}t만 더합니다.` : `철근은 모델에 없어 콘크리트 1㎥당 ${num(q.rebarKgPerM3 ?? state.p.rebar_kg_per_m3)}kg으로 추정해 고철 수익에 넣습니다 (약 ${num(rebar, 1)} t).`} 콘크리트 톤수는 철근콘크리트 단위질량 2.4t/㎥로 계산했으므로, 같은 무게를 폐콘크리트에서 빼고 처리비를 계산합니다.${q.masonry_m3 > 0 ? ` 조적 ${num(q.masonry_m3, 1)}㎥도 압쇄 장비 시간과 구조체 공기에 넣습니다.` : ""}</p>` : ""}
    </section>
    ${groups}`;
}

// 계획서에서 만든 모델이면 계획서 내용과 검산 결과를 보여준다
function planCard(q) {
  const plan = state.plan;
  if (!plan || state.source !== "ifc") return "";
  const b = plan.building, d = plan.demolition || {}, model = (q.raw || q).t.concrete, want = plan.check?.waste_concrete_t;
  const assumed = Object.entries(plan.sections).filter(([, s]) => s.assumed).map(([k]) => k);
  return `<section class="card"><h2>해체계획서에서 읽은 정보</h2>
    ${planExampleNotice()}
    <div class="table-wrap"><table class="tbl"><tbody>
      <tr><th>건물</th><td>${esc(b.name)} · ${esc(b.usage)} · ${esc(b.structure)}${b.built ? ` · ${esc(b.built)}년` : ""} · 지하 ${esc(b.floors_below)} / 지상 ${esc(b.floors_above)}층</td></tr>
      <tr><th>면적</th><td>연면적 ${num(b.area_m2, 1)}㎡ · 해체 연면적 ${num(b.demolition_area_m2, 2)}㎡</td></tr>
      <tr><th>해체</th><td>${esc(d.scope || "–")} · ${esc(d.method || "–")}${d.period ? ` · ${esc(d.period.join(" ~ "))}` : ""}</td></tr>
      <tr><th>재료</th><td>콘크리트 ${esc(plan.materials?.concrete_fck_MPa ?? "–")}MPa · 철근 ${esc(plan.materials?.rebar_fy_MPa ?? "–")}MPa · 철근량 ${esc(plan.rebar_kg_per_m3?.value ?? "–")}kg/㎥ ${esc(plan.rebar_kg_per_m3?.note)}</td></tr>
      <tr><th>유해물질</th><td>석면 ${plan.hazards?.asbestos === true ? "검출" : plan.hazards?.asbestos === false ? "자료상 미검출" : "미확인"} ${esc(plan.hazards?.note)}</td></tr>
      <tr><th>부재</th><td class="mono">${esc(Object.entries(plan.sections).map(([k, s]) => `${k} ${s.t ? "T" + s.t : s.b + "×" + s.h}${s.material ? " " + s.material : ""}`).join(" · "))}</td></tr>
      ${plan.source?.document ? `<tr><th>출처</th><td>${esc(plan.source.document)} ${esc(plan.source.pages)}</td></tr>` : ""}
    </tbody></table></div>
    ${want ? `<p style="margin-top:12px"><strong>검산:</strong> 생성한 모델의 콘크리트 ${num(model)}t ÷ 계획서 폐콘크리트 약 ${num(want)}t = <strong>${num((model / want) * 100)}%</strong>. 물량 비교에는 부재 포함 범위와 산출 기준의 차이가 있을 수 있습니다.</p>` : ""}
    <p class="caption muted" style="margin-top:8px">계획서 데이터에 입력된 부재의 물량을 집계합니다. 원단위 보충을 켜면 모델에 빠진 일부 폐기물량을 추정합니다.${assumed.length ? ` 치수를 가정한 부재: ${esc(assumed.join(", "))}.` : ""} ${esc(plan.source?.note || "")}</p>
  </section>`;
}

function viewerBox() {
  const items = state.colorMode === "stream" ? STREAMS.map((s) => [STREAM_LABEL[s], STREAM_COLOR[s]]) : [["분별해체 대상", METHOD_COLOR.분별], ["구조체와 함께 압쇄 (반투명)", METHOD_COLOR.압쇄]];
  return `<div class="viewer" id="viewer"><div class="modes no-print">
      <button class="btn btn-sm ${state.colorMode === "stream" ? "btn-secondary" : "btn-outline"}" data-color="stream">성상별</button>
      <button class="btn btn-sm ${state.colorMode === "method" ? "btn-secondary" : "btn-outline"}" data-color="method">분별 / 압쇄</button>
    </div><div class="pick" id="pick">부재를 누르면 정보가 나옵니다. 끌어서 돌리고, 휠로 확대합니다.</div></div>${legend(items)}`;
}

async function mountViewer(d) {
  viewer?.dispose(); viewer = null;
  const box = $("#viewer");
  if (!box || !state.model) return;
  const model = state.model;
  const byId = new Map(d.classified.map((e) => [e.expressID, e]));
  const color = id => {
    const e = byId.get(id);
    if (!e) return null;
    if (state.colorMode === "stream") return STREAM_COLOR[e.stream];
    return SEPARATED.has(e.stream) ? METHOD_COLOR.분별 : [METHOD_COLOR.압쇄, 0.06];
  };
  try {
    const { createViewer } = await import("./viewer3d.js?v=methodmap-20261204");
    if (!box.isConnected) return;
    const pick = box.querySelector("#pick");
    viewer = createViewer(box, model, color, id => {
      const e = byId.get(id);
      pick.innerHTML = e ? `<strong>${CATEGORY_LABEL[e.category]}</strong> ${esc(e.name)} · ${e.floor}층 · ${num(e.tons, 3)} t · ${STREAM_LABEL[e.stream]}<br><span class="muted">${esc(e.layers.map(l => l.name).join(" + ") || "재료 없음")} · Revit ID ${esc(e.tag || "–")}</span>` : "부재를 누르면 정보가 나옵니다.";
    });
  } catch {
    if (box.isConnected) box.querySelector("#pick").textContent = "3D 모델을 표시하지 못했습니다. 부재 목록과 계산 결과는 사용할 수 있습니다.";
  }
}

/* ---------------- 단가 ---------------- */
function ratesTab() {
  const r = paperMode(paper), ok = r.delta === paper.expected.delta;
  let last = "", rows = "";
  for (const [k, v] of Object.entries(rates.params)) {
    if (v.legacy) continue;
    if (v.group !== last) { rows += `<tr class="grp"><td colspan="5">${v.group}</td></tr>`; last = v.group; }
    const changed = state.p[k] !== v.value;
    const shown = v.optional && state.p[k] < 0 ? "" : state.p[k];
    rows += `<tr><td>${esc(v.label)} ${v.assumed ? '<span class="badge badge-warning">가정</span>' : ""} ${changed ? '<span class="badge badge-info">수정됨</span>' : ""}</td>
      <td class="r"><input class="input sm" type="number" step="any" data-p="${k}" value="${shown}" ${v.locked ? "disabled" : ""} ${v.optional ? 'placeholder="미확인"' : ""}></td><td>${v.unit}</td>
      <td class="muted">${v.min != null ? `${num(v.min, v.min < 1 ? 5 : v.min < 10 ? 2 : 0)} ~ ${num(v.max, v.min < 1 ? 5 : v.min < 10 ? 2 : 0)}${v.sample === false ? " (대안 비교용)" : ""}` : "–"}</td>
      <td class="muted">${esc(rates.sources[v.source] || "프로젝트 기본값")}${v.date ? ` · ${v.date}` : ""}${v.ref ? `<br><small>${esc(v.ref)}</small>` : ""}</td></tr>`;
  }
  return `<section class="card"><div class="row" style="justify-content:space-between"><h2>단가·품·회수율</h2><button class="btn btn-outline btn-sm no-print" data-act="reset">기본값으로 되돌리기</button></div>
      <p class="lead" style="margin-bottom:12px">값을 고치면 비교 결과가 바로 다시 계산됩니다. 모의시행은 탐색 범위가 설정된 입력을 바꿔 비교합니다. 대안 비교용 값과 서로 다른 조건의 공고 단가는 별도로 비교합니다.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th class="r">값</th><th>단위</th><th>범위 (최소 ~ 최대)</th><th>출처 · 기준</th></tr></thead><tbody>${rows}</tbody></table></div>
    </section>
    <section class="card"><h2>엔진 검증: 기준 논문 재현 <span class="badge ${ok ? "badge-success" : "badge-danger"}">${ok ? "일치" : "불일치"}</span></h2>
      <p class="lead" style="margin-bottom:12px">${esc(rates.sources.paper)}의 5층 공동주택 2,400㎡ 사례를 같은 식으로 계산한 결과입니다 (단위: 천원).</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th class="r">일반 해체</th><th class="r">분별 해체</th><th class="r">논문 값</th></tr></thead><tbody>
        <tr><td>시공비</td><td class="r">${num(r.construction[0])}</td><td class="r">${num(r.construction[1])}</td><td class="r">${paper.expected.construction.map((x) => num(x)).join(" / ")}</td></tr>
        <tr><td>폐기물 처리비</td><td class="r">${num(r.disposal[0])}</td><td class="r">${num(r.disposal[1])}</td><td class="r">${paper.expected.disposal.map((x) => num(x)).join(" / ")}</td></tr>
        <tr><td>재활용 수익</td><td class="r">–</td><td class="r">${num(r.revenue)}</td><td class="r">${num(paper.expected.revenue)}</td></tr>
        </tbody><tfoot><tr><td>Δ (분별 − 일반)</td><td></td><td class="r">${num(r.delta)}</td><td class="r">${num(paper.expected.delta)}</td></tr></tfoot></table></div>
      <p class="caption muted" style="margin-top:8px">논문은 재활용 수익을 제품 판매가(합판 4,000원/장, 그래뉼 850천원/t)로 잡았습니다. 이 프로그램의 비교는 폐자재 매각가를 기본으로 씁니다.</p>
    </section>`;
}

/* ---------------- 비교 ---------------- */
function planExampleNotice() {
  if (!state.planExample) return "";
  const scope = state.plan.demolition?.scope;
  return `<div class="disclaimer"><div><strong>도면 기반 추정 모델</strong> · ${esc(scope)}
    <br>도면에서 판독하거나 가정한 치수를 사용했습니다. 실측 물량과 공사비를 확인하려면 별도 자료가 필요합니다.
    ${state.planExample.costNote ? `<br>${esc(state.planExample.costNote)}` : ""}
    ${state.plan.hazards?.asbestos === true ? "<br>계획서에 석면이 기록되어 있습니다. 석면 조사·제거·처리 비용은 별도 공종 견적에 반영합니다." : ""}
  </div></div>`;
}

function planLimitNotice(d) {
  return `<section class="card"><h2>경제성 산정 보류</h2><p>${esc(state.fileName)}</p>
    ${planExampleNotice()}<p>${esc(d.comparisonLimit)}</p><p class="caption muted">선택한 해체 범위 ${esc(d.comparisonScope)}</p>
    <div class="row"><button class="btn btn-outline" data-act="scope-settings">현장 조건·모델 물량 보기</button>
    ${d.cutPlan.issues.length ? '<button class="btn btn-outline" data-act="cut-settings">절단면 입력 수정</button>' : ""}</div></section>`;
}

function openSteelNotice(d) {
  const { openSteelCrushQuote: crush, openSteelSelectiveQuote: selective, openSteelCrushDays: crushDays, openSteelSelectiveDays: selectiveDays } = state;
  const ready = crush != null && selective != null;
  const delta = ready ? selective - crush : null;
  const p = state.p;
  const crushMaterials = costScenario(d.q, p, "crush").rows.filter(row => row.group === "처리비" || row.group === "매각수익");
  const concreteNames = new Set([...concreteGrades(p, false, d.q.concreteCase).map(grade => grade.name), "별도 반입 콘크리트 (현장 견적)"]);
  const selectiveConcrete = costScenario(d.q, p, "selective").rows.filter(row => row.group === "처리비" && concreteNames.has(row.item));
  const selectiveMaterials = [...crushMaterials.filter(row => row.group !== "처리비" || !concreteNames.has(row.item)), ...selectiveConcrete];
  const byItem = rows => new Map(rows.map(row => [row.item, row]));
  const crushRows = byItem(crushMaterials), selectiveRows = byItem(selectiveMaterials);
  const names = new Set([...crushRows.keys(), ...selectiveRows.keys()]);
  const amountCell = value => '<td class="r">' + num(value) + '원</td>';
  const materialCell = row => row ? '<td class="r">' + num(row.qty, 2) + ' ' + row.unit + ' · ' + num(row.amount) + '원</td>' : '<td class="r">–</td>';
  const net = rows => rows.reduce((sum, row) => sum + row.amount, 0);
  return `<section class="card"><h2>개방형 철골 · IFC 비용 비교</h2>
    <p>${esc(state.fileName)} · IFC 강재 ${num(d.q.t.metal, 2)}t · 콘크리트 ${num(d.q.t.concrete, 2)}t · 합성수지 ${num(d.q.t.resin, 2)}t</p>
    ${d.q.panelWeightMissing ? '<p class="caption muted">부속 샌드위치패널 중량 미확인 · 견적에 철거와 처리 범위를 확인하세요.</p>' : ""}
    <p class="verdict">IFC 물량 기준으로 폐콘크리트 처리비와 매각수익을 비교합니다.</p>
    <p class="caption muted">폐콘크리트 성상은 압쇄 ${concreteGradeLabel(d.q, p, false)}%, 분별 ${concreteGradeLabel(d.q, p, true)}%를 적용합니다. 구조용 철골 회수율은 공통입니다. 고철 수익에는 기초 콘크리트에서 추정한 철근 회수분도 포함합니다. 철골 절단·인양비, 현장 인건비와 운반비는 아래 현장 순견적에 포함해 비교할 수 있습니다.</p>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>IFC 물량 기준</th><th class="r">일반해체</th><th class="r">분별해체</th></tr></thead><tbody>
    ${[...names].map(name => "<tr><td>" + esc(name) + "</td>" + materialCell(crushRows.get(name)) + materialCell(selectiveRows.get(name)) + "</tr>").join("")}
    </tbody><tfoot><tr><td>처리비 − 매각수익</td>${amountCell(net(crushMaterials))}${amountCell(net(selectiveMaterials))}</tr></tfoot></table></div>
    <details ${crush != null || selective != null || crushDays != null || selectiveDays != null ? "open" : ""}><summary>현장 순견적과 작업일 비교</summary>
    <p>철골 절단·인양, 마감재 철거, 반출·처리까지 같은 범위의 총견적에서 고철 매각대금을 뺀 금액을 입력하세요.</p>
    <div class="form-grid">
      ${numeric("openSteelCrushQuote", "일반해체 순견적 (원)")}
      ${numeric("openSteelSelectiveQuote", "분별해체 순견적 (원)")}
      ${numeric("openSteelCrushDays", "일반해체 작업일수 (선택)")}
      ${numeric("openSteelSelectiveDays", "분별해체 작업일수 (선택)")}
    </div>
    ${state.formError ? `<p class="badge badge-danger">${esc(state.formError)}</p>` : ""}
    ${ready ? `<p class="verdict">${Math.trunc(delta) === 0 ? "두 해체안의 순견적이 같습니다." : (delta < 0 ? "분별해체" : "일반해체") + " 순견적이 " + formatCostDifference(Math.abs(delta)) + " 낮습니다."}</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th class="r">일반해체</th><th class="r">분별해체</th></tr></thead><tbody>
      <tr><td>순견적</td><td class="r">${num(crush)}원</td><td class="r">${num(selective)}원</td></tr>
      <tr><td>예정 작업일수</td><td class="r">${crushDays == null ? "미입력" : num(crushDays, 1) + "일"}</td><td class="r">${selectiveDays == null ? "미입력" : num(selectiveDays, 1) + "일"}</td></tr>
      </tbody></table></div>` : '<p class="caption muted">두 순견적을 입력하면 전체 공사비 차이가 표시됩니다.</p>'}
    </details>
    <button class="btn btn-outline" data-tab="model">IFC 물량 보기</button></section>`;
}


function concreteGradeLabel(q, p, selective) {
  return concreteGrades(p, selective, q.concreteCase, q)
    .map(grade => num(grade.share * 100, 1)).join(" / ");
}

function estimateAssumptions(q, p, steelTiming) {
  const services = serviceSalvage(q, p);
  const rows = [
    ["미회수 철근", `폐콘크리트와 함께 반출 · ${num(p.fee_concrete)}원/t`],
    ...serviceItems.map(([kind, label]) => {
      const { kg, price, methods } = services[kind];
      return [`${label} 매각`, `${serviceBasis(services[kind])}${kg == null ? "" : ` · 설치 ${num(kg, 1)}kg`} · ${num(price)}원/kg · ${
        concreteCutModes.map(([mode, name]) => `${name} ${serviceYield(methods[mode])}`).join(" / ")}`];
    }),
    ["미회수 기타 금속", `혼합 반출 · ${num(p.fee_mixed_unverified)}원/t`],
    ["폐콘크리트 성상 배분", `비교용 고정 가정 · 압쇄 ${concreteGradeLabel(q, p, false)}% · 분별 ${concreteGradeLabel(q, p, true)}% (순수 / 가연물 제거 / 가연물 5% 이하). 현장 실측 성상 미확인. 별도 반입 견적 적용분은 이 배분에서 제외.`],
    ["보드·타일 공통 선철거", q.labor === "quantity" ? "보드 60%, 타일 100%" : "논문 차이 품 적용"],
    ["운반비", q.transportCrush == null || q.transportSel == null ? `톤당 ${num((state.p.load_per_t ?? 0) + (state.p.haul_per_t ?? 0))}원 (상차+30km 운반, 천마산 계약단가)` : "현장 견적 적용"],
    ["탑재 장비", equipmentMode(q) === "mounted"
      ? `${num((q.mountedBucket != null ? q.mountedBucket > 0.3 : q.mountedLarge) ? p.crush_m3_per_day : p.crush_m3_per_day_small, 1)}㎥/일${q.mountedBucket == null ? (q.mountedLarge ? " (32톤급, 대형 가정)" : " (프로젝트 기본 소형 장비)") : ` (버킷 ${q.mountedBucket}㎥)`}`
      : "지상 장비 적용"],
  ];
  if (state.source === "ifc" && q.scope !== "below" && !state.model.basementOnlyCandidate) {
    rows.push(["지상 높이", q.height == null ? "미확인 · 해체계획서 또는 현장 자료 확인" : `${num(q.height, 2)}m · ${heightSources[q.heightBasis]}`]);
  }
  if (q.basementCapOwner && ["above", "below"].includes(q.scope)) {
    rows.push(["경계 슬래브·지붕 후보", basementCapOwners[q.basementCapOwner]]);
  }
  if (q.finishTakeoff) {
    rows.push(["보드·타일 면적 및 중량", Object.entries(q.finishTakeoff).map(([key, item]) =>
      `${STREAM_LABEL[key]} ${item.unverified ? "확인된 면적·중량 미입력" : `${num(item.area, 1)}㎡${item.estimatedArea ? " (환산·추정)" : ""} / ${num(item.tons, 2)}t${item.estimatedWeight ? " (면적·가정 두께·밀도 추정)" : ""}`}`).join(" · ")]);
    rows.push(["마감재 반출", `분리 견적 미입력분과 콘크리트 동반량 미확인분은 혼합 반출(프로젝트 가정). 기존 미분류 혼합잔재 중 ${num(q.finishMixedReallocated, 2)}t를 마감재로 재분류.`]);
  }
  if (Object.values(services).some(item => item.kg > 0)) rows.push(["설비 회수", "회수율은 비교용 가정입니다. 면적 추정분의 미회수 처리경로와 인발·선별 추가 공사비는 현장 확인 필요."]);
  if (q.cutPlanningStatus) rows.push(["콘크리트 특수절단 범위", q.cutPlanningStatus]);
  if (!concreteCutModes.some(([mode]) => concreteCut(q, mode).active)) rows.push(["골조 해체 장비", "분별안은 내·외장재 선철거 후 압쇄안과 같은 굴착기·압쇄기를 사용한다고 가정"]);
  for (const [mode, label] of concreteCutModes) {
    const cut = concreteCut(q, mode);
    if (!cut.active || !cut.ready) continue;
    const cost = cut.quoteMissing ? `비용 일부 미확정${cut.cost > 0 ? " · 확인 및 가정 소계 " + num(cut.cost) + "원" : ""}`
      : `${cut.costBasis === "reference" ? "공개 참고단가 포함 " : ""}${num(cut.cost)}원`;
    const scheduleInput = q.workSchedule[mode];
    const days = scheduleInput.totalDays != null || scheduleInput.structureDays != null ? "확인 공정표에 포함"
      : cut.daysMissing ? "추가 공기 미확인" : `공기 +${num(cut.days, 2)}일`;
    rows.push([`${label}안 콘크리트 절단·인양`, cut.area != null
      ? `${num(cut.area, 3)}㎡ · ${cost} · ${days}`
      : `${num(cut.volume, 2)}㎥ 압쇄 대체 · ${cost} · 순차 작업 ${num(cut.days, 1)}일`]);
  }
  if (q.steelWork) {
    const steel = steelDismantling(q);
    rows.push(["철골 절단·인양", steel.excluded ? "공통 철골비 별도 · 비용 차이 산정에서 제외" : `압쇄 ${num(steel.crush)}원 · 분별 ${num(steel.selective)}원`],
      ["구조용 철골 회수율", `${num(p.rec_structural_steel * 100, 1)}% · 양 공법 공통, RC 내부 철근은 공법별 회수율`],
      ["철골 작업 기간", steelTiming.duration_label]);
  }
  if (!q.steelWork && (q.cutCrush != null || q.cutSel != null)) rows.push(["철골 견적 반영", "철골 작업 조건이 적용되지 않아 입력 견적은 양쪽 0원 반영"]);
  if (q.overlappingTreads) rows.push(["계단 형상 중복 가능", `디딤판 ${q.overlappingTreads}개가 계단 본체 경계 안에 있습니다. 수량을 확인하세요.`]);
  if (q.windowMode) rows.push(
    ["창틀", WINDOW_ASSUMPTION + ` · 공통 공수 적용, 알루미늄 ${num(q.alPrice == null ? p.price_aluminum : q.alPrice * 1000)}원/t 전량 매각`],
    ["창틀 기본 재질", "단독·공동주택은 PVC, 그 외는 알루미늄. IFC 재질 정보 우선"],
    ["PVC 창틀", q.pvcPrice == null ? `혼합 반출 · 문헌 인수 참고가 ${num(p.price_pvc_reference)}원/kg` : `인수 견적 ${num(q.pvcPrice)}원/kg`],
    ["창호 유리", `함께 선철거 후 혼합 반출 · ${num(p.fee_mixed_unverified)}원/t, 유리 공수 ${num(q.glassPdPerM2 ?? p.window_frame_pd_per_m2, 5)}인·일/㎡${q.glassPdPerM2 == null ? " (창틀 품 준용 가정)" : ""}`],
    ["재료 없는 계단 디딤판", "콘크리트 추정 · 2.4t/㎥"],
  );
  return rows;
}

function breakEvenBoardShare(q, p) {
  if (q.labor !== "quantity") return null;
  const delta = board => compare({ ...q, finishBaseline: { ...PRESS_FINISH_BASELINE, board } }, p).delta;
  let low = 0, high = 1;
  const initial = delta(low), final = delta(high);
  if (Math.abs(initial - final) < 0.01 || initial * final > 0) return null;
  if (initial === 0) return low;
  if (final === 0) return high;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (Math.sign(delta(middle)) === Math.sign(initial)) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

function officeRecoveryEnabled() {
  return state.officeMaterials === true && !/^(단독|공동)주택$/.test(state.usage);
}

function serviceBasis(item) {
  if (item.source === "area") return "연면적 × " + num(item.areaRate, 2) + "kg/㎡ (추정)";
  if (item.source === "input") return "현장 설치량";
  if (item.source === "ifc") return "IFC " + num(item.model.knownCount) + "개 부재"
    + (item.model.unknownCount ? " · 수량 미확인 " + num(item.model.unknownCount) + "개" : "");
  return "설치량 미확인";
}

function serviceYield(method) {
  if (method.soldKg == null) return "미산정";
  return num(method.soldKg, 1) + "kg (" + (method.confirmed ? "계근 입력" : num(method.rate * 100, 1) + "% 가정") + ")";
}

function serviceSalvageCard(items) {
  const rows = serviceItems.map(([kind, label]) => {
    const item = items[kind];
    return '<tr><td>' + label + '</td><td>' + serviceBasis(item) + '</td>'
      + '<td class="r">' + (item.kg == null ? "미산정" : num(item.kg, 1) + "kg") + '</td>'
      + '<td class="r">' + num(item.price) + '원/kg</td>'
      + concreteCutModes.map(([mode]) => {
        const method = item.methods[mode];
        return '<td class="r">' + serviceYield(method)
          + (method.soldKg == null ? "" : '<br>' + num(method.revenue) + '원') + '</td>';
      }).join("") + '</tr>';
  }).join("");
  return '<section class="card"><h2>동관·폐전선 회수와 매각</h2>'
    + '<p>회수율은 접근 가능한 구간의 공통 회수와 접근이 어려운 구간의 공법별 회수로 나눈 비교 가정입니다. 인발·선별 추가 공사비와 면적 추정분의 미회수 처리경로는 현장 확인이 필요합니다.</p>'
    + '<div class="table-wrap"><table class="tbl"><thead><tr><th>품목</th><th>설치량 근거</th><th class="r">설치량</th><th class="r">참고 단가</th><th class="r">압쇄 회수·매각</th><th class="r">분리 시 회수·매각</th></tr></thead><tbody>'
    + rows + '</tbody></table></div>'
    + '<p class="caption muted"><a href="https://elischolar.library.yale.edu/fes-pubs/12/">노출 구리 회수 사례</a> · <a href="https://www.dflca.ch/inventories/Baumaterial/BfU_2011-GraueEnergie_Sanitaer_Elektro.pdf">전선 설치량 참고</a> · <a href="https://www.pankowfoundation.org/site/assets/files/2034/4lcaofmechanicalelectricalandplumbinginofficebuildingsfinalreport.pdf#page=28">동관 설치량 참고</a></p></section>';
}

function concreteCutBreakEven(q, cmp) {
  // 공통 절단비는 두 안의 차액에서 상쇄된다. 단일 공법 견적을 가정하는 기존 문구는 부피 입력에만 사용한다.
  if (concreteCutModes.some(([mode]) => concreteCut(q, mode).area > 0)) return "";
  const [mode] = cmp.unpricedCuts.length ? cmp.unpricedCuts : ["selective", "crush"].filter(key => concreteCut(q, key).active);
  if (!mode) return "";
  if (cmp.unpricedCuts.length === 2) {
    return cmp.delta === 0 ? "양쪽 절단·인양 도급비가 같으면 두 공법의 순비용이 같습니다."
      : ` ${cmp.delta > 0 ? "압쇄안" : "분별안"}의 절단·인양 도급비가 상대 공법보다 ${num(Math.abs(cmp.delta))}원 높으면 두 공법의 순비용이 같습니다.`.trim();
  }
  const label = mode === "selective" ? "분별안" : "압쇄안";
  const limit = concreteCut(q, mode).cost + (mode === "selective" ? -cmp.delta : cmp.delta);
  return limit < 0 ? ` ${label}은 절단·인양 도급비가 0원이어도 상대 공법보다 ${num(-limit)}원 비쌉니다.`.trim()
    : ` ${label}의 절단·인양 도급비가 ${num(limit)}원이면 두 공법의 순비용이 같습니다.`.trim();
}


function extraLaborBreakEven(q, p, cmp, work) {
  if (cmp.unpricedCuts.length) return null;
  const crew = cmp.selective.crews;
  const carpenterShare = work.persons > 0
    ? work.rows.filter(row => row.wage === "carpenter").reduce((sum, row) => sum + row.qty, 0) / work.persons
    : q.labor === "quantity" ? (q.carpenterShare ?? 0) / 100
      : p.sel_extra_carpenter / (p.sel_extra_carpenter + p.sel_extra_laborer || 1);
  const extendedDaysPerPd = q.workSchedule?.selective?.totalDays != null ? 0 : (1 - q.overlap) / p.crew_size;
  const excavatorCrew = q.equipmentCrewPeriod === "all"
    && cmp.selective.equipmentCrewDays > 0 ? crew.structure : 0;
  const equipmentPerPd = q.selectiveEquipmentQuote == null && q.selectiveEquipmentHours == null
    ? selectiveEquipmentHoursPerDay(p) * (p.selective_equipment_per_h ?? 0) / p.crew_size : 0;
  const costPerPd = equipmentPerPd + p.wage_laborer * (1 - carpenterShare) + p.wage_carpenter * carpenterShare
    + extendedDaysPerPd * (p.indirect_per_day + p.wage_laborer * (crew.standing + excavatorCrew));
  const deltaWithoutExtra = cmp.delta - work.persons * costPerPd;
  return { limit: costPerPd > 0 ? -deltaWithoutExtra / costPerPd : null, deltaWithoutExtra };
}

function wasteHauls(q, p, cmp) {
  const { t } = streamTons(q, p);
  const capacity = 24;
  const groups = [
    ["콘크리트", result => result.concreteIntake],
    ["폐벽돌·조적", () => t.masonry],
    ["혼합잔재·혼합 반출 유리·전선", result => result.mixed.tons + result.cableResidue + (q.windowMode ? q.windowGlassTons ?? 0 : 0)],
    ["미회수 기타 금속", result => result.unsoldMetal],
    ["샌드위치패널", () => t.panel],
    ...["board", "tile", "glass", "wood"].map(key => [STREAM_LABEL[key] + " 분리 반출", result => result.split[key] ?? 0]),
    ["폐합성수지 분리 반출", result => Math.max(0, result.split.resin - (q.windowMode && q.pvcPrice > 0 ? q.pvcFrameTons ?? 0 : 0))],
  ];
  const rows = groups.map(([label, weight]) => ({
    label,
    crush: weight(cmp.crush),
    selective: weight(cmp.selective),
  })).filter(row => row.crush > 0 || row.selective > 0);
  const trips = weight => Math.ceil(weight / capacity);
  return { capacity, rows, trips, totals: ["crush", "selective"].map(key => rows.reduce((sum, row) => sum + trips(row[key]), 0)) };
}

function comparisonThresholds(q, p, cmp, work) {
  const labor = extraLaborBreakEven(q, p, cmp, work);
  const { capacity, rows, trips, totals } = wasteHauls(q, p, cmp);
  const displayCell = weight => weight ? num(weight, 2) + "t · " + num(trips(weight)) + "회" : "–";
  let laborNote = "절단·인양 견적이 입력되면 추가 공수의 손익분기를 계산합니다.";
  if (labor) {
    if (labor.deltaWithoutExtra > 0.005) {
      laborNote = "추가 공수가 0인·일이어도 압쇄가 " + num(labor.deltaWithoutExtra) + "원 저렴합니다.";
    } else if (labor.limit == null) {
      laborNote = "현재 적용한 비용에서는 추가 공수에 따른 비용 차이가 없습니다.";
    } else {
      laborNote = "분별 추가 공수 " + num(work.persons, 2) + "인·일 · 손익분기 " + num(Math.max(0, labor.limit), 2) + "인·일";
    }
  }
  return `<details class="card"><summary>분별 추가 공수 손익분기와 예상 반출 횟수</summary>
    <h3>분별 추가 공수</h3><p>${laborNote}</p>
    <p class="caption muted">현재 비교에 포함된 비용을 기준으로, 추가 인건비, 보조 장비비와 공기 연장 비용을 함께 계산합니다.</p>
    <h3>예상 반출 횟수</h3>
    <p class="caption muted">반출 그룹별 1회 ${capacity}t 만재를 가정한 중량 기준 참고치입니다. 콘크리트는 한 그룹으로 합산하고 고철·비철 매각품의 수거 차량은 별도입니다. 부피 제한·운반 거리에 따라 실제 횟수와 비용은 달라집니다.${q.panelWeightMissing ? " 중량 미확인 패널은 집계하지 않았습니다." : ""}</p>
    <div class="table-wrap"><table class="tbl">
      <thead><tr><th>반출 그룹</th><th class="r">압쇄</th><th class="r">분별</th></tr></thead>
      <tbody>${rows.map(row => `<tr><td>${esc(row.label)}</td><td class="r">${displayCell(row.crush)}</td><td class="r">${displayCell(row.selective)}</td></tr>`).join("")}</tbody>
      <tfoot><tr><td>예상 합계</td><td class="r">${num(totals[0])}회</td><td class="r">${num(totals[1])}회</td></tr></tfoot>
    </table></div>
    <p class="caption muted">운반비는 현장 조건의 양쪽 운반 견적으로 반영합니다.</p>
  </details>`;
}

function extraEquipmentAllowance(q, cmp) {
  if (q.selectiveEquipmentQuote != null || cmp.unpricedCuts.length) return "";
  const estimate = cmp.selective.rows.find(row => row.item.startsWith("분별 선철거·선별 소형 장비"))?.amount ?? 0;
  const remaining = estimate - cmp.delta;
  const result = remaining > 0.005
    ? "분별의 추가 장비비가 " + num(remaining) + "원이면 두 안의 순비용이 같습니다."
    : "분별 보조 장비비를 0원으로 두어도 추가 비용 여유가 없습니다.";
  return '<p class="caption muted">현재 반영된 비용 기준 · ' + result + '</p>';
}

function selectiveEquipmentBasis(q, p, selectiveDays) {
  if (q.selectiveEquipmentQuote != null) return `현장 견적 ${num(q.selectiveEquipmentQuote)}원`;
  const unitRate = num(p.selective_equipment_per_h ?? 0) + "원/h";
  if (q.selectiveEquipmentHours != null) return `확인 가동시간 ${num(q.selectiveEquipmentHours, 2)}시간 × ${unitRate}`;
  if (!selectiveDays) return "추가 작업량 0으로 추정 장비비 0원";
  return `추가 작업 ${num(selectiveDays, 2)}일 × 하루 ${num(selectiveEquipmentHoursPerDay(p), 1)}시간 × ${unitRate} (추정)`;
}

const pct = (rate, digits = 1) => num(rate * 100, digits) + "%";

const won = (v) => formatCostDifference(v, true);
const pp = (v) => `${v >= 0 ? "+" : "−"}${num(Math.abs(v) * 100, 1)}%p`;

const previewContext = new Set(["wall", "slab", "roof", "beam", "column", "footing", "stair", "door", "window", "covering", "plate"]);
const previewGroup = {
  wall: el => el.category === "wall" && el.parts.some(part => part.stream === "concrete"),
  slab: el => ["slab", "roof"].includes(el.category) && el.parts.some(part => part.stream === "concrete"),
  frame: el => ["beam", "column"].includes(el.category) && el.parts.some(part => part.stream === "concrete"),
  finish: el => el.category === "covering" || el.parts.some(part => ["wood", "board", "tile"].includes(part.stream)),
  services: el => el.category === "pipe" || Boolean(el.serviceKind),
  metal: el => el.parts.some(part => ["metal", "aluminum", "copper"].includes(part.stream)),
};

function methodsModel(d, groupKey, floor, label) {
  if (!state.model) {
    return '<p class="ifc-preview-empty">IFC를 불러오면 건물의 2D 형상이 표시됩니다.</p>';
  }
  const visibleIds = new Set();
  const highlightedIds = new Set();
  const floorEdgeIds = new Set();
  const openingIds = new Set();
  for (const el of d.classified) {
    const selected = (!floor || String(el.storeyIndex) === floor.key) && previewGroup[groupKey](el);
    if (selected) highlightedIds.add(el.expressID);
    if (selected || previewContext.has(el.category)) visibleIds.add(el.expressID);
    if (el.category === "slab" || el.category === "roof") floorEdgeIds.add(el.expressID);
    if (el.category === "window" || el.category === "door") openingIds.add(el.expressID);
  }
  if (!visibleIds.size) for (const el of d.classified) visibleIds.add(el.expressID);
  const preview = createIfcPreview(state.model, { visibleIds, highlightedIds, floorEdgeIds, openingIds });
  if (!preview) return '<p class="ifc-preview-empty">선택한 해체 범위에 표시할 IFC 형상이 없습니다.</p>';
  return `<img class="ifc-preview" src="${esc(preview)}" alt="${esc(label)} 선택 상태의 IFC 2D 미리보기" draggable="false">
    <span class="call">${highlightedIds.size ? "<i></i>" : ""}${esc(label)}</span>`;
}

function methodsTab(d) {
  if (!d) return empty();
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  const { plans, q, manualPlan, manualResult } = d;
  const groups = [...STRUCT_GROUPS, ...PLAN_GROUPS];
  const group = groups.find(g => g.key === state.manualGroup) ?? STRUCT_GROUPS[1];
  const structure = STRUCT_GROUPS.includes(group);
  const levels = d.structureLevels ?? [];
  const groupSegments = structure ? (d.structureSegments ?? []).filter(segment => segment.group === group.key) : [];
  const groupFloors = new Set(groupSegments.map(segment => segment.floor));
  const floor = levels.find(level => level.key === state.manualFloor && groupFloors.has(level.key));
  const scopeLabel = floor ? `${floor.label} · ${group.label}` : group.label;
  const floorSegment = floor && groupSegments.find(segment => segment.floor === floor.key);
  const floorChoices = structure && levels.some(level => groupFloors.has(level.key)) ? `<label class="method-floor">적용 층
    <select class="select" name="manual-floor"><option value="">전체 층</option>
      ${levels.map(level => `<option value="${esc(level.key)}" ${floor?.key === level.key ? "selected" : ""} ${groupFloors.has(level.key) ? "" : "disabled"}>${esc(level.label)}${groupFloors.has(level.key) ? "" : " · 해당 부재 없음"}</option>`).join("")}
    </select></label>` : "";
  const options = structure
    ? STRUCT_METHODS.filter(method => !floor || ["crush", "mech", "cut"].includes(method.key))
    : [{ key: "off", label: group.off }, { key: "on", label: group.on }];
  const baseKey = structure ? "crush" : "off";
  const methodAt = segment => manualPlan.structureBySegment?.[segment.key] ?? manualPlan.structure[group.key];
  const groupMethods = new Set(groupSegments.map(methodAt));
  let selectedKey = manualPlan[group.key] ? "on" : "off";
  if (structure) {
    if (floorSegment) selectedKey = methodAt(floorSegment);
    else if (groupMethods.size > 1) selectedKey = null;
    else selectedKey = groupMethods.values().next().value ?? manualPlan.structure[group.key];
  }
  const variants = manualMethodVariants(d, group.key, floor?.key ?? "");
  const baseline = variants.get(baseKey);
  const rows = options.map(({ key, label }) => {
    const result = variants.get(key);
    const reason = structure && key === "topple" && group.key === "slab" ? "수직부재(벽·기둥)에만 적용"
      : structure && key === "blast" && q.blastAllowed === false && q.site !== "tight" && q.site !== "restricted" && Number(q.floors) >= (state.p.sm_blast_min_floors ?? 8) ? "주변 여건상 제외 (발파 미허용)"
      : structure && !structMethodAllowed(q, key, state.p) ? (q.site !== "tight" && q.site !== "restricted" ? "층수 조건상 제외" : "대지 조건상 제외") : "해당 물량 없음";
    const checked = key === selectedKey;
    const status = checked ? "selected" : result ? "" : "unavailable";
    const input = `<input type="radio" name="manual-method" value="${key}" ${checked ? "checked" : ""} ${result ? "" : "disabled"}>`;
    return `<tr class="${status}"><td><label>${input}<span>${esc(label)}</span></label></td>${
      result && baseline
        ? key === baseKey
          ? "<td>기준</td><td>기준</td>"
          : `<td>${won(result.total - baseline.total)}</td><td>${pp(result.recovery.rate - baseline.recovery.rate)}</td>`
        : `<td colspan="2">${reason}</td>`
    }</tr>`;
  }).join("");
  const groupButton = (item, index) => {
    const pressed = item.key === group.key;
    const current = STRUCT_GROUPS.includes(item) ? manualStructureLabel(d, item.key)
      : manualPlan[item.key] ? "분리·회수" : "기본 처리";
    return `<button type="button" class="part${pressed ? " on" : ""}" aria-pressed="${pressed}" data-act="manual-group" data-key="${item.key}"><i aria-hidden="true">${String(index + 1).padStart(2, "0")}</i><b>${esc(item.label)}</b><span>${esc(current)}</span></button>`;
  };
  const deltaCarbon = baseline ? baseline.carbon.net - manualResult.carbon.net : 0;
  const affected = floor ? "이 층의 부재 그룹" : structure ? "이 부재 그룹의 전체 층" : "이 부재 그룹";
  const kpis = [
    ["예상 순비용", mil(manualResult.total, 2), "백만원"],
    ["고품질 회수율", num(manualResult.recovery.rate * 100, 1), "%"],
    ["예상 공기", num(manualResult.days, 1), "일"],
    ["일괄 압쇄 대비 탄소 감축", tco2(plans.crush.carbon.net - manualResult.carbon.net), "tCO₂"],
  ];
  return `<section class="methods-workspace">
    <div class="work">
      <aside class="list" aria-label="부재 목록"><div class="minhead">부재 목록<small>${groups.length}개 그룹</small></div>
        ${floorChoices}
        ${structure && !floorChoices ? `<p class="floor-note">${state.source === "area" ? "IFC를 불러오면 인식된 층별로 공법을 고를 수 있습니다." : "층별 물량이 확인되지 않아 부재 그룹 전체에 공법을 적용합니다."}</p>` : ""}
        <h2 class="group">구조 부재</h2>${STRUCT_GROUPS.map(groupButton).join("")}
        <h2 class="group">비구조 부재</h2>${PLAN_GROUPS.map((item, index) => groupButton(item, index + STRUCT_GROUPS.length)).join("")}
      </aside>
      <figure class="model">${methodsModel(d, group.key, floor, scopeLabel)}</figure>
      <section class="edit">
        <div class="choosehead"><h2>${esc(group.label)}${floor ? `<small>${esc(floor.label)}</small>` : ""}</h2><span class="count">${floorSegment ? `${num(floorSegment.count)}개 부재` : structure ? "구조 부재" : "비구조 부재"}</span></div>
        ${structure && !selectedKey ? '<p class="note method-scope-note">층마다 공법이 다릅니다. 여기서 공법을 고르면 이 부재 그룹의 모든 층에 적용됩니다.</p>' : ""}
        ${floor && !options.some(option => option.key === selectedKey) ? `<p class="note method-scope-note">현재 공법 · ${esc(structMethodLabel(selectedKey))} (전체 층 설정)</p>` : ""}
        <table aria-label="${esc(scopeLabel)} 공법 비교"><thead><tr><th scope="col">적용할 공법</th><th scope="col">순비용 차이</th><th scope="col">회수율 차이</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="note">다른 선택을 유지하고 ${affected}만 ${structure ? "압쇄" : "기본 처리 방식"}로 바꾼 경우와 비교합니다.</p>
        ${floor ? '<p class="note">IFC에서 읽은 층별 콘크리트 물량 비율로 그룹 물량을 나눠 계산합니다.</p>' : ""}
        <div class="effect">선택 공법의 예상 탄소 감축 <b>${tco2(deltaCarbon)} tCO₂</b></div>
        ${structure ? '<p class="note">구조 부재 공법 단가는 가정값입니다. <button type="button" class="btn-link" data-tab="rates">단가 확인</button></p>' : '<p class="note">창호 선철거는 모든 조합에 공통으로 반영됩니다.</p>'}
      </section>
    </div>
    <div class="rollup"><div class="mine"><i></i>내 선택</div>
      ${kpis.map(([label, value, unit]) => `<div class="stat"><small>${label}</small><b>${value}<em>${unit}</em></b></div>`).join("")}
      <button type="button" class="forward" data-tab="compare" data-result-focus="manual">내 조합 비용 보기<i aria-hidden="true">↗</i></button>
    </div>
  </section>`;
}

function comparisonScenarios(d) {
  const { manualResult, recommendations } = d;
  return [
    { key: "manual", label: "내가 고른 공법", result: manualResult },
    ...Object.entries(OBJECTIVES).map(([key, label]) => ({ key, label, result: recommendations[key].result })),
  ];
}

function resultCards(d, selection) {
  return `<div class="result-cards" role="group" aria-label="조합별 예상 비용과 회수율">
    ${comparisonScenarios(d).map(({ key, label, result }) => `<button type="button" class="result-card" data-act="result-focus" data-v="${key}" aria-pressed="${key === selection}" aria-controls="selected-result">
      <span class="result-card-title"><span>${esc(label)}</span><span aria-hidden="true">↗</span></span>
      <span class="result-card-caption">예상 순비용</span>
      <span class="result-card-cost">${mil(result.total, 2)} <small>백만원</small></span>
      <span class="result-card-metrics"><span>회수율 <strong>${pct(result.recovery.rate)}</strong></span><span>공기 <strong>${num(result.days, 1)}일</strong></span></span>
    </button>`).join("")}
  </div>`;
}

// 추천 근거 점검: 1위가 가정값에 기대는지, 가정값이나 선별 범위를 바꾸면 1위가 바뀌는지.
// 비용 근거가 확인된 구조체 공법: 압쇄(건축 표준시장단가)·기계·특수(토목 표준시장단가 참고). 절단은 절단면적·인양 물량이 가정이라 제외.
const VERIFIED_STRUCT = new Set(["crush", "mech"]);
const METHOD_EXTRA_PARAMS = { cut: ["cut_m2_per_t", "cut_lift_t_per_day"] };
const structMethodsOf = plan => [...new Set(STRUCT_GROUPS.map(g => plan.structure?.[g.key] ?? "crush"))];
const assumedParamsOf = method => Object.entries(rates.params)
  .filter(([key, v]) => v.assumed && (key.startsWith(`sm_${method}_`) || (METHOD_EXTRA_PARAMS[method] ?? []).includes(key)) && v.min != null && v.max != null)
  .map(([key, v]) => ({ key, ...v }));
let auditCache;
function recommendationAudit(d) {
  const { plans, q } = d;
  const key = recommendationCache?.key;
  if (auditCache?.key === key && key) return auditCache.value;
  const best = plans.best;
  const verified = plans.options.filter(o => structMethodsOf(o.plan).every(m => VERIFIED_STRUCT.has(m)))
    .reduce((a, b) => (a && a.score <= b.score ? a : b), null);
  const methods = structMethodsOf(best.plan).filter(m => !VERIFIED_STRUCT.has(m));
  const assumed = methods.flatMap(m => assumedParamsOf(m).map(param => ({ ...param, method: m })));
  const flips = [];
  for (const param of assumed) {
    for (const value of [param.min, param.max]) {
      const alt = planOptions(q, { ...state.p, [param.key]: value }, state.objective).best;
      if (alt.label !== best.label) flips.push({ label: param.label, value, unit: param.unit, best: alt.label });
    }
  }
  const otherScope = q.sortScope === "raw" ? "matched" : "raw";
  const scopeBest = planOptions({ ...q, sortScope: otherScope }, state.p, state.objective).best;
  const blastPossible = q.blastAllowed === false && q.site !== "tight" && q.site !== "restricted" && Number(q.floors) >= (state.p.sm_blast_min_floors ?? 8);
  const blastBest = blastPossible ? planOptions({ ...q, blastAllowed: true }, state.p, state.objective).best : null;
  const value = { best, verified, methods, assumed, flips, otherScope, scopeBest, blastBest };
  auditCache = { key, value };
  return value;
}
function auditPanel(d) {
  const a = recommendationAudit(d);
  const scopeSeg = Object.entries(SORT_SCOPES).map(([k, label]) => `<button type="button" class="btn btn-sm ${state.sortScope === k ? "btn-secondary" : "btn-outline"}" data-act="sort-scope" data-v="${k}" aria-pressed="${state.sortScope === k}">${esc(label)}</button>`).join("");
  const same = a.verified && a.verified.label === a.best.label;
  const flipList = a.flips.length ? `<ul class="audit-flips">${a.flips.map(f => `<li><b>${esc(f.label)}</b>를 ${num(f.value, Math.abs(f.value) < 10 ? 2 : 0)} ${esc(f.unit ?? "")}로 바꾸면 → ${esc(f.best)}</li>`).join("")}</ul>` : "";
  return `<section class="card workspace-panel audit-panel">
    <div class="audit-head"><h2>추천 근거 점검</h2><div class="seg" role="group" aria-label="압쇄·브레이커 선별 범위">${scopeSeg}</div></div>
    <div class="audit-grid">
      <div><span class="audit-k">현재 입력값 기준 1위</span><b>${esc(a.best.label)}</b>
        ${a.assumed.length ? `<span class="audit-warn">가정값 포함: ${esc(a.methods.map(m => structMethodLabel(m)).join(", "))} 공법 단가 (${num(a.assumed.length)}개 항목)</span>` : `<span class="audit-ok">구조체 공법 비용은 공개 단가 기준</span>`}</div>
      <div><span class="audit-k">비용 근거가 확인된 조합 중 1위</span><b>${a.verified ? esc(a.verified.label) : "–"}</b>
        <span class="muted">${same ? "현재 1위와 같습니다." : a.verified ? `현재 1위보다 ${won(a.verified.delta - a.best.delta)} (압쇄 대비 ${won(a.verified.delta)})` : ""}</span></div>
    </div>
    ${a.flips.length ? `<p class="audit-warn"><b>이 값에 따라 1위가 달라짐</b> — 가정값을 범위 끝으로 옮겼을 때:</p>${flipList}` : a.assumed.length ? `<p class="muted">가정값 ${num(a.assumed.length)}개를 범위 끝으로 옮겨도 1위는 바뀌지 않습니다.</p>` : ""}
    ${a.blastBest ? `<p class="${a.blastBest.label !== a.best.label ? "audit-warn" : "muted"}">발파가 가능한 현장(주변 이격·진동 허용 확인)이라면 1위: <b>${esc(a.blastBest.label)}</b>${a.blastBest.label === a.best.label ? " (같음)" : ` · 현재 1위보다 ${won(a.blastBest.delta - a.best.delta)}`} <span class="muted">— 건물·부재 화면의 '발파 해체 검토'를 켜면 반영됩니다.</span></p>` : ""}
    <p class="${a.scopeBest.label !== a.best.label ? "audit-warn" : "muted"}">선별 범위를 '${esc(SORT_SCOPES[a.otherScope])}'${(SORT_SCOPES[a.otherScope].charCodeAt(SORT_SCOPES[a.otherScope].length - 1) - 0xAC00) % 28 ? "으로" : "로"} 두면 1위: <b>${esc(a.scopeBest.label)}</b>${a.scopeBest.label === a.best.label ? " (같음)" : ""}</p>
    <p class="caption muted">선별 범위 맞춤 = 브레이커 표준시장단가(철근 분리·선별 포함)에서 그 안의 분리·선별분(2024·2026 단가 차이로 추정 ${num(state.p.breaker_sort_part_per_m3 ?? 0)}원/㎥)을 빼고 압쇄(선별 미포함)와 비교. 단가 그대로 = 두 표준시장단가를 그대로 비교. 브레이커는 토목 참고단가이고, 벽체·슬래브는 두께 30cm 미만, 기둥·보는 30cm 이상 단가를 씁니다. 절단은 와이어쏘 2023년 설계단가 사례에 톤당 절단면적(가정)과 크레인 공개요금을 곱해 계산합니다. 적용 조건: 전도는 벽·기둥 같은 수직부재에만, 발파는 8층 이상이면서 주변 이격·진동 여건이 확인된 현장(사용자 선택)에서 구조체 전체에 함께 적용합니다. 협소·진입 제한 대지에서는 전도·발파를 쓰지 않습니다.</p>
  </section>`;
}

// 선택한 조합 결과와 현재 추천 기준의 검토 자료를 함께 보여준다.
function optimizeTab(d) {
  if (!d) return empty();
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  const { plans, q } = d, p = state.p;
  const { best, crush, all, available } = plans;
  const manual = d.manualResult;
  const selection = state.resultFocus ?? plans.objective;
  const isManual = selection === "manual";
  if (!isManual) sim ||= simulate(q, p, variables(rates), { n: 5000, seed: state.seed });
  const detailPlan = isManual ? d.manualPlan : best.plan;
  const detailResult = isManual ? manual : best.result;
  const objective = OBJECTIVES[plans.objective];
  const paretoCount = all.filter(o => o.pareto).length;
  const changed = PLAN_GROUPS.filter(g => detailPlan[g.key]).map(g => g.label);
  const byMethod = {};
  for (const g of STRUCT_GROUPS) {
    const method = isManual ? manualStructureLabel(d, g.key) : structMethodLabel(detailPlan.structure[g.key]);
    (byMethod[method] ||= []).push(g.label);
  }
  const structure = Object.entries(byMethod);
  const structureSummary = structure.length === 1
    ? `구조 부재 공법은 모두 ${structure[0][0]}입니다.`
    : `구조 부재 공법은 ${structure.map(([method, groups]) => `${method}(${groups.join("·")})`).join(", ")}입니다.`;
  const sentence = changed.length ? `선행 분리·회수 대상은 ${changed.join(", ")}입니다. ${structureSummary}` : structureSummary;
  const planRow = (name, chosen, recommended) => `<tr><th scope="row">${esc(name)}</th><td>${esc(chosen)}</td><td><span class="chip${chosen !== recommended ? " chip-on is-different" : ""}">${esc(recommended)}</span></td></tr>`;
  const structureRows = STRUCT_GROUPS.map(g => planRow(g.label,
    manualStructureLabel(d, g.key), structMethodLabel(best.plan.structure[g.key]))).join("");
  const floorRows = manualFloorOverrides(d);
  const groupRows = PLAN_GROUPS.map(g => {
    if (!available[g.key]) return planRow(g.label, "해당 물량 없음", "해당 물량 없음");
    return planRow(g.label, d.manualPlan?.[g.key] ? g.on : g.off, best.plan[g.key] ? g.on : g.off);
  }).join("");
  const ranked = [...plans.options].sort((a, b) => a.score - b.score);
  const full = plans.options.find(o => PLAN_GROUPS.every(g => !available[g.key] || o.plan[g.key]) && STRUCT_GROUPS.every(g => o.plan.structure?.[g.key] === "crush"));
  const top = ranked.slice(0, 5);
  const rankRows = top.map((o, i) => `<tr${o === best ? ' class="rank-best"' : ""}><td>${i + 1}</td><td>${esc(o.label)}</td><td class="r mono">${won(o.delta)}</td><td class="r mono">${pct(o.rate)}</td><td class="r mono">${tco2(crush.carbon.net - o.co2)}t</td><td class="r mono">${num(o.days, 1)}일</td></tr>`).join("")
    + (full && !top.includes(full) ? `<tr class="muted"><td>—</td><td>전면 분별해체 (비구조 부재 모두 분리 + 구조체 압쇄)</td><td class="r mono">${won(full.delta)}</td><td class="r mono">${pct(full.rate)}</td><td class="r mono">${tco2(crush.carbon.net - full.co2)}t</td><td class="r mono">${num(full.days, 1)}일</td></tr>` : "")
    + `<tr class="muted"><td>—</td><td>일괄 압쇄 (기준)</td><td class="r mono">0</td><td class="r mono">${pct(crush.recovery.rate)}</td><td class="r mono">0t</td><td class="r mono">${num(crush.days, 1)}일</td></tr>`;
  const metric = (label, value, unit, baseline, chosen) => `<div><span>${label}</span><b>${value}<small>${unit}</small></b><span>일괄 압쇄 ${baseline}</span>${isManual ? "" : `<span>내 선택 ${chosen}</span>`}</div>`;
  const delta = detailResult.total - crush.total;
  const manualPoint = { delta: manual.total - crush.total, rate: manual.recovery.rate, days: manual.days };
  return `<div class="workspace-heading compare-toolbar"><div><h1>결과 비교</h1><p class="lead">내가 고른 공법의 비용과 세 가지 추천안의 비용·회수율을 비교합니다.</p></div></div>
    ${resultCards(d, selection)}
    <section class="hero" id="selected-result" aria-label="${isManual ? "내가 고른 공법의 결과" : esc(objective) + " 추천 결과"}">
      <div class="hero-main">
        <div class="hero-k">${isManual ? "내가 고른 공법 · 예상 순비용" : `${num(plans.options.length)}개 대안 중 1위 (${esc(objective)}) · 일괄 압쇄 대비`}</div>
        <div class="hero-v">${isManual ? `${mil(detailResult.total, 2)} <small>백만원</small>` : won(delta)}</div>
        <p>${esc(sentence)}</p>
      </div>
      <div class="hero-stats">
        ${isManual ? `<div><span>일괄 압쇄 대비 순비용 차이</span><b>${won(delta)}</b><span>일괄 압쇄 ${mil(crush.total, 2)}백만원</span></div>` : metric("예상 순비용", mil(detailResult.total, 2), "백만원", `${mil(crush.total, 2)}백만원`, `${mil(manual.total, 2)}백만원`)}
        ${metric("고품질 회수율", num(detailResult.recovery.rate * 100, 1), "%", pct(crush.recovery.rate), pct(manual.recovery.rate))}
        ${metric("예상 공기", num(detailResult.days, 1), "일", `${num(crush.days, 1)}일`, `${num(manual.days, 1)}일`)}
      </div>
      <div class="hero-foot">${isManual ? "" : `<span>내 선택 대비 순비용 <b>${won(detailResult.total - manual.total)}</b></span> · `}일괄 압쇄 대비 탄소 감축 <b>${tco2(crush.carbon.net - detailResult.carbon.net)} tCO₂</b> · <button class="btn-link" data-tab="impact" data-impact-focus="${selection}">환경 효과 보기 ↗</button>${isManual ? "" : `<br>단가 변동 ${num(sim.n)}회 중 <b>${num(sim.pSelective * 100, 0)}%</b>에서 일괄 압쇄보다 저렴했습니다. <button class="btn-link" data-tab="evidence">분석 근거 보기 ↗</button>`}</div>
    </section>
    ${auditPanel(d)}
    <div class="compare-grid grid-2">
      <section class="card workspace-panel compare-plan"><h2>부재별 해체 계획</h2>
        <div class="table-wrap"><table class="tbl"><thead><tr><th scope="col">부재 그룹</th><th scope="col">내 선택</th><th scope="col">추천 공법</th></tr></thead><tbody>
          ${structureRows}${planRow("창호", "선철거 · 창틀 매각", "선철거 · 창틀 매각")}${groupRows}
        </tbody></table></div>
        ${floorRows.length ? `<details><summary>층별로 지정한 공법 (${num(floorRows.length)}건)</summary>
          <ul>${floorRows.map(([label, method]) => `<li>${esc(label)} · ${esc(method)}</li>`).join("")}</ul></details>` : ""}
        <p class="caption muted">${esc(objective)} 추천안과 비교합니다. 파란 표시는 두 조합에서 공법이 다른 부재입니다.</p>
      </section>
      <section class="card workspace-panel compare-analysis"><h2>최적화 과정</h2>
        <div class="steps4">
          <div><b>${num(all.length)}</b><span>비교한 조합</span></div>
          <div><b>${num(plans.methods.length)}</b><span>가능한 구조 공법</span></div>
          <div><b>${num(paretoCount)}</b><span>파레토 조합</span></div>
          <div class="on"><b>1</b><span>추천 조합</span></div>
        </div>
        ${planScatter(all, best, manualPoint)}
        <p class="caption muted">왼쪽으로 갈수록 순비용이 낮고, 위로 갈수록 회수율이 높습니다.</p>
      </section>
    </div>
    <section class="card workspace-panel compare-rank"><h2>상위 조합</h2>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>순위</th><th>압쇄에서 바꾼 부재</th><th class="r">압쇄 대비</th><th class="r">고품질 회수율</th><th class="r">탄소 감축</th><th class="r">공기</th></tr></thead><tbody>${rankRows}</tbody></table></div>
      <p class="caption muted">순위 기준은 ${esc(objective)}입니다. 균형 = 순비용 − 회수율 1%p당 ${num(p.recovery_value_per_pp / 10000)}만원. 고품질 회수율 = (매각 금속 + 분리 반출 자재 + 순수 폐콘크리트) ÷ 발생량. 전도·발파 공법 단가, 절단면적·인양 물량, 설비 회수 ${num(p.sel_service_pd_per_t, 2)}인·일/t, 금속 선별 ${num(p.sel_metal_pd_per_t, 3)}인·일/t은 비교용 가정입니다.</p>
    </section>`;
}

const tco2 = (v, d = 1) => `${v < 0 ? "−" : ""}${num(Math.abs(v), d)}`;
function scenarioPicker(id, label) {
  return `<div class="seg scenario-picker" role="group" aria-label="${label}">
    <input type="radio" id="${id}-manual" name="${id}" value="manual"><label for="${id}-manual">내 선택</label>
    <input type="radio" id="${id}-recommended" name="${id}" value="recommended" checked><label for="${id}-recommended">추천 조합</label>
  </div>`;
}

function scenarioVisibility(scope, id) {
  return `<style>
    .${scope}:not(:has(#${id}-manual:checked)) [data-scenario="manual"],
    .${scope}:has(#${id}-manual:checked) [data-scenario="recommended"] { display: none; }
  </style>`;
}

const IMPACT_TRUCK_LOAD_TONS = 10;
const IMPACT_PHOTOS = [
  ["area", "reclaim-model", "해체 대상 건물 모델"],
  ["cost", "reclaim-detail", "층별로 표시한 건물 구조 모델"],
  ["concrete", "reclaim-impact-concrete", "콘크리트 건물 골조와 회수한 건설 자재"],
  ["truck", "reclaim-impact-truck", "회수 자재를 실은 건설 현장의 덤프트럭"],
];

// 환경 효과를 건물 규모·비용 기준으로 환산: 연면적당 감축량, 감축 1t당 비용, 폐콘크리트 회수, 혼합 폐기물 감소.
function impactEquivalences(crush, scenarios, concreteTons, area, annualTreeUptake) {
  const kets = CARBON_REFS[0].value;
  const rows = scenarios.map(({ key, result }) => {
    const saved = crush.carbon.net - result.carbon.net;
    const cost = result.total - crush.total;
    const recovered = result.recovery.concrete - crush.recovery.concrete;
    const avoided = crush.carbon.residueTons - result.carbon.residueTons;
    const recoveredShare = concreteTons > 0 ? Math.abs(recovered) / concreteTons * 100 : null;
    const perArea = area > 0 ? Math.abs(saved) * 1000 / area : null;
    const treeNote = annualTreeUptake > 0 && Math.abs(saved) > 0 ? ` · 소나무 ${num(Math.abs(saved) / annualTreeUptake)}그루의 1년 흡수량` : "";
    const abates = saved >= 1;
    const perTon = abates ? cost / saved : null;
    const costCaption = saved <= 1e-6 ? "일괄 압쇄보다 탄소가 줄지 않는 조합입니다."
      : !abates ? "감축량이 1t 미만이라 1t당 비용은 계산하지 않습니다."
      : perTon < 0 ? "비용과 탄소를 함께 줄이는 조합입니다 (음수 = 절감)."
      : `K-ETS 배출권 2026년 4월 참고값(약 ${num(kets / 10000, 1)}만 원/t)의 ${num(perTon / kets, 1)}배입니다.`;
    return { key, metrics: [
      {
        label: saved < 0 ? "연면적당 탄소 증가" : "연면적당 탄소 감축",
        total: `${num(Math.abs(saved), 1)} tCO₂`,
        value: perArea == null ? num(Math.abs(saved), 1) : num(perArea, 1),
        unit: perArea == null ? "tCO₂" : "kgCO₂/㎡",
        caption: perArea == null ? "일괄 압쇄 대비 예상 순배출 변화" : `연면적 ${num(area)}㎡ 기준${treeNote}`,
      },
      {
        label: "탄소 감축 1t당 비용",
        total: `순비용 ${won(cost)}`,
        value: perTon == null ? "—" : `${perTon < 0 ? "−" : ""}${num(Math.abs(perTon) / 10000, 1)}`,
        unit: perTon == null ? "" : "만 원/tCO₂",
        caption: costCaption,
      },
      {
        label: recovered < 0 ? "덜 회수하는 폐콘크리트" : "더 회수하는 폐콘크리트",
        total: `${num(Math.abs(recovered), 1)} t`,
        value: recoveredShare == null ? num(Math.abs(recovered), 1) : num(recoveredShare, Number.isInteger(+recoveredShare.toFixed(1)) ? 0 : 1),
        unit: recoveredShare == null ? "t" : "%",
        caption: recoveredShare == null ? "일괄 압쇄 대비 폐콘크리트 회수량 차이" : "이 건물의 전체 콘크리트 물량 대비",
      },
      {
        label: avoided < 0 ? "늘어나는 혼합 폐기물" : "줄어드는 혼합 폐기물",
        total: `${num(Math.abs(avoided), 1)} t`,
        value: num(Math.abs(avoided) / IMPACT_TRUCK_LOAD_TONS, 1),
        unit: "대분",
        caption: `트럭 1대당 ${IMPACT_TRUCK_LOAD_TONS} t 적재 기준`,
      },
    ] };
  });
  const renderMetrics = (i) => rows.map(({ key, metrics }) => {
    const { label, total, value, unit, caption } = metrics[i];
    return `<div class="impact-photo-metrics" data-scenario="${key}">
      <p class="impact-photo-kicker">${label}<b>${total}</b></p>
      <div class="impact-photo-value">${value}${unit ? `<small>${unit}</small>` : ""}</div>
      <p class="impact-photo-caption">${caption}</p>
    </div>`;
  }).join("");
  return `<section class="impact-equivalences" aria-labelledby="impact-equivalences-title">
    <header class="impact-equivalences-heading"><h2 id="impact-equivalences-title">일괄 압쇄 대비 효과</h2><p>건물 규모와 비용 기준으로 환산한 예상값</p></header>
    <div class="impact-photo-grid">${IMPACT_PHOTOS.map(([key, file, alt], i) => `<article class="impact-photo-card impact-photo-${key}">
      <figure class="impact-photo"><img src="assets/img/${file}.webp" alt="${alt}"></figure>
      ${renderMetrics(i)}
    </article>`).join("")}</div>
  </section>`;
}

// 데이터 인사이트: (A) 해체 탄소 감축 비용 곡선, (B) 결정 강건성과 정보 가치
let robust = { key: "", result: null, running: false, progress: 0, error: "" };
const robustKey = d => [state.objective, d.plans.all.length, Math.round(d.plans.crush.total), Math.round(d.plans.best.total), JSON.stringify(state.p)].join("|");
const ROBUST_DRAWS = 300;
const decisionLabel = (group, value) => STRUCT_GROUPS.some(g => g.key === group) ? structMethodLabel(value) : value === "on" ? "분리" : "분리 안 함";
const decisionColor = (group, value) => STRUCT_GROUPS.some(g => g.key === group) ? MAP_COLOR[value] : value === "on" ? MAP_COLOR[group] : MAP_COLOR.together;
const VERDICT = { robust: ["강건", "어떤 단가에서도 거의 같은 결정"], mostly: ["대체로 유지", "일부 조건에서 바뀜"], sensitive: ["민감", "데이터에 따라 뒤집힘"] };
const wonPerT = v => `${v < 0 ? "−" : ""}${num(Math.abs(v))}원/t`;
const manWon = v => `${v < 0 ? "−" : ""}${num(Math.abs(v) / 10000)}만 원`;

function startRobustness(d) {
  const key = robustKey(d);
  if (robust.key === key && (robust.result || robust.running || robust.error)) return;
  robust = { key, result: null, running: true, progress: 0, error: "" };
  decisionRobustness(d.q, state.p, d.plans, variables(rates), {
    draws: ROBUST_DRAWS,
    onProgress: share => {
      if (robust.key !== key) return;
      robust.progress = share;
      const bar = $("#robust-progress i"), label = $("#robust-progress-label");
      if (bar) bar.style.width = `${Math.round(share * 100)}%`;
      if (label) label.textContent = `${Math.round(share * 100)}%`;
    },
    isCancelled: () => robust.key !== key,
  }).then(result => {
    if (robust.key !== key) return;
    robust = { ...robust, result, running: false };
    if (state.tab === "insight") render();
  }).catch(error => {
    if (robust.key !== key) return;
    robust = { ...robust, running: false, error: error.message };
    if (state.tab === "insight") render();
  });
}

// 감축 비용 곡선: 가로 = 누적 감축량(t), 세로 = 감축 1t당 비용(원/t). 음수(아래)는 돈을 벌면서 줄이는 선택지.
function abatementChart(curve) {
  if (!curve.length) return '<p class="muted">탄소를 줄이는 선택지가 없습니다.</p>';
  const W = 760, H = 300, L = 70, R = 16, T = 18, B = 34;
  const total = curve.at(-1).to || 1;
  const cap = Math.max(150000, ...CARBON_REFS.map(r => r.value * 1.15));
  const lo = -cap, hi = cap;
  const x = v => L + (v / total) * (W - L - R);
  const y = v => T + (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo) * (H - T - B);
  const ticks = [-cap, -cap / 2, 0, cap / 2, cap].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="mac-grid"/><text x="${L - 6}" y="${y(v) + 4}" class="mac-axis" text-anchor="end">${v === 0 ? "0" : `${v > 0 ? "" : "−"}${num(Math.abs(v) / 10000)}만`}</text>`).join("");
  const bars = curve.map((row, i) => {
    const x0 = x(row.from), x1 = Math.max(x(row.to), x0 + 3), top = Math.min(y(row.perTon), y(0)), height = Math.max(2, Math.abs(y(row.perTon) - y(0)));
    const clipped = Math.abs(row.perTon) > cap;
    return `<g><rect x="${x0 + 0.5}" y="${top}" width="${x1 - x0 - 1}" height="${height}" class="${row.perTon < 0 ? "mac-gain" : "mac-cost"}"><title>${esc(row.label)} · ${wonPerT(row.perTon)} · ${num(row.abated, 1)} t</title></rect>
      <text x="${(x0 + x1) / 2}" y="${row.perTon < 0 ? Math.min(H - B + 14, top + height + 13) : top - 5}" class="mac-num" text-anchor="middle">${i + 1}${clipped ? "↕" : ""}</text></g>`;
  }).join("");
  const refs = CARBON_REFS.map(ref => `<line x1="${L}" x2="${W - R}" y1="${y(ref.value)}" y2="${y(ref.value)}" class="mac-ref"/><text x="${W - R - 4}" y="${y(ref.value) - 5}" class="mac-ref-label" text-anchor="end">${esc(ref.label)} ${num(ref.value / 10000, 1)}만 원/t</text>`).join("");
  return `<svg class="mac-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="해체 탄소 감축 비용 곡선">${ticks}${refs}${bars}
    <line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="mac-zero"/>
    <text x="${(L + W - R) / 2}" y="${H - 6}" class="mac-axis" text-anchor="middle">누적 탄소 감축량 (tCO₂) · 0 ~ ${num(total, 1)} t</text>
    <text x="14" y="${(T + H - B) / 2}" class="mac-axis" text-anchor="middle" transform="rotate(-90 14 ${(T + H - B) / 2})">감축 1t당 비용 (원)</text></svg>`;
}

function insightTab(d) {
  if (!d) return empty();
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  const { plans } = d;
  const options = abatementOptions(plans);
  const curve = abatementCurve(options);
  const sweep = carbonPriceSweep(plans);
  startRobustness(d);
  const r = robust.key === robustKey(d) ? robust.result : null;

  const gains = curve.filter(row => row.perTon < 0);
  const gainTons = gains.reduce((sum, row) => sum + row.abated, 0);
  const gainWon = -gains.reduce((sum, row) => sum + row.cost, 0);
  const firstSwitch = sweep.length > 1 ? sweep[1].from : null;
  const kets = CARBON_REFS[0].value;
  const robustCount = r ? r.groups.filter(g => g.verdict === "robust").length : null;
  const topInfo = r?.information.find(v => v.regret > 0 || v.flips > 0);
  const finding = (k, big, text, sub) => `<article class="ins-find"><span class="ins-k">${k}</span><strong${String(big).length > 12 ? ' class="ins-long"' : ""}>${big}</strong><p>${text}</p><span class="muted">${sub}</span></article>`;
  const pending = `<span class="muted">계산 중…</span>`;

  const optionRows = options.map((row, i) => `<tr><td class="mono">${curve.some(c => c.label === row.label) ? curve.findIndex(c => c.label === row.label) + 1 : ""}</td><td>${esc(row.label)}</td>
    <td class="r mono">${manWon(row.cost)}</td><td class="r mono">${num(row.abated, 1)}</td>
    <td class="r mono ${row.perTon != null && row.perTon < 0 ? "eco-good" : ""}">${row.perTon == null ? '<span class="muted">탄소 증가</span>' : wonPerT(row.perTon)}</td></tr>`).join("");
  const sweepRows = sweep.map(s => `<li><span class="mono">${s.to == null ? `${num(s.from)}원/t 이상` : `${num(s.from)} ~ ${num(s.to)}원/t`}</span>
    <b>${esc(s.option.label)}</b><span class="muted">탄소 ${num(s.abated, 1)} t 감축 · 압쇄 대비 ${won(s.cost)}</span></li>`).join("");
  const switchText = firstSwitch == null
    ? `탄소 가격을 ${num(300000)}원/t까지 올려도 비용 최적 조합이 바뀌지 않습니다. 이 건물에서는 경제성과 탄소 감축이 충돌하지 않습니다.`
    : `탄소 가격이 <b>${num(firstSwitch)}원/t</b>을 넘으면 비용 최적 조합이 바뀝니다. ${firstSwitch < kets ? `지금 K-ETS 배출권 가격(약 ${num(kets / 10000, 1)}만 원/t)보다 낮은 수준이라, 탄소 비용을 반영하면 이미 넘어선 전환점입니다.` : `K-ETS 배출권 가격(약 ${num(kets / 10000, 1)}만 원/t)의 ${num(firstSwitch / kets, 1)}배입니다.`}`;

  let robustBody;
  if (!r) {
    robustBody = robust.error && robust.error !== "cancelled"
      ? `<p class="muted">분석하지 못했습니다: ${esc(robust.error)}</p>`
      : `<div class="robust-wait"><p>단가 ${num(variables(rates).length)}종을 ${num(ROBUST_DRAWS)}번 무작위로 흔들어 조합 ${num(plans.options.length)}개를 매번 다시 최적화하고 있습니다.</p>
        <div class="robust-progress" id="robust-progress"><i style="width:${Math.round(robust.progress * 100)}%"></i></div><span class="mono" id="robust-progress-label">${Math.round(robust.progress * 100)}%</span></div>`;
  } else {
    const groupRows = r.groups.map(g => `<div class="robust-row">
      <span class="robust-name">${esc(g.label)}<small>추천: ${esc(decisionLabel(g.key, g.base))}</small></span>
      <div class="ins-stack">${g.shares.map(s => `<i style="width:${s.share * 100}%;background:${decisionColor(g.key, s.value)}" title="${esc(decisionLabel(g.key, s.value))} ${pct(s.share, 0)}"></i>`).join("")}</div>
      <span class="robust-verdict v-${g.verdict}" title="${VERDICT[g.verdict][1]}">${VERDICT[g.verdict][0]} ${pct(g.agree, 0)}</span>
    </div>`).join("");
    const legendKeys = new Map();
    for (const g of r.groups) for (const s of g.shares) {
      legendKeys.set(s.value === "on" ? MAP_LABEL[g.key] : decisionLabel(g.key, s.value), decisionColor(g.key, s.value));
    }
    const maxRegret = Math.max(1, ...r.information.map(v => v.regret));
    const informative = r.information.filter(v => v.regret > 0 || v.flips > 0);
    const infoRows = informative.slice(0, 8).map(v => `<div class="ins-imp voi-row"><span>${esc(v.label)}<small>${num(v.min, Math.abs(v.min) < 10 ? 2 : 0)} ~ ${num(v.max, Math.abs(v.max) < 10 ? 2 : 0)} ${esc(v.unit ?? "")}</small></span>
      <div class="eco-track"><i style="width:${v.regret / maxRegret * 100}%"></i></div><span class="mono">${manWon(v.regret)}</span>
      <small class="voi-flip">${[...new Set(v.ends.flatMap(e => e.flipped))].map(k => esc(DECISION_GROUPS.find(g => g.key === k)?.label ?? k)).join(", ") || "추천 유지"} ${v.flips ? "결정이 바뀜" : ""}</small></div>`).join("");
    robustBody = `<div class="grid-2">
      <section class="card"><h2>부재 그룹별 결정은 얼마나 단단한가</h2>
        <p class="caption muted">${num(r.draws)}번 중 각 공법이 최적이었던 비율. 오른쪽은 지금 추천과 같은 결정이 나온 비율입니다.</p>
        <div class="ins-legend">${[...legendKeys].map(([label, color]) => `<span><i style="background:${color}"></i>${esc(label)}</span>`).join("")}</div>
        ${groupRows}
        <p class="caption muted" style="margin-top:10px">추천 조합 전체가 그대로 최적인 비율 <b>${pct(r.recommendedShare, 0)}</b>${r.evpi != null ? ` · 단가를 모두 정확히 알았다면 평균 <b>${manWon(r.evpi)}</b> 더 나은 결정을 할 수 있었습니다 (완전 정보의 가치).` : ""}</p>
        <h3>가장 자주 최적이었던 조합</h3>
        <ol class="robust-top">${r.topPlans.map(t => `<li><b>${esc(t.option.label)}</b> <span class="mono">${pct(t.share, 0)}</span>${t.recommended ? ' <span class="ins-ok">현재 추천</span>' : ""}</li>`).join("")}</ol>
      </section>
      <section class="card"><h2>어떤 데이터를 먼저 모아야 하나</h2>
        <p class="caption muted">단가 하나만 범위의 최소·최대로 옮겼을 때, 지금 추천을 그대로 따르면 생기는 최대 손해입니다. 이 값이 클수록 그 데이터를 확인하는 가치가 큽니다.</p>
        ${infoRows || '<p class="muted">어느 단가를 범위 끝으로 옮겨도 추천이 바뀌지 않습니다.</p>'}
        <p class="caption muted" style="margin-top:10px">나머지 ${num(r.information.length - informative.length)}종은 범위 끝으로 옮겨도 추천이 바뀌지 않았습니다 (탄소 계수처럼 비용에 들어가지 않는 값 포함). 지금 단계에서는 정밀하게 조사하지 않아도 되는 데이터입니다.</p>
      </section>
    </div>`;
  }

  return `<section class="ins-hero">
      <div class="ins-hero-k">${esc(state.source === "ifc" ? state.fileName : state.usage)} · 조합 ${num(plans.all.length)}개 × 단가 ${num(variables(rates).length)}종 불확실성</div>
      <h2>정답 하나 대신, <em>어떤 결정이 단단하고 어떤 결정이 데이터에 흔들리는지</em>, 탄소 가격이 얼마일 때 전략이 바뀌는지를 찾습니다</h2>
      <div class="ins-finds">
        ${finding("돈을 벌면서 줄이는 탄소", `${num(gainTons, 1)} t`, "추가 비용 없이(오히려 이익) 줄일 수 있는 탄소", gains.length ? `${gains.length}개 선택지 · 합계 이익 ${manWon(gainWon)}` : "해당 선택지 없음")}
        ${finding("탄소 가격 전환점", firstSwitch == null ? "없음" : `${num(firstSwitch)}원/t`, "이 가격을 넘으면 비용 최적 조합이 바뀜", firstSwitch == null ? `${num(300000)}원/t까지 같은 조합` : `K-ETS 약 ${num(kets / 10000, 1)}만 원/t 대비 ${num(firstSwitch / kets, 2)}배`)}
        ${finding("단가가 흔들려도 같은 결정", r ? `${robustCount} / ${r.groups.length}` : "…", "부재 그룹 가운데 90% 이상 같은 결정이 나온 그룹", r ? `추천 조합 전체 유지 ${pct(r.recommendedShare, 0)}` : pending)}
        ${finding("가장 먼저 모아야 할 데이터", r ? (topInfo ? esc(topInfo.label) : "없음") : "…", r ? (topInfo ? `범위 끝이면 추천을 따를 때 최대 ${manWon(topInfo.regret)} 손해` : "어느 단가도 추천을 바꾸지 않음") : "단가 하나씩 범위 끝으로 옮겨 보는 중", r ? `${r.information.filter(v => v.flips).length}종이 결정을 바꿈` : pending)}
      </div>
    </section>

    <h2 class="ins-part">A. 해체 탄소 감축 비용 곡선</h2>
    <div class="grid-2 ins-a">
      <section class="card"><h2>탄소 1t을 줄이는 데 드는 돈</h2>
        <p class="caption muted">일괄 압쇄에서 한 가지만 바꾼 선택지를 감축 1t당 비용이 싼 순서로 쌓았습니다. 막대 너비는 감축량, 높이는 1t당 비용입니다. 0 아래는 돈을 벌면서 탄소도 줄이는 선택지입니다. 같은 부재 그룹의 공법은 서로 대안이라 그룹마다 가장 효율적인 공법 하나만 쌓았습니다.</p>
        ${abatementChart(curve)}
        <p class="caption muted">↕ 표시는 1t당 금액이 그래프 범위를 넘는 선택지입니다 (감축량이 작아 1t당 값이 커짐). 정확한 값은 표에 있습니다.</p>
      </section>
      <section class="card"><h2>탄소 가격에 따라 바뀌는 최적 조합</h2>
        <p class="caption muted">조합 ${num(plans.all.length)}개 전체에 대해 '순비용 + 탄소 가격 × 순배출량'이 가장 낮은 조합을 찾았습니다 (재활용 가치 가중치 없이 비용만 기준).</p>
        <p>${switchText}</p>
        <ol class="sweep-list">${sweepRows}</ol>
        <p class="caption muted">참고 가격 · ${CARBON_REFS.map(ref => `${esc(ref.label)}: ${esc(ref.note)}`).join(" / ")}</p>
      </section>
    </div>
    <details class="card"><summary>선택지별 비용과 감축량 (${num(options.length)}개)</summary>
      <div class="table-wrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>곡선</th><th>선택지 (나머지는 일괄 압쇄)</th><th class="r">압쇄 대비 비용</th><th class="r">탄소 감축 t</th><th class="r">감축 1t당 비용</th></tr></thead><tbody>${optionRows}</tbody></table></div>
      <p class="caption muted">'탄소 증가'는 압쇄보다 배출이 늘어나는 선택지입니다 (장비 가동·인양이 늘어남). 선택지를 함께 적용하면 공기·간접비가 겹쳐 합계가 단순 합과 다를 수 있습니다. 오른쪽 탄소 가격 분석은 이런 상호작용을 포함한 전체 조합 기준입니다.</p>
    </details>

    <h2 class="ins-part">B. 결정 강건성과 데이터의 가치</h2>
    ${robustBody}

    <details class="card ins-method"><summary>분석 방법과 한계</summary>
      <p><b>A.</b> 선택지마다 (조합 순비용 − 일괄 압쇄 순비용) ÷ (압쇄 순배출 − 조합 순배출)을 계산합니다. 탄소 가격 분석은 0 ~ ${num(300000)}원/t 범위에서 1,000원 간격으로 최적 조합을 찾고, 조합이 바뀌는 지점은 두 조합의 비용이 같아지는 가격으로 정확히 계산합니다.</p>
      <p><b>B.</b> 단가 탭에서 최소·최대 범위가 있는 단가 ${num(variables(rates).length)}종을 현재 값을 최빈값으로 하는 삼각분포에서 ${num(ROBUST_DRAWS)}번 뽑고, 매번 조합 ${num(plans.options.length)}개를 '${esc(OBJECTIVES[plans.objective])}' 기준으로 다시 최적화합니다. 정보 가치는 단가 하나만 최소·최대로 옮겼을 때 지금 추천을 따를 때의 손해(재활용 가치를 포함한 점수 차이)입니다.</p>
      <p>한계: 기계·특수 공법(표준시장단가)과 발파(보도·논문 역산)는 근거가 있지만 전도 공법 단가, 절단의 크레인 인양비, 발파 고정비의 바닥면적 가정 등은 아직 가정값이라 숫자 자체보다 <b>결정의 구조</b>(무엇이 단단하고 무엇이 흔들리는지, 무엇을 먼저 조사해야 하는지)를 읽어야 합니다. 팀이 모은 실측 단가로 범위를 좁히면 같은 분석이 그대로 더 정확해집니다. 탄소 참고 가격은 2026년 4월 보도 기준입니다.</p>
    </details>`;
}

function impactTab(d) {
  if (!d) return empty();
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  const { plans } = d, p = state.p;
  const { best, crush } = plans;
  const cc = crush.carbon;
  const lowCarbon = plans.options.reduce((lowest, option) => option.co2 < lowest.co2 ? option : lowest, best);
  const scenarios = comparisonScenarios(d);
  const active = scenarios.some(({ key }) => key === state.impactFocus) ? state.impactFocus : plans.objective;
  const visibility = scenarios.map(({ key }) =>
    `.impact-view:has(#impact-${key}:checked) [data-scenario]:not([data-scenario="${key}"]){display:none}`).join("");
  const tiles = scenarios.map(({ key, label, result }) => {
    const saved = cc.net - result.carbon.net;
    return `<label class="impact-scenario">
      <input type="radio" name="impact" id="impact-${key}" value="${key}" ${key === active ? "checked" : ""}>
      <span class="impact-scenario-label">${esc(label)}</span>
      <strong class="impact-scenario-value${saved < 0 ? " is-increase" : ""}">${num(Math.abs(saved), 1)} tCO₂ ${saved < 0 ? "증가" : "감축"}</strong>
      <span class="impact-scenario-recovery">고품질 회수율 ${pct(result.recovery.rate)}</span>
    </label>`;
  }).join("");
  const chartRows = scenarios.map(({ key, label, result }) => [
    label, cc.net - result.carbon.net, key === "manual" ? "impact-manual" : "impact-best", result.total - crush.total,
  ]);
  const barGroup = (rows, showCosts = false) => {
    const lo = Math.min(0, ...rows.map(row => row[1]));
    const hi = Math.max(0, ...rows.map(row => row[1]));
    const scale = value => (value - lo) / (hi - lo || 1) * 100;
    return rows.map(([label, value, className, cost]) => `<div class="eco-bar ${className}">
      <span class="eco-bar-n">${label}</span>
      <div class="eco-track" aria-hidden="true"><span class="eco-zero" style="left:${scale(0)}%"></span><i style="margin-left:${scale(Math.min(0, value))}%;width:${Math.abs(scale(value) - scale(0))}%"></i></div>
      <span class="mono">${tco2(value)} t</span>${showCosts ? `<span class="muted mono">${won(cost)}</span>` : ""}
    </div>`).join("");
  };
  const recoveryShare = ({ key, result }) => {
    const baseline = crush.recovery.rate * 100;
    const rate = result.recovery.rate * 100;
    const change = rate - baseline;
    return `<div data-scenario="${key}">
      <div class="impact-rate"><strong>${pct(result.recovery.rate)}</strong><span>${change >= 0 ? "+" : "−"}${num(Math.abs(change), 1)}%p</span></div>
      <div class="impact-recovery-track" aria-hidden="true"><i style="width:${Math.min(baseline, rate)}%"></i><i style="width:${Math.abs(change)}%" class="${change < 0 ? "reduced" : ""}"></i></div>
      <p class="caption muted">일괄 압쇄 ${pct(crush.recovery.rate)} 대비</p>
    </div>`;
  };
  const row = (label, a, b, good) => { const diff = b - a; return `<tr><td>${label}</td><td class="r mono">${tco2(a)}</td><td class="r mono">${tco2(b)}</td><td class="r mono ${diff * good > 0 ? "eco-good" : ""}">${diff >= 0 ? "+" : "−"}${num(Math.abs(diff), 1)}</td></tr>`; };
  const basis = scenarios.map(({ key, label, result }) => {
    const bc = result.carbon;
    const metalMore = result.recovery.metal - crush.recovery.metal;
    const separated = result.recovery.separated - crush.recovery.separated;
    return `<div data-scenario="${key}">
    <div class="kpis impact-kpis">
      <div class="card kpi"><div class="v">${num(separated, 1)} t</div><div class="l">따로 모아 재활용하는 마감재·창호 자재</div><div class="s">목재·합성수지·유리·보드·타일</div></div>
      <div class="card kpi"><div class="v">${metalMore >= 0 ? "+" : "−"}${num(Math.abs(metalMore), 1)} t</div><div class="l">금속 회수량 변화</div><div class="s">철·알루미늄·구리</div></div>
      <div class="card kpi"><div class="v">${won(result.total - crush.total)}</div><div class="l">예상 순비용 차이</div><div class="s">일괄 압쇄 대비</div></div>
    </div>
    <h2>탄소 계산 내역 (tCO₂)</h2>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th class="r">일괄 압쇄</th><th class="r">${esc(label)}</th><th class="r">차이</th></tr></thead><tbody>
          <tr><td colspan="4"><b>해체·처리 단계 (C1–C4 중 산정 항목)</b></td></tr>
          ${row("장비 연료 (굴착기)", cc.ops, bc.ops, -1)}
          ${row("구조체 공법 차이", cc.method, bc.method, -1)}
          ${row("혼합잔재 처리 (기본: 매립 장비 연료)", cc.residue, bc.residue, -1)}
          ${row("소계 (C)", cc.emitted, bc.emitted, -1)}
          <tr><td colspan="4"><b>재활용 효과 (모듈 D · 시스템 경계 밖 이득, 별도 표기)</b></td></tr>
          ${row("철 재활용으로 피한 배출", -cc.credit.steel, -bc.credit.steel, -1)}
          ${row("알루미늄 재활용", -cc.credit.aluminum, -bc.credit.aluminum, -1)}
          ${row("구리 재활용", -cc.credit.copper, -bc.credit.copper, -1)}
          ${row("순환골재 (천연골재 대체)", -cc.credit.concrete, -bc.credit.concrete, -1)}
          ${row("소계 (D)", -cc.creditTotal, -bc.creditTotal, -1)}
        </tbody><tfoot>${row("순배출 (C + D)", cc.net, bc.net, -1)}</tfoot></table></div>
    </div>`;
  }).join("");
  return `<style>${visibility}</style><div class="impact-view">
    <div class="workspace-heading"><div><h1>환경 효과</h1><p class="lead">일괄 압쇄와 비교해 탄소 배출과 자재 회수율이 얼마나 달라지는지 확인합니다.</p></div></div>
    <div class="impact-scenarios" role="group" aria-label="환경 효과 조합 선택">${tiles}</div>
    ${impactEquivalences(crush, scenarios, streamTons(d.q, p).t.concrete, d.q.area_m2, p.co2_tree_per_year)}
    <div class="impact-comparison grid-2">
      <section class="card workspace-panel"><h2>조합별 탄소 감축량</h2><p class="caption muted">일괄 압쇄 대비 · 음수는 탄소 배출이 늘어난 경우입니다.</p>${barGroup(chartRows)}</section>
      <section class="card workspace-panel"><h2>고품질 자재 회수율</h2>${scenarios.map(recoveryShare).join("")}</section>
    </div>
    <div class="workspace-actions"><button class="btn btn-primary" data-tab="export">결론 보고서로 이동 ↗</button></div>
    <details class="card workspace-panel impact-details"><summary>환경 효과 계산 근거</summary>
    <div class="grid-2">
      <section class="card"><h2>조합별 감축량과 비용</h2>
        <p class="caption muted">일괄 압쇄 대비 줄어드는 tCO₂와 순비용 차이입니다.</p>
        ${barGroup(chartRows, true)}
        <p class="caption muted">탄소 최소 조합: ${esc(lowCarbon.label)}</p>
      </section>
      <section class="card">${basis}</section>
    </div>
    <p class="caption muted">산정 항목은 대표 굴착기 연료(가동 시간 × ${num(p.co2_excavator_lph, 1)} L/h × ${num(p.co2_diesel_kg_per_l, 1)} kgCO₂/L), 구조체 공법 차이, 혼합잔재 처리(적용 계수 ${num(p.co2_mixed_residue * 1000, 1)} kgCO₂/t)입니다. C2 운반 배출과 매립 메탄은 제외합니다. 재활용에 따른 1차 생산 대체 효과는 EN 15978의 모듈 D로 따로 표시합니다. 연면적당 감축량은 감축량(C + D) ÷ 연면적, 감축 1t당 비용은 일괄 압쇄 대비 순비용 차이 ÷ 감축량입니다. 참고 환산은 소나무의 연간 CO₂ 흡수량 ${num(p.co2_tree_per_year * 1000, 1)}kg/그루와 트럭 적재량 ${IMPACT_TRUCK_LOAD_TONS}t/대 기준입니다. 출처와 가정은 단가의 ‘탄소 (환경 효과)’에서 확인할 수 있습니다.</p>
    </details></div>`;
}

function evidenceTab(d) {
  if (!d) return empty();
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  const { q, cmp } = d, { crush, selective, delta, unpricedCuts } = cmp, p = state.p;
  const cutBreakEven = concreteCutBreakEven(q, cmp);
  const vars = variables(rates);
  sim ||= simulate(q, p, vars, { n: 5000, seed: state.seed });
  const better = delta < 0 ? "추천 조합" : "일괄 압쇄";
  const issues = [...new Set([...crush.issues, ...selective.issues])];
  const equality = Math.trunc(delta) === 0;
  const { hasUnpricedDisposal } = cmp;
  const steel = steelDismantling(q);
  const steelTiming = q.steelWork ? steelScheduleBasis(cmp) : null;
  const boardBreakEven = breakEvenBoardShare(q,p);
  const equipmentDelta = selective.equipment - crush.equipment;
  const equipmentRate = crush.equipment > 0 && Math.round(equipmentDelta) !== 0
    ? ` (${equipmentDelta > 0 ? "+" : ""}${num(equipmentDelta / crush.equipment * 100, 2)}%)` : "";
  const totalDigits = mil(crush.total) === mil(selective.total) && Math.round(delta) !== 0 ? 2 : 1;
  const simulationScope = q.labor === "quantity" ? "보드 60%·타일 100% 공통 선철거율 고정" : "논문 공수 방식 · 선철거율을 변동하지 않음";
  const withSupplement = enabled => {
    const t = { ...q.t, wood: q.raw.t.wood, resin: q.raw.t.resin, mixed: q.raw.t.mixed };
    const alternative = { ...q, ...Object.fromEntries(
      ["mixedMineral", "mixedCombustible"].map(key => [key, (state[key] ?? 0) / 100])),
      t: enabled ? supplement({ ...q, t }, state.usage, rates).t : t,
    };
    if (q.finishTakeoff) connectFinishTakeoff(alternative, q.raw, rates, p);
    return compare(alternative, p);
  };
  const rawComparison = q.supplemented ? withSupplement(false) : null;
  const supplementedComparison = state.plan && !q.supplemented ? withSupplement(true) : null;
  const work = selExtra(q, p);
  const indirect = rates.params.indirect_per_day;
  const crewOnWholeJob = q.equipmentCrewPeriod === "all";
  const alternatePrices = [
    ["폐목재 유상 처리 사례 (운반·선별·VAT 포함)", { net_wood: -80000 }],
    ["폐합성수지 유상 처리 사례 (소각, 운반 별도)", { net_resin: -220000 }],
    ["폐합성수지 매각 사례 (소형가전 파쇄물)", { net_resin: 258000 }],
  ];
  const resinSwitch = breakEven(q, p, "net_resin", -1000000, 5000000);
  const paperAlt = q.labor === "paper" ? compare(q, { ...p, sel_extra_laborer: 0.325 }) : null;
  const mixLabel = { mineral: "건설폐재류", glass: "유리·타일", board: "보드", unknown: "미확인", none: "해당 없음" };
  const torn = tornado(q, p, vars).filter((t) => t.span > 1).slice(0, 10);

  const be = vars.map((v) => {
    const x = breakEven(q, p, v.key, v.min, v.max); // 범위 밖에서만 뒤집히는 변수는 뺀다
    if (x == null) return "";
    const up = compare(q, { ...p, [v.key]: x + Math.max(1e-9, (v.max - v.min) * 1e-6) }).delta < 0;
    const f = (n) => num(n, v.unit === "비율" ? 2 : v.unit === "인·일/㎡" ? 5 : 0);
    return `<li><strong>${esc(v.label)}</strong>: <strong>${f(x)} ${v.unit === "비율" ? "" : v.unit}</strong> ${up ? "이상" : "이하"}이면 추천 조합이 유리 <span class="muted">(현재 ${f(p[v.key])}, 범위 ${f(v.min)} ~ ${f(v.max)})</span></li>`;
  }).filter(Boolean).join("");

  // 내역: 두 안의 같은 항목을 한 줄에
  const ORDER = ["인건비", "장비비", "처리비", "운반비", "간접비", "매각수익"];
  const keys = [...new Set([...crush.rows, ...selective.rows].map((r) => `${r.group}|${r.item}`))]
    .sort((a, b) => ORDER.indexOf(a.split("|")[0]) - ORDER.indexOf(b.split("|")[0]));
  const find = (s, k) => s.rows.find((r) => `${r.group}|${r.item}` === k);
  let last = "", detail = "";
  for (const k of keys) {
    const a = find(crush, k), b = find(selective, k), r = a || b;
    if (r.group !== last) { detail += `<tr class="grp"><td colspan="7">${r.group}</td></tr>`; last = r.group; }
    const cell = (x) => x ? `<td class="r">${num(x.qty, x.item.endsWith("추정)") ? 1 : x.qty < 100 ? 1 : 0)} ${x.unit}</td><td class="r">${mil(x.amount, 2)}</td>` : `<td class="r">–</td><td class="r">–</td>`;
    detail += `<tr><td>${esc(r.item)}</td><td class="r">${a && b && a.price !== b.price ? `${num(a.price)} / ${num(b.price)}` : num(r.price)}</td>${cell(a)}${cell(b)}<td class="r">${formatCostDifference((b?.amount ?? 0) - (a?.amount ?? 0), true)}</td></tr>`;
  }

  return `<section class="card"><h2>추천 조합 vs 일괄 압쇄</h2>
      ${state.source === "ifc" ? `<p>${esc(state.fileName)} · 산정 면적 ${num(q.area_m2,2)}㎡ · ${num(q.floors)}층 · 집계 ${num(d.classified.length)}개 부재</p><p class="caption muted">원단위 ${esc(state.usage)}${state.supplement ? " 적용" : " 보충 꺼짐"} · 용도·현장 조건 미확인 시 기본 가정을 사용합니다. <button class="btn" data-tab="model">입력 근거 확인</button></p>` : ""}
      ${planExampleNotice()}
      ${q.windowMode === "both" ? `<p class="caption muted">${WINDOW_ASSUMPTION}</p>` : ""}
      <p>${equality ? "두 방식의 순비용이 같습니다." : `<strong>${better}</strong>의 순비용이 ${formatCostDifference(Math.abs(delta))} 낮습니다.`}</p>
      <p class="caption muted">해체 범위 ${esc(d.comparisonScope)} · 공기 기준 압쇄 ${scheduleBasisLabel(crush.schedule)} / 분별 ${scheduleBasisLabel(selective.schedule)}</p>
      ${q.cutPlanningStatus ? `<div class="row"><span>콘크리트 절단·인양 · ${esc(q.cutPlanningStatus)}${d.cutCandidates.length ? ` · IFC 검토 후보 ${num(d.cutCandidates.length)}개` : ""}</span><button class="btn btn-outline" data-act="cut-settings">절단 후보·견적 입력</button></div>` : ""}
      ${d.review.length ? `<details><summary>전체 공법 판단에 필요한 확인 항목 (${d.review.length}건)</summary><ul>${d.review.map(note => "<li>" + esc(note) + "</li>").join("")}</ul><button class="btn" data-act="scope-settings">모델·현장 조건 열기</button></details>` : ""}
      ${q.knownAsbestos ? `<p class="caption muted">계획서에 석면 함유 자재가 기록돼 있습니다. ${esc(q.knownAsbestos.source ?? "")}${q.finishAreaExclusions ? ` · 일반 마감재 추정에서 천장·벽 ${num(q.finishAreaExclusions.board,2)}㎡와 해당 바닥면 ${num(q.finishAreaExclusions.floor,2)}㎡를 제외했습니다.` : ""}</p>` : ""}
      ${(crush.total < 0 || selective.total < 0) && (d.planReference || steel.excluded || hasUnpricedDisposal) ? '<p class="caption muted">음수 순비용은 고철 등 매각수익이 현재 포함된 비용보다 크다는 뜻입니다. 별도 공사비를 반영하면 전체 순비용은 달라집니다.</p>' : ""}
      ${d.planReference ? `<p class="caption muted">포함 항목 기준 · 바닥 슬래브 해체 공기·장비비 미포함 · 석면 해체비 별도 (지붕 슬레이트 ${num(d.planReference.asbestosArea.roof)}㎡ · 천장 약 ${num(d.planReference.asbestosArea.ceiling)}㎡, 계획서 p.${d.planReference.asbestosPage})</p>
      <p class="caption muted">계획서 폐기물량 참고 (p.${d.planReference.wastePage}) · ${Object.entries(d.planReference.wasteTons).map(([key, tons]) => `${STREAM_LABEL[key]} ${num(tons)}t`).join(" · ")} · ${esc(d.planReference.wasteScope)}로 처리비 미반영. 처리비는 IFC 물량 기준입니다.</p>` : ""}
      <p class="caption muted">공수 기준 ${q.labor === "quantity" ? "자재별 작업량" : "논문의 면적당 차이 품"} · 폐콘크리트 성상 압쇄 ${concreteGradeLabel(q, p, false)}% · 추천 조합 ${concreteGradeLabel(q, p, Boolean(q.plan?.finish))}% · 비교용 고정 가정${q.transportCrush == null || q.transportSel == null ? " · 운반비 톤당 계약단가" : ""}</p>
      ${(crush.transportQuote == null || selective.transportQuote == null) && delta !== 0 ? `<p class="caption muted">다른 비용이 같다면 ${delta > 0 ? "분별" : "압쇄"} 운반비가 상대 공법보다 ${num(Math.abs(delta))}원 적을 때 두 순비용이 같아집니다.</p>` : ""}
      <details id="finish-settlement"><summary>현장 중량·처리 견적</summary>
        <div class="form-grid">
        ${[["board","보드"],["tile","타일"]].map(([key,label]) => `<fieldset><legend>${label} · 현재 ${num(q.t[key],2)}t</legend>
        ${numeric(key+"Weight","확인 중량 (t, 기존 물량 대체)")}${numeric(key+"Crush","압쇄안 별도 반출 (%)",{max:100})}
        ${numeric(key+"Sel","분별안 별도 반출 (%)",{max:100})}${numeric(key+"Fee","별도 반출 처리 견적 (원/t)")}</fieldset>`).join("")}
        </div>
        <p>공통 선철거 공수는 양쪽 내부 철거 인력·기간에 반영합니다. 별도 반출량만큼 혼합잔재에서 빼고 해당 처리비를 적용합니다.</p></details>
      ${hasUnpricedDisposal ? `<details><summary>별도 견적이 필요한 항목</summary><div class="disclaimer"><div><strong>처리비가 합계에서 빠진 항목</strong><p>폐콘크리트와 함께 반입되는 미회수 철근은 압쇄 ${num(crush.embeddedRebar, 2)}t, 분별 ${num(selective.embeddedRebar, 2)}t이며 처리비에 반영했습니다.</p><ul>${[["압쇄", crush], ["추천 조합", selective]].flatMap(([label, result]) => result.unpricedDisposal.map(({item, tons, components}) => `<li>${label} · ${esc(item)}${tons == null ? "" : ` ${num(tons, 2)}t`}${components ? " (" + components.map(([label, weight]) => esc(label) + " " + num(weight, 2) + "t").join(" + ") + ")" : ""}</li>`)).join("")}</ul><p>실제 무상 처리라면 단가에 0원을 입력하세요.</p></div></div></details>` : ""}
      ${issues.length ? `<ul class="caption muted">${issues.map((issue) => `<li>${esc(issue)}</li>`).join("")}</ul>` : ""}

      <p class="caption muted">설정 범위의 포함 항목 기준 5,000회 시행 중 ${num(sim.pSelective * 100, 1)}%에서 추천 조합의 순비용이 더 낮았습니다. ${simulationScope}. 결과는 설정한 탐색 범위와 삼각분포에 따릅니다.</p>
    </section>
    <section class="card"><h2>비용 구성</h2>
      <p><strong>장비비</strong> · 압쇄 ${num(crush.equipment)}원 / 추천 조합 ${num(selective.equipment)}원 · <strong title="${num(equipmentDelta)}원">차이 ${formatCostDifference(equipmentDelta, true)}${equipmentRate}</strong></p>
      ${[["압쇄", crush], ["추천 조합", selective]].filter(([, result]) => result.cut.area > 0).map(([label, result]) => {
        const cut = result.cut;
        return `<p class="caption muted">${label} 절단 ${num(cut.area, 3)}㎡ · ${num(cut.cost)}원${cut.quoteMissing ? " 반영 · 미확정 항목 있음" : cut.costBasis === "reference" ? " · 참고단가 포함" : " · 도급·인양 견적"}${cut.avoidedHoursApplied > 0 ? ` · 굴착기 ${num(cut.avoidedHoursApplied, 1)}시간 차감` : ""}</p>`;
      }).join("")}
      <p class="caption muted">분별 보조 장비 · ${selectiveEquipmentBasis(q, p, selective.schedule.selective)}</p>
      ${extraEquipmentAllowance(q, cmp)}
      <p>공기 ${num(crush.days, 1)}일 → ${num(selective.days, 1)}일 · 간접비 차이 ${formatCostDifference(selective.indirect - crush.indirect)}</p>
      <p>추천 조합 추가 매각수익 ${formatCostDifference(selective.revenue - crush.revenue)} · 처리비 절감 ${formatCostDifference(crush.disposal - selective.disposal)} · 추가 인건비 ${formatCostDifference(selective.labor - crush.labor)}</p>${stackedBars([{ ...crush, name: "일괄 압쇄" }, { ...selective, name: "추천 조합" }])}</section>
    ${comparisonThresholds(q, p, cmp, work)}
    ${serviceSalvageCard(selective.services)}
    <section class="card"><h2>혼합잔재 처리비</h2>
      ${crush.mixed.tons > 0 && Math.abs(crush.mixed.tons - selective.mixed.tons) < 0.000001 ? '<p class="caption muted">두 공법의 혼합 반출량이 같아 물량 절감액은 0원입니다. 폐콘크리트 성상에 따른 처리비 차이는 별도로 계산합니다.</p>' : ""}
      <div class="table-wrap"><table class="tbl"><thead><tr><th>공법</th><th class="r">잔재량</th><th class="r">가연물 비율</th><th class="r">단가</th><th>적용 근거</th></tr></thead><tbody>
      ${[["압쇄", crush.mixed], ["추천 조합", selective.mixed]].map(([label, mix]) => `<tr><td>${label}</td><td class="r">${num(mix.tons, 2)}t</td><td class="r">${num(mix.share * 100, 1)}%</td><td class="r">${mix.tons > 0 ? num(mix.fee) + "원/t" : "–"}</td><td>${esc(mix.rule)}${mix.needsQuote ? " · 비교용 단가" : ""}</td></tr>`).join("")}
      </tbody></table></div>
      <p class="caption muted">분별 절감액 ${formatCostDifference(crush.mixed.tons * crush.mixed.fee - selective.mixed.tons * selective.mixed.fee)} · 물량 효과 ${formatCostDifference((crush.mixed.tons - selective.mixed.tons) * crush.mixed.fee)} · 단가 효과 ${formatCostDifference(selective.mixed.tons * (crush.mixed.fee - selective.mixed.fee))}</p>
    </section>
    <section class="card"><h2>산정 기준</h2>
      <details><summary>폐콘크리트 성상 가정을 바꾸면?</summary>
        <p class="caption muted">분별안의 성상만 바꿔 계산한 가정입니다. 비용 차이의 기준은 분별 − 압쇄입니다.</p>
        <ul>${["same", "standard", "good"].map(key => {
          const alternative = compare({ ...q, concreteCase: key }, p);
          const shares = CONCRETE_CASES[key].shares.map(value => num(value * 100)).join(" / ");
          return `<li>${esc(CONCRETE_CASES[key].label)} · 분별 ${shares}%${key === q.concreteCase ? " (현재 적용)" : ""} · 비용 차이 ${formatCostDifference(alternative.delta, true)}</li>`;
        }).join("")}</ul>
      </details>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th>적용 기준</th></tr></thead><tbody>
        ${estimateAssumptions(q, p, steelTiming).map(([item,basis]) => `<tr><td>${esc(item)}</td><td>${esc(basis)}</td></tr>`).join("")}
      </tbody></table></div>
      ${boardBreakEven == null ? "" : `<p>다른 조건을 고정하면 보드 공통 선철거율 약 ${num(boardBreakEven * 100, 1)}%에서 두 공법의 순비용이 같습니다.</p>`}
      ${rawComparison ? `<p>보충을 끈 경우 압쇄 ${mil(rawComparison.crush.total, 2)}백만원 · 분별 ${mil(rawComparison.selective.total, 2)}백만원입니다. 현재 결과에는 원단위 보충량 ${num(Object.values(q.added).reduce((sum, value) => sum + value, 0), 1)}t을 포함합니다.</p>` : ""}
      ${supplementedComparison ? `<p>현재 추정은 보충을 끈 상태입니다. 목재·합성수지·혼합폐기물을 원단위로 보충하면 압쇄 ${mil(supplementedComparison.crush.total, 2)}백만원 · 분별 ${mil(supplementedComparison.selective.total, 2)}백만원입니다.</p>` : ""}
    </section>
    <section class="card"><h2>견적 내역</h2>
      ${Object.values(crush.services).some(item => item.source === "area") ? `<p class="caption muted">연면적으로 추정한 동관·피복 전선은 매각대금에 반영했습니다. 이 추정 물량의 미회수 처리비는 현장 물량 확인 후 산정할 수 있습니다.</p>` : ""}
      ${steelTiming ? `<p class="caption muted">철골 절단·인양 공기 · ${esc(steelTiming.duration_label)}</p>` : ""}
      ${steel.excluded && (q.cutCrush != null || q.cutSel != null) ? `<p class="caption muted">개별 철골 견적 한쪽만 입력되어 양쪽 철골비를 제외했습니다.</p>` : ""}
      <p class="caption muted">운반비 (부가세 별도) · ${[["압쇄", crush], ["추천 조합", selective]].map(([label, result]) => `${label} 입력 ${result.transportQuote == null ? "미입력" : num(result.transportQuote) + "원"} / 반영 ${num(result.transport)}원`).join(" · ")}${cmp.partialTransport ? ` (${crush.transportQuote == null ? "압쇄" : "분별"} 견적 없음, 양쪽 톤당 계약단가 적용)` : ""}</p>
      ${cutBreakEven ? `<p>${cutBreakEven}</p>` : ""}
      ${delta > 0 && !unpricedCuts.length ? `<p>현재 물량과 공기를 유지하면 분별안에서 추가 순수익 또는 비용 절감 ${num(delta)}원이 더 발생할 때 두 공법의 순비용이 같아집니다.</p>` : ""}
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th class="r">단가 (원, 다르면 압쇄 / 분별)</th><th class="r">압쇄 수량</th><th class="r">압쇄 (백만원)</th><th class="r">추천 조합 수량</th><th class="r">추천 조합 (백만원)</th><th class="r">차이</th></tr></thead>
      <tbody>${detail}</tbody><tfoot><tr><td>순비용 (비용 − 매각수익)</td><td></td><td></td><td class="r">${mil(crush.total, 2)}</td><td></td><td class="r">${mil(selective.total, 2)}</td><td class="r">${formatCostDifference(delta, true)}</td></tr></tfoot></table></div>
      <ul class="caption muted">${[["압쇄", crush], ["추천 조합", selective]].map(([label, { mixed, unsoldMetal, embeddedRebar, concreteIntake }]) =>
        `<li>${label} 혼합잔재 ${num(mixed.tons, 2)}t · 확인된 가연물 ${num(mixed.share * 100, 1)}% · 주성상 ${mixLabel[mixed.main]} · ${esc(mixed.rule)} ${num(mixed.fee)}원/t${mixed.needsQuote ? " (프로젝트 기본값)" : ""} · 폐콘크리트 반입 ${num(concreteIntake, 2)}t (미회수 철근 ${num(embeddedRebar, 2)}t 포함) · 기타 미매각 금속 ${num(unsoldMetal, 2)}t</li>`).join("")}</ul>
      <details style="margin-top:8px"><summary>일당 간접비 ${num(p.indirect_per_day)}원 · 가정 (탐색 범위 ${num(indirect.min)}~${num(indirect.max)}원)</summary><p class="caption muted">${esc(indirect.ref)} 간접비는 각 공법의 작업일에 곱합니다.</p></details>
      <p class="caption muted">협회 중간처리단가와 현장 수집·운반비는 별도 항목입니다. 폐목재·폐합성수지의 순단가는 양수면 매각수익, 음수면 처리비입니다.</p>
    </section>
    <section class="card"><h2>공기와 투입 인원</h2>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>공종</th><th>일수 계산식</th><th class="r">작업조 (명)</th><th class="r">압쇄 일수</th><th class="r">압쇄 공수</th><th class="r">추천 일수</th><th class="r">추천 공수</th></tr></thead><tbody>
        ${[["setup", "가설 설치 (비계·방진막)", `${num(p.sched_setup_base, 1)} + 연면적 ÷ 1,000 × ${num(p.sched_setup_per_1000m2, 1)}`],
           ["interior", "내부 철거", `연면적 ÷ 1,000 × ${num(p.sched_interior_per_1000m2, 1)} (최소 ${num(p.sched_interior_min, 1)}일)`],
           ["structure", "구조체 해체", crush.cut.area > 0 || selective.cut.area > 0 ? "확인 공정표 또는 추정 구조체 일수와 실제 추가 작업일" : crush.schedule.cutting || selective.schedule.cutting ? "남은 압쇄 작업일 + 콘크리트 절단·인양 작업일" : q.equipment === "mixed" ? "두 장비의 가동시간 합계에서 확인된 동시 가동시간을 차감" : `면적식 ${num(crush.schedule.areaDays, 1)}일${q.structureFactor ? ` × 보정계수 ${num(q.structureFactor, 3)}` : ""}, 장비 생산성 기준 ${num(crush.schedule.volumeDays, 1)}일 중 큰 값`],
           ["finish", "마무리 (정리·비계 해체)", `${num(p.sched_finish_base, 1)} + 연면적 ÷ 1,000 × ${num(p.sched_finish_per_1000m2, 1)}`]]
          .map(([k, label, f]) => `<tr><td>${label}</td><td class="muted">${f}</td><td class="r">${k === "structure" ? "–" : num(crush.crews[k])}</td><td class="r">${num(crush.schedule[k], 1)}</td><td class="r">${k === "structure" ? "–" : num(crush.crews[k] * crush.schedule[k])}</td><td class="r">${num(selective.schedule[k], 1)}</td><td class="r">${k === "structure" ? "–" : num(selective.crews[k] * selective.schedule[k])}</td></tr>`).join("")}
        <tr><td>분리 추가 작업 (추천 조합)</td><td class="muted">${work.method === "quantity" ? `자재별 분별 총공수 ${num(work.gross, 2)} − 일반해체 공수 ${num(work.baseline, 2)}${q.generalFinishPd == null ? " (기본 선철거 공수 반영)" : ""} 인·일` : `연면적 × (목공 ${num(p.sel_extra_carpenter, 3)} + 보통인부 ${num(p.sel_extra_laborer, 3)} 인·일/㎡)`} ${work.method === "paper" && work.commonWindow > 0 ? ` · 공통 창호 공수 ${num(work.commonWindow, 2)}인·일 비례 차감` : ""} ${q.plan?.finish ? "" : " (내장 마감재 분리 제외)"}${q.plan?.services ? ` + 설비 회수 ${num(p.sel_service_pd_per_t, 2)}인·일/t` : ""}${q.plan?.metal ? ` + 금속 선별 ${num(p.sel_metal_pd_per_t, 3)}인·일/t` : ""} ÷ 작업조 ${num(p.crew_size)}명</td><td class="r">${num(p.crew_size)}</td><td class="r">–</td><td class="r">–</td><td class="r">${num(selective.schedule.selective, 1)}</td><td class="r">${num(selective.schedule.selective * p.crew_size, 1)}</td></tr>
        <tr><td>상시 작업유도·감시</td><td class="muted">전체 작업일</td><td class="r">${num(crush.crews.standing)}</td><td class="r">${num(crush.days, 1)}</td><td class="r">${num(crush.crews.standing * crush.days)}</td><td class="r">${num(selective.days, 1)}</td><td class="r">${num(selective.crews.standing * selective.days)}</td></tr>
        <tr><td>굴착기 연동 살수·신호</td><td class="muted">${crewOnWholeJob ? "전체 작업일" : "대당 평균 가동일"} · 굴착기 ${num(crush.crews.excavators)}대 × ${num(p.crew_per_excavator)}명/대</td><td class="r">${num(crush.crews.structure)}</td><td class="r">${num(crush.equipmentCrewDays, 1)}</td><td class="r">${num(crush.crews.structure * crush.equipmentCrewDays)}</td><td class="r">${num(selective.equipmentCrewDays, 1)}</td><td class="r">${num(selective.crews.structure * selective.equipmentCrewDays)}</td></tr>
      </tbody><tfoot><tr><td>공기 (작업일) · 총공수 (인·일)</td><td></td><td></td><td class="r">${num(crush.days, 1)}</td><td class="r">${num(persons(crush))}</td><td class="r">${num(selective.days, 1)}</td><td class="r">${num(persons(selective))}</td></tr></tfoot></table></div>
      ${[[crush, "압쇄"], [selective, "분별"]].map(([result,label]) => result.schedule.sources?.total !== "estimate"
        ? `<p class="caption muted">${label} 전체 작업일 ${num(result.days,2)}일 · ${scheduleBasisLabel(result.schedule)}${Math.abs(result.schedule.phaseDifference ?? 0) > 0.01 ? " · 공종별 산정 일수 합계 " + num(result.schedule.phaseDays,2) + "일" : ""}</p>` : "").join("")}
      <p>구조체 공기 · 압쇄 ${num(crush.schedule.structure, 1)}일 / 분별 ${num(selective.schedule.structure, 1)}일. 굴착기 가동 · 압쇄 ${num(crush.excavatorHours, 1)}시간 / 분별 ${num(selective.excavatorHours, 1)}시간.</p>
      ${crush.schedule.cutting || selective.schedule.cutting ? `<p class="caption muted">기본 공정에 추가 반영한 절단·인양 일수 · 압쇄 ${num(crush.cut.daysApplied, 1)}일 / 분별 ${num(selective.cut.daysApplied, 1)}일. 도급 인력은 견적에 포함됩니다.</p>` : ""}
      <p class="caption muted">배치 인원은 천마산 p.38, 정선 p.65, 노량진 p.104의 계획을 참고했습니다. 구조체 기간에만 굴착기 연동 인원을 배치하고 관리자를 직접노무에서 제외하는 것은 팀 가정입니다. 천마산은 살수와 작업유도를 각각 전체 21일로 계획했습니다. 모델의 현장 조건에서 전체 작업일 배치도 비교할 수 있습니다.</p>
      <p class="caption muted" style="margin-top:8px">장비 방식은 ${EQUIPMENT[equipmentMode(q)]}입니다. 분별 추가 작업 ${num(selective.schedule.selective,1)}일과 병행률 ${num(q.overlap * 100,1)}%를 적용한 연장 추정은 ${num(selective.schedule.extension,1)}일입니다. 반영된 총 공기 차이는 ${num(cmp.deltaDays,1)}일입니다. IFC 창틀·유리 선철거 공수는 두 공법의 내부 철거에 포함됩니다.</p>
      ${paperAlt ? `<p class="caption muted">표 3·4 기재를 달리 해석해 보통인부 추가 품을 0.325로 두면, Δ는 ${formatCostDifference(paperAlt.delta, true)}, 공기 차이는 ${num(paperAlt.deltaDays, 1)}일입니다. 이 해석의 출처 확인이 필요합니다.</p>` : ""}
    </section>
    <div class="grid-2">
      <section class="card"><h2>손익분기</h2>${be ? `<ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:8px">${be}</ul>` : `<p class="muted">범위 안에서 결과를 뒤집는 변수가 없습니다.</p>`}
        <p class="caption muted" style="margin-top:12px">폐합성수지 순단가 손익분기 ${resinSwitch == null ? "탐색 구간 내 없음" : `${num(resinSwitch)}원/t`} (다른 입력 고정, −100만~500만원/t 탐색).<br>다른 값은 그대로 두고 한 변수만 바꿨을 때 두 안의 비용이 같아지는 지점입니다. 조사 범위 안에서 결과를 뒤집을 수 있는 변수만 보여줍니다.</p>
        <details style="margin-top:8px"><summary>폐목재·수지 사례별 Δ</summary>
          <p class="caption muted">배출원과 비용 포함 범위가 다른 공고 사례입니다.</p>
          <ul>${alternatePrices.map(([label, changes]) => `<li>${label} · ${num(Object.values(changes)[0])}원/t → Δ ${formatCostDifference(compare(q, { ...p, ...changes }).delta, true)}</li>`).join("")}</ul>
        </details></section>
      <section class="card"><h2>몬테카를로 결과</h2>${histChart(histogram(sim.sorted))}
        <div class="row" style="margin-top:12px;justify-content:space-between"><span class="num">P10 ${formatCostDifference(sim.p10)} · P50 ${formatCostDifference(sim.p50)} · P90 ${formatCostDifference(sim.p90)}</span>
        <label class="row no-print caption muted">seed <input class="input sm" style="width:80px" type="number" min="1" data-set="seed" value="${state.seed}"></label></div>
        <p class="caption muted" style="margin-top:8px">범위가 있는 단가 ${vars.length}개를 삼각분포로 뽑아 Δ를 ${num(sim.n)}번 계산했습니다. seed가 같으면 결과가 같습니다.</p></section>
    </div>
    <section class="card"><h2>민감도 (토네이도)</h2>${tornadoChart(torn, delta)}</section>
    ${state.source === "ifc" ? `<section class="card"><h2>3D: 분리 대상과 압쇄 대상</h2>${viewerBox()}</section>` : ""}
    ${q.labor === "quantity" ? `<p class="caption muted"><strong>보드·타일 선철거 공수 가정</strong> · 일괄 압쇄는 보드 ${num(PRESS_FINISH_BASELINE.board * 100)}%, 타일 ${num(PRESS_FINISH_BASELINE.tile * 100)}%, 분별해체는 보드·타일 각각 100%를 적용했습니다. 박지선 외(2023) 표 3·4의 노무 품 비교를 참고한 계산용 가정입니다. 실제 선철거 면적과 별도 반출률은 현장 자료로 확인합니다.</p>` : ""}`;
}

const persons = (s) => s.rows.filter((r) => r.group === "인건비").reduce((a, r) => a + r.qty, 0);

const empty = () => `<section class="card"><p>먼저 <strong>모델</strong> 단계에서 IFC를 올리거나 면적을 넣어 주세요.</p><p style="margin-top:12px"><button class="btn btn-primary" data-tab="model">모델 단계로</button></p></section>`;

function facilityQuotes(row) {
  const fields = row.facilities.map((f, index) => {
    const input = (key, label) => `<label class="field">${label}<input class="input" type="number" min="0" step="any" data-facility="${esc(row.id)}" data-index="${index}" data-key="${key}" value="${f[key] ?? ""}" placeholder="미확인"></label>`;
    return `<fieldset><legend>${esc(f.name)} · ${esc(f.structure)} · ${f.area_m2 == null ? "면적 미기재" : num(f.area_m2, 2) + "㎡"}</legend>
      ${/철골/.test(f.structure) ? input("steelTons", "확인된 철골 중량 (t)") : ""}
      ${input("crushQuote", "압쇄안 순견적 (원)")}${input("selectiveQuote", "분별안 순견적 (원)")}</fieldset>`;
  });
  const total = key => row.facilities.every(f => f[key] != null)
    ? num(row.facilities.reduce((sum, f) => sum + f[key], 0)) + "원"
    : "견적 필요 · " + row.facilities.filter(f => f[key] == null).map(f => esc(f.name)).join(", ");
  return `<section class="card"><h2>${esc(row.name)} 시설별 견적</h2><p>시설별로 절단·인양, 처리·운반과 고재 매각을 모두 반영한 순견적을 입력하세요. 철골 중량은 견적의 근거로 기록합니다.</p>
    <div class="form-grid">${fields.join("")}</div><p>전체 압쇄안 · ${total("crushQuote")}<br>전체 분별안 · ${total("selectiveQuote")}</p></section>`;
}

function validationTab(d) {
  const q = d?.q ?? { ...projectInputs(), fixedComparison: true };
  const sourceCases = state.cases;
  const comparable = comparableCases(sourceCases, q, state.calibrationType);
  const cal = calibrateStructure(sourceCases, q, state.p, state.calibrationType);
  const available = (v, decimal = 1) => v == null ? "–" : num(v, decimal);
  const range = (row) => row.total_days_max == null ? available(row.total_days) : `${num(row.total_days)}~${num(row.total_days_max)}`;
  const error = (v, base) => v == null || !base ? "–" : `${v >= base ? "+" : ""}${num(100 * (v - base) / base, 1)}%`;
  const fields = Object.entries(BENCHMARKS).map(([key, [label, unit]]) => {
    const b = benchmark(comparable, key);
    const digits = unit === "인·일/㎡" ? 5 : unit === "원/일" ? 0 : 2;
    return `<tr><td>${label}</td><td>${unit}</td><td class="r">${b?.count ?? 0}</td><td class="r">${b ? num(b.median, digits) : "–"}</td><td class="r">${b ? `${num(b.min, digits)}~${num(b.max, digits)}` : "–"}</td></tr>`;
  }).join("");
  const cases = sourceCases.map((row) => {
    const actual = row.total_days_max == null ? error(row.prior_days, row.total_days)
      : `${error(row.prior_days, row.total_days_max)} ~ ${error(row.prior_days, row.total_days)}`;
    const modelComparable = row.structure === "rc" && ["above", "full"].includes(row.scope)
      && ["large", "small", "mounted"].includes(row.equipment) && row.area_m2 > 0 && row.floors > 0;
    const activeMixed = row.equipment === "mixed" && q.caseId === row.id && q.equipment === "mixed" && d?.cmp;
    const current = activeMixed ? d.cmp.crush.schedule : modelComparable ? schedule(row, state.p, "crush") : null;
    const period = row.period_length == null ? "원문 기간 미확인" : `${num(row.period_length)}${PERIOD_UNITS[row.period_unit]}${row.period_max ? " 이내" : ""}`;
    const mismatch = current && row.total_days && row.total_days_max == null ? error(current.total, row.total_days) : "";
    const total = current && available(current.total);
    return `<tr><td><strong>${esc(row.name)}</strong><br><small>${esc(row.source)} · ${row.verified ? "원문 대조" : "조원 기록"} · ${row.type === "plan" ? "계획" : "실적"}${row.note ? `<br>${esc(row.note)}` : ""}</small>${row.id === "seodaesin-474-47" ? '<br><button class="btn" data-act="seodaesin">장비별 가동시간 입력</button>' : ""}</td>
      <td>${row.facilities ? row.facilities.map(f => esc(f.name) + " " + (f.area_m2 == null ? "면적 미기재" : num(f.area_m2, 2) + "㎡")).join(" / ") : row.structure === "rc" ? "RC" : "기타"} · ${row.area_m2 == null ? "면적 미확인" : `${num(row.area_m2, 2)}㎡`} · ${row.floors == null ? "층수 미확인" : `${row.floors}층`} · ${SCOPES[row.scope]}</td>
      <td class="r">${period}</td><td class="r">${range(row)} / ${available(row.structure_days)}</td>
      <td class="r">${available(row.prior_days)}${actual === "–" ? "" : ` (${actual})`}</td>
      <td class="r">${total ? `${total}${activeMixed ? " (입력 가동시간)" : row.concrete_m3 == null ? " (면적식)" : ""}${mismatch ? ` · ${mismatch}` : ""}` : row.equipment === "mixed" ? "장비별 가동시간 필요" : row.structure !== "rc" ? "RC 공기식 적용 제외" : "범위·장비·규모 확인 필요"}</td>
      <td class="r">${available(row.prior_crew)} / ${available(row.crew_mean)}</td>
      <td class="r">${available(row.prior_concrete_t, 0)} / ${available(row.concrete_t, 0)}${row.concrete_t && row.prior_concrete_t != null ? ` (${error(row.prior_concrete_t, row.concrete_t)})` : ""}</td></tr>`;
  }).join("");
  return `<section class="card">
      <div class="row no-print">
        <label class="btn btn-primary">검증자료 JSON 가져오기<input type="file" id="validation-file" accept=".json,application/json" hidden></label>
        <button class="btn btn-outline" data-act="validation-export">표본 목록 JSON 내려받기</button>
      </div>
      ${state.caseMessage ? `<p role="status">${esc(state.caseMessage)}</p>` : ""}
      <p class="caption muted">계획서 PDF의 공정표와 물량표를 확인한 후 숫자와 쪽수를 JSON에 입력하세요. 달력일, 주·개월 일정과 작업일은 단위를 구분합니다. 계획값과 완료 현장의 실적은 따로 비교합니다. 파일 입력은 이 브라우저에 저장됩니다.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>현장 · 출처</th><th>대상</th><th>계획서 기간</th><th>전체 / 구조체 작업일</th><th>기존 사이트 (공기 오차)</th><th>현재 압쇄 모델 (일)</th><th>기존 사이트 / 자료 인원 (명)</th><th>기존 사이트 / 자료 폐콘크리트 (t)</th></tr></thead><tbody>${cases}</tbody></table></div>
    </section>
    ${sourceCases.filter(row => row.facilities).map(facilityQuotes).join("")}
    <section class="card">
      <h2>유사 현장으로 구조체 공기 보정</h2>
      <div class="form-grid">
        <label class="field">참조 자료 <select class="select" data-set="calibrationType">${opts({ plan: "예정공정표", actual: "완료 현장 실적" }, state.calibrationType)}</select></label>
        <label class="field">보정 표본에서 제외할 현장 <select class="select" data-set="caseId">
          <option value="">새 현장</option>${sourceCases.map((row) => `<option value="${esc(row.id)}" ${q.caseId === row.id ? "selected" : ""}>${esc(row.name)}</option>`).join("")}
        </select></label>
      </div>
      <p class="caption muted">원문을 대조한 RC 현장 중 해체 범위와 장비 방식이 같고, 면적은 대상의 0.5~2배, 층수는 ±2층인 사례를 씁니다. 구조체 작업일과 부피가 있는 사례 ${MIN_CASES}건 이상에서 한 건씩 빼고 예측해 평균 절대오차를 확인합니다.</p>
      <p>현재 조건 ${num(q.area_m2)}㎡ · 지상 ${q.floors}층 · ${SCOPES[q.scope]} · ${EQUIPMENT[equipmentMode(q)]}<br>유사 사례 ${comparable.length}건 · 구조체 공기 보정용 ${cal.count}건</p>
      ${cal.count >= MIN_CASES ? `<p>평균 절대오차 · 기존 ${num(cal.baseMae, 2)}일 / 교차검증 ${num(cal.cvMae, 2)}일 · 보정계수 ${num(cal.factor, 3)}</p>` : "<p>보정에 필요한 구조체 작업일·부피 자료가 부족합니다.</p>"}
      <button class="btn btn-outline no-print" data-act="calibration-toggle" ${!cal.ready && !state.useCalibration ? "disabled" : ""}>${state.useCalibration ? "보정 해제" : "현재 비교에 보정 적용"}</button>
      ${state.useCalibration && cal.ready ? '<p role="status">현재 비교 계산에 보정계수를 적용합니다.</p>' : ""}
      ${cal.count >= MIN_CASES && !cal.ready ? "<p>교차검증 오차가 감소하지 않아 기존 공기식을 사용합니다.</p>" : ""}
    </section>
    <section class="card"><h2>공수·작업조·장비·간접비 참고값</h2>
      <p class="caption muted">유사 현장에서 확인된 항목만 중앙값과 관측 범위를 표시합니다. 같은 작업 범위와 단위인지 확인한 뒤 단가 탭에 반영할 수 있습니다.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th>단위</th><th class="r">표본 수</th><th class="r">중앙값</th><th class="r">관측 범위</th></tr></thead><tbody>${fields}</tbody></table></div>
    </section>`;
}

/* ---------------- 내보내기 ---------------- */
function summary(d) {
  const { crush, selective, delta, deltaDays } = d.cmp;
  const steelTiming = d.q.steelWork ? steelScheduleBasis(d.cmp) : null;
  sim ||= simulate(d.q, state.p, variables(rates), { n: 5000, seed: state.seed });
  return { revit_sheet_style: "readable-v1",
    comparison_scope: d.comparisonScope,
    comparison_review: d.review,
    included_cost_result: d.includedCostResult,
    schedule_basis: {
      label: "압쇄 " + scheduleBasisLabel(crush.schedule) + " / 분별 " + scheduleBasisLabel(selective.schedule),
      crush: crush.schedule.sources, selective: selective.schedule.sources,
    },
    area_basis: state.areaBasis ?? "field",
    asbestos: { status: d.q.asbestosStatus, plan: d.q.knownAsbestos, estimated_finish_exclusions_m2: d.q.finishAreaExclusions },
    revit_writeback: {
      total_elements: d.classified.length,
      numeric_id_elements: d.classified.filter(element => /^[1-9][0-9]*$/.test(String(element.tag ?? ""))).length,
    },
    source: state.source === "ifc" ? state.fileName : "area", area_m2: state.area, usage: state.usage, site: state.site, labor_method: d.q.labor,
    window_mode: d.q.windowMode ?? null, window_assumption: d.q.windowMode === "both" ? WINDOW_ASSUMPTION : null, window_glass_pd_per_m2: d.q.windowMode ? d.q.glassPdPerM2 ?? state.p.window_frame_pd_per_m2 : null, frame_tons: { aluminum: d.q.alFrameTons ?? null, pvc: d.q.pvcFrameTons ?? null }, input_quantities: streamTons(d.q, state.p).t, rebar_estimated_t: streamTons(d.q, state.p).rebar, project_inputs: { ...projectInputs(), equipment: d.q.equipment, labor: d.q.labor, finishBaseline: d.q.finishBaseline }, estimation_assumptions: Object.fromEntries(estimateAssumptions(d.q, state.p, steelTiming)), finish_areas_m2: d.q.finishAreas, applied_rates: state.p,
    service_salvage: d.cmp.selective.services,
    transport_input: { crush: crush.transportQuote ?? null, selective: selective.transportQuote ?? null },
    transport_applied: { crush: crush.transport, selective: selective.transport },
    transport_quote_won: { crush: crush.transportQuote ?? null, selective: selective.transportQuote ?? null },
    concrete_cut: Object.fromEntries(concreteCutModes.map(([mode]) => [mode, d.cmp[mode].cut])),
    concrete_cut_plan: {
      scope_status: d.q.cutPlanningStatus, candidate_count: d.cutCandidates.length,
      cuts: d.cutPlan.rows, by_scope: d.cutPlan.groupCosts, scenarios: d.cutPlan.scenarios,
    },
    steel_dismantling: {
      input: { common: d.q.cutCommon ?? null, crush: d.q.cutCrush ?? null, selective: d.q.cutSel ?? null },
      applied: steelDismantling(d.q), ...(steelTiming ?? { duration_excluded: false }),
      structural_steel_t: d.q.structuralSteelTons ?? 0, structural_recovery: state.p.rec_structural_steel,
    },
    unpriced_concrete_cut: d.cmp.unpricedCuts,
    partial_transport_quote: d.cmp.partialTransport,
    crush_total_won: Math.round(crush.total), selective_total_won: Math.round(selective.total), delta_won: Math.round(delta),
    indirect_per_day_won: state.p.indirect_per_day, equipment_crew_period: d.q.equipmentCrewPeriod,
    crush_days: +crush.days.toFixed(1), selective_days: +selective.days.toFixed(1), delta_days: +deltaDays.toFixed(1),
    p_selective_cheaper: +sim.pSelective.toFixed(4), simulation_finish_baseline_fixed: d.q.finishBaseline ?? null, seed: state.seed, estimate: true,
    input_issues: [...new Set([...crush.issues, ...selective.issues])],
    ...(state.planExample ? { plan_example: { source: state.plan.source, scope: state.plan.demolition?.scope, cost_note: state.planExample.costNote, asbestos_cost_excluded: state.plan.hazards?.asbestos === true } } : {}),
    concrete_intake_t: { crush: crush.concreteIntake, selective: selective.concreteIntake }, embedded_rebar_t: { crush: crush.embeddedRebar, selective: selective.embeddedRebar },
    concrete_grade_link: null,
    concrete_grade_shares: {
      crush: concreteGrades(state.p, false, d.q.concreteCase, d.q).map(grade => grade.share),
      selective: concreteGrades(state.p, true, d.q.concreteCase, d.q).map(grade => grade.share),
    },
    ...(d.planReference ? { plan_waste_reference: { ...d.planReference, disposalApplied: false, slabScheduleAndEquipmentIncluded: false, asbestosCostIncluded: false } } : {}),
    finish_takeoff: d.q.finishTakeoff ?? null,
    finish_mixed_reallocated_t: d.q.finishMixedReallocated ?? null,
    finish_routes: { crush: crush.finishRoutes, selective: selective.finishRoutes },
    structure_calibration_factor: d.q.structureFactor ?? null, unpriced_disposal: { crush: crush.unpricedDisposal, selective: selective.unpricedDisposal }, recommended: d.recommended, basis: d.basis };
}

function exportElementRows(d, mode = "selective") {
  const result = d.cmp[mode];
  const rows = elementResults(d.classified, state.p, result.mixed.fee, d.q, mode, result);
  const appliedTons = Object.values(streamTons(d.q, state.p).t).reduce((sum, weight) => sum + weight, 0)
    + (d.q.serviceInventory.cable.kg ?? 0) / 1000;
  const reconciled = reconcileElementResults([...rows, ...d.frameAdjustments], appliedTons, result);
  // elementResults는 d.classified 순서를 그대로 따른다. 부재마다 두 조합의 적용 공법을 붙인다.
  const recommended = d.plans.best.plan, manual = d.manualResult ? d.manualPlan : null;
  return reconciled.map((row, index) => {
    const el = index < d.classified.length && d.classified[index].globalId === row.globalId ? d.classified[index] : null;
    if (!el) return row;
    return { ...row, planKey: elementMethod(el, recommended), manualKey: manual ? elementMethod(el, manual) : null };
  });
}

// 보고서 조합 선택(추천 조합 / 내 선택)에 따른 공법 키
const reportManual = d => Boolean(d.manualResult && $("#report-manual")?.checked);
const exportPlanKey = (d, row) => reportManual(d) ? row.manualKey : row.planKey;
const planChip = key => key ? `<span class="plan-chip"><i style="background:${MAP_COLOR[key]}"></i>${esc(MAP_LABEL[key])}</span>` : "–";

function planMethodsSummary(d) {
  const plan = reportManual(d) ? d.manualPlan : d.plans.best.plan;
  const totals = methodTotals(d.classified, plan);
  return {
    scenario: reportManual(d) ? "내 선택" : "추천 조합",
    methods: MAP_KEYS.filter(({ key }) => totals.has(key)).map(({ key, label, color }) => ({
      key, label, color, count: totals.get(key).count, tons: +totals.get(key).tons.toFixed(3),
    })),
  };
}

function exportTab(d) {
  if (!d) return empty();
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  const res = state.source === "ifc" ? exportElementRows(d) : [];
  const count = d.classified.filter(element => /^[1-9][0-9]*$/.test(String(element.tag ?? ""))).length;
  const preview = res.filter(r => r.category !== "adjustment").sort((a, b) => b.revenue - a.revenue).slice(0, 12);
  preview.push(...res.filter(r => r.category === "adjustment"));
  const { crush, selective } = d.cmp;
  const sheet = (result, kind, label) => {
    const delta = result.total - crush.total;
    const recovery = (result.recovery.rate - crush.recovery.rate) * 100;
    const carbon = crush.carbon.net - result.carbon.net;
    const metric = (label, value) => `<div><small>${label}</small><strong>${value}</strong></div>`;
    return `<article class="export-sheet" data-scenario="${kind}">
      <div class="export-sheet-heading"><b>ReClaim</b><span>해체 공법 분석</span></div>
      <p class="caption muted">${esc(state.source === "ifc" ? state.fileName : state.usage)} · ${esc(d.comparisonScope)}</p>
      <h2>부재별 해체 계획<br>분석 결론</h2>
      <div class="export-metrics">
        ${metric("예상 순비용 차이", won(delta))}
        ${metric("고품질 회수율 변화", `${recovery >= 0 ? "+" : "−"}${num(Math.abs(recovery), 1)}%p`)}
        ${metric("예상 탄소 감축량", `${tco2(carbon)} tCO₂`)}
      </div>
      <div class="export-conclusion"><h3>${label} · 일괄 압쇄 대비</h3>
        <p>예상 순비용 ${mil(result.total, 2)}백만원, 고품질 회수율 ${pct(result.recovery.rate)}, 공기 ${num(result.days, 1)}일입니다.</p>
        ${d.review.length ? `<p class="caption muted">현장 자료 확인이 필요한 예상 결과입니다. 세부 사항은 분석 자료에서 확인할 수 있습니다.</p>` : ""}
      </div>
      <p class="caption muted">건물·부재 개요 · 부재별 공법 계획 · 결과 비교</p>
    </article>`;
  };
  return `${scenarioVisibility("export-workbench", "report")}
    <div class="workspace-heading"><div><h1>내보내기</h1><p class="lead">분석 결론을 보고서로 인쇄하거나 결과를 JSON으로 저장합니다.</p></div></div>
    <div class="export-workbench">
      <section class="card workspace-panel export-preview"><h2>결론 미리보기</h2>
        ${sheet(selective, "recommended", "추천 조합")}
        ${d.manualResult ? sheet(d.manualResult, "manual", "내 선택") : ""}
      </section>
      <section class="card workspace-panel export-settings"><h2>출력 설정</h2>
        <div class="export-options no-print">
          <h3>보고서에 사용할 조합</h3>
          ${d.manualResult ? scenarioPicker("report", "보고서 조합") : "<p>추천 조합</p>"}
          <p class="caption muted">인쇄 창에서 ‘PDF로 저장’을 선택하면 보고서를 PDF로 저장할 수 있습니다.</p>
          ${d.manualResult ? `<button class="btn btn-outline" data-scenario="manual" data-act="print-manual">내 선택 보고서 인쇄 · PDF</button>` : ""}
          <button class="btn btn-outline" data-scenario="recommended" data-act="print">보고서 인쇄 · PDF</button>
          <button class="btn btn-outline" data-act="print-detail">상세 보고서 인쇄 · A1</button>
        </div>
        <div class="export-downloads no-print">
          <h3>결과 파일</h3>
          <button class="btn btn-primary" data-act="json">요약 JSON 다운로드 ↓</button>
          <p class="caption muted">${state.source === "ifc" ? `요약 JSON은 추천 조합 기준이고, Revit용 파일과 CSV의 적용 공법은 ${d.manualResult ? "위에서 고른 보고서 조합" : "추천 조합"} 기준입니다.` : "JSON은 추천 조합 기준으로 저장됩니다."}</p>
          ${state.source === "ifc" ? `<button class="btn btn-outline" data-act="revit">Revit용 결과 다운로드</button>
          <button class="btn btn-outline" data-act="csv">부재별 결과 CSV</button>` : ""}
        </div>
      </section>
    </div>
    <details class="card workspace-panel"><summary>요약 JSON 보기</summary><pre class="mono" style="margin-top:12px;white-space:pre-wrap">${esc(JSON.stringify(summary(d), null, 2))}</pre></details>
    ${state.source === "ifc" ? `<section class="card workspace-panel"><h2>Revit에 결과 넣기</h2>
      <p>숫자형 Revit ID가 담긴 부재 ${num(count)}개 / ${num(d.classified.length)}개. ${count === 0 ? "원본 Revit 모델의 부재 ID를 포함한 IFC를 사용해야 부재 속성을 기록할 수 있습니다." : "실제 기록 가부는 Revit에서 원본 부재와 대조합니다."}</p>
      <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
        <li><strong>Revit용 결과 다운로드</strong>로 부재별 결과, 순비용 요약, 공법별 비용 구성 그래프가 담긴 파일을 받습니다.</li>
        <li>Revit에서 원본 모델을 열고, 저장소의 <span class="mono">revit/ReClaim_SharedParams.txt</span>를 공유 매개변수 파일로 지정합니다.</li>
        <li>pyRevit으로 <span class="mono">revit/write_results.py</span>를 실행해 내려받은 <span class="mono">.reclaim.json</span> 파일을 고릅니다. 부재마다 <span class="mono">RC_Waste, RC_Method, RC_Tons, RC_DisposalCost, RC_Revenue</span>가 기록됩니다. 예전에 공유 매개변수 파일을 복사해 두었다면 저장소의 최신 파일로 바꾸세요.</li>
        <li>부재마다 <span class="mono">RC_PlanMethod</span>(적용 공법)도 기록되고, 아래 지도와 같은 색으로 <b>RC-04 부재별 해체 공법</b> 시트(3D 뷰 + 범례)와 레벨별 평면도 <span class="mono">ReClaim 공법 - 레벨 평면</span>이 만들어집니다. 뷰의 가시성/그래픽(VG) → 필터 탭에서 공법별로 끄고 켤 수 있습니다.</li>
        <li>.rvt로 저장합니다.</li>
      </ol></section>
      ${methodMapSection(d)}
      <section class="card workspace-panel"><h2>부재별 결과 미리보기 <span class="caption muted">(${num(d.classified.length)}개 중 최대 12개)</span></h2>
      <p class="caption muted"><b>적용 공법</b>은 위 지도와 같은 ${d.manualResult ? "보고서 조합(추천 조합 / 내 선택)" : "추천 조합"} 기준이고, 처리비·매각수익은 전면 분별 기준입니다. CSV에는 수동 물량 변경과 처리비·매각수익 정산 차이를 조정 행으로 기록합니다. 톤 합계를 낼 때는 ‘제외’ 행을 빼세요.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Revit ID</th><th>부재</th><th>층</th><th>성상</th><th>적용 공법</th><th>전면 분별 시 처리</th><th class="r">톤</th><th class="r">처리비 (원)</th><th class="r">매각수익 (원)</th></tr></thead><tbody>
      ${preview.map((r) => `<tr><td class="mono">${esc(r.tag || r.globalId)}</td><td>${CATEGORY_LABEL[r.category] ?? "합계 조정"}</td><td>${r.floor}</td><td>${STREAM_LABEL[r.stream] ?? "–"}</td><td><span class="plan-rec">${planChip(r.planKey)}</span>${d.manualResult ? `<span class="plan-man">${planChip(r.manualKey)}</span>` : ""}</td><td>${r.method}</td><td class="r">${num(r.tons, 3)}</td><td class="r">${num(r.disposal)}</td><td class="r">${num(r.revenue)}</td></tr>`).join("")}
      </tbody></table></div></section>` : ""}
    <div class="disclaimer"><div>프로젝트 기본값을 적용한 비교 결과입니다. 현장 견적과 반출 기록이 있으면 해당 값을 입력해 다시 계산할 수 있습니다.</div></div>`;
}

/* ---------------- 부재별 공법 지도 (내보내기) ---------------- */
const mapPlanOf = d => d.manualResult && $("#report-manual")?.checked ? d.manualPlan : d.plans.best.plan;
const mapScenarioLabel = d => d.manualResult && $("#report-manual")?.checked ? "내 선택" : "추천 조합";

function methodMapLegend(d, plan) {
  const totals = methodTotals(d.classified, plan);
  return MAP_KEYS.filter(({ key }) => totals.has(key)).map(({ key, label, color }) => {
    const { count, tons } = totals.get(key);
    const off = mapState.hidden.has(key);
    return `<button type="button" class="map-key${off ? " off" : ""}" data-act="map-key" data-key="${key}" aria-pressed="${!off}" title="눌러서 ${off ? "다시 보이기" : "숨기기"}">
      <i style="background:${color}"></i><b>${esc(label)}</b><small>${num(count)}개 · ${num(tons, 1)} t</small></button>`;
  }).join("");
}

function methodMapPlan(d, plan) {
  const levels = mapLevels(d.classified, state.model?.storeys);
  if (!levels.length) return { floors: "", plan: '<p class="ifc-preview-empty">IFC에서 층 정보를 찾지 못해 평면도를 그릴 수 없습니다.</p>' };
  if (!levels.some(level => level.key === mapState.floor)) mapState.floor = levels[0].key;
  const methods = methodById(d.classified, plan);
  const bounds = planBounds(state.model.meshes, new Set(methods.keys()));
  const drawn = floorPlanSvg({
    meshes: state.model.meshes, classified: d.classified, floorKey: mapState.floor, methods, bounds, hidden: mapState.hidden,
    title: el => `${CATEGORY_LABEL[el.category] ?? el.category} ${el.name ?? ""}`.trim(),
  });
  const floors = levels.map(level => `<button type="button" class="btn btn-sm ${level.key === mapState.floor ? "btn-secondary" : "btn-outline"}" data-act="map-floor" data-key="${esc(level.key)}" aria-pressed="${level.key === mapState.floor}">${esc(level.label)}</button>`).join("");
  return {
    floors,
    plan: drawn?.count ? drawn.svg : '<p class="ifc-preview-empty">이 층에 표시할 부재가 없습니다.</p>',
  };
}

function methodMapSection(d) {
  if (state.source !== "ifc" || !state.model?.meshes?.length) return "";
  const plan = mapPlanOf(d);
  const { floors, plan: planSvg } = methodMapPlan(d, plan);
  return `<section class="card workspace-panel method-map" id="method-map">
    <div class="method-map-head"><h2>부재별 해체 공법 지도</h2>
      <p class="caption muted"><b data-map-scenario>${mapScenarioLabel(d)}</b> 기준으로 부재마다 적용되는 공법을 색으로 표시합니다. 범례를 누르면 그 공법을 숨기거나 다시 보입니다.</p></div>
    <div class="map-legend" id="map-legend">${methodMapLegend(d, plan)}</div>
    <div class="method-map-views">
      <figure class="method-map-3d"><figcaption>입체 모델 <small>끌어서 돌리고 휠로 확대</small></figcaption>
        <div class="viewer method-viewer" id="method-viewer"><div class="pick" id="method-pick">부재를 누르면 적용 공법이 나옵니다.</div></div></figure>
      <figure class="method-map-plan"><figcaption>층별 평면도 <small>위에서 내려다본 모습</small></figcaption>
        <div class="map-floors no-print" id="map-floors">${floors}</div>
        <div class="map-plan" id="map-plan">${planSvg}</div></figure>
    </div>
  </section>`;
}

function mapColorOf(methods) {
  return id => {
    const key = methods.get(id);
    if (!key || mapState.hidden.has(key)) return null;
    if (key === "together") return [MAP_COLOR.together, 0.28];
    if (key === "opening") return [MAP_COLOR.opening, 0.7];
    return MAP_COLOR[key];
  };
}

function updateMethodMap() {
  const d = mapState.d;
  if (!d || !$("#method-map")) return;
  const plan = mapPlanOf(d);
  $("#map-legend").innerHTML = methodMapLegend(d, plan);
  const { floors, plan: planSvg } = methodMapPlan(d, plan);
  $("#map-floors").innerHTML = floors;
  $("#map-plan").innerHTML = planSvg;
  $("[data-map-scenario]").textContent = mapScenarioLabel(d);
  mapViewer?.recolor(mapColorOf(methodById(d.classified, plan)));
}

async function mountMethodMap(d) {
  mapViewer?.dispose(); mapViewer = null;
  mapState.d = d;
  const box = $("#method-viewer");
  if (!box || !d || !state.model) return;
  const byId = new Map(d.classified.map(e => [e.expressID, e]));
  try {
    const { createViewer } = await import("./viewer3d.js?v=methodmap-20261204");
    if (!box.isConnected) return;
    const pick = box.querySelector("#method-pick");
    mapViewer = createViewer(box, state.model, mapColorOf(methodById(d.classified, mapPlanOf(d))), id => {
      const e = byId.get(id);
      const key = e && methodById([e], mapPlanOf(d)).get(id);
      pick.innerHTML = e ? `<strong style="color:${MAP_COLOR[key]}">● ${esc(MAP_LABEL[key] ?? "–")}</strong> · ${esc(CATEGORY_LABEL[e.category] ?? e.category)} ${esc(e.name)} · ${e.floor}층 · ${num(e.tons, 3)} t` : "부재를 누르면 적용 공법이 나옵니다.";
    }, { keepHidden: true });
  } catch {
    if (box.isConnected) box.querySelector("#method-pick").textContent = "3D 모델을 표시하지 못했습니다. 아래 평면도와 표는 사용할 수 있습니다.";
  }
}

async function revitCostChart(d) {
  const scenarios = [
    { ...d.cmp.crush, name: "일괄 압쇄" },
    { ...d.cmp.selective, name: "전면 분별" },
  ];
  const theme = getComputedStyle(document.documentElement);
  const color = value => theme.getPropertyValue(value.slice(4, -1)).trim() || "#607080";
  const svg = stackedBars(scenarios).split("</svg>")[0]
    .replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="140" ')
    .replace(/var\(--s\d+\)/g, color)
    .replace("><rect", '><style>text{font:13px sans-serif;fill:#17263a}.c-value{font-weight:bold}.c-note{font-size:11px}.c-axis{stroke:#768498}</style><rect') + "</svg>";
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: 1520, height: 348 });
    const ctx = canvas.getContext("2d");
    ctx.scale(2, 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 760, 174);
    ctx.drawImage(image, 0, 0, 760, 140);
    ctx.font = "13px sans-serif";
    const labels = [...COST_PARTS.map(([, label, fill]) => [label, fill]), ["매각수익 (비용에서 뺌)", REVENUE_COLOR]];
    labels.forEach(([label, fill], index) => {
      const x = 12 + index * 108;
      ctx.fillStyle = color(fill);
      ctx.fillRect(x, 150, 13, 13);
      ctx.fillStyle = "#17263a";
      ctx.fillText(label, x + 19, 161);
    });
    return canvas.toDataURL("image/png").split(",")[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 부재에 연결할 수 없는 보정분 (원단위 보충, 수동 보정, 합계 정산). 부재별 소계 + 미귀속분 = 건물 전체.
function unattributedCosts(d) {
  return Object.fromEntries(["selective", "crush"].map((mode) => {
    const rows = exportElementRows(d, mode).filter((r) => r.category === "adjustment");
    return [mode, { disposal: Math.round(rows.reduce((s, r) => s + r.disposal, 0)), revenue: Math.round(rows.reduce((s, r) => s + r.revenue, 0)) }];
  }));
}

// 보고서 인쇄: Revit RC-01~03과 같은 구성의 시트를 만들어 인쇄 창을 연다.
async function printReport(d) {
  const byGlobalId = new Map(d.classified.map((e) => [e.globalId, e]));
  const named = (rows) => rows.filter((r) => r.category !== "adjustment").map((r) => ({
    ...r,
    categoryLabel: CATEGORY_LABEL[r.category] ?? r.category,
    typeName: byGlobalId.get(r.globalId)?.name ?? "",
    streamLabel: STREAM_LABEL[r.stream] ?? r.stream,
  }));
  const elements = state.source === "ifc" ? named(exportElementRows(d)) : [];
  const crushElements = state.source === "ifc" ? named(exportElementRows(d, "crush")) : [];
  const [chartPng, modelPng] = await Promise.all([
    revitCostChart(d).catch(() => null),
    modelSnapshot(d).catch(() => null),
  ]);
  const report = $("#print-report") ?? document.body.appendChild(Object.assign(document.createElement("div"), { id: "print-report" }));
  report.innerHTML = reportHtml({
    summary: summary(d), elements, crushElements, unattributed: state.source === "ifc" ? unattributedCosts(d) : null, chartPng, modelPng,
    costs: Object.fromEntries(["selective", "crush"].map((key) => [key, { disposal: d.cmp[key].disposal, revenue: d.cmp[key].revenue }])),
    logo: "assets/img/title-logo.jpg", url: location.origin + location.pathname, stamp: kstStamp(),
  });
  await Promise.all([...report.querySelectorAll("img")].map((img) => img.decode().catch(() => {})));
  report.classList.add("rp-measure");
  fitSchedules(report);
  report.classList.remove("rp-measure");
  document.body.classList.add("rp-printing");
  const done = () => { document.body.classList.remove("rp-printing"); report.innerHTML = ""; };
  window.addEventListener("afterprint", done, { once: true });
  window.print();
}

// 보고서용 3D 그림: 분별 대상은 초록, 압쇄 대상은 회색으로 화면 밖에서 한 번 그린다.
async function modelSnapshot(d) {
  if (!state.model) return null;
  const byId = new Map(d.classified.map((e) => [e.expressID, e]));
  const color = (id) => { const e = byId.get(id); if (!e || e.stream === "excluded") return null; return SEPARATED.has(e.stream) ? METHOD_COLOR.분별 : METHOD_COLOR.압쇄; };
  const box = Object.assign(document.createElement("div"), { style: "position:fixed;left:-10000px;top:0;width:1600px;height:1000px" });
  document.body.append(box);
  const { createViewer } = await import("./viewer3d.js?v=methodmap-20261204");
  const view = createViewer(box, state.model, color, null, { width: 1600, height: 1000, animate: false, grid: false });
  try { return view.snapshot(); } finally { view.dispose(); box.remove(); }
}

function download(name, text, type) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function printConclusion(d, manual) {
  const kind = manual ? "manual" : "recommended";
  const preview = $(`.export-sheet[data-scenario="${kind}"]`);
  if (!preview) return;
  const plan = manual ? d.manualPlan : d.plans.best.plan;
  const methods = [
    ...STRUCT_GROUPS.map(({ key, label }) => [label, structMethodLabel(plan.structure[key])]),
    ...(manual ? manualFloorOverrides(d) : []),
    ...PLAN_GROUPS.map(({ key, label, on, off }) => [label, plan[key] ? on : off]),
  ];
  const report = $("#print-report") ?? document.body.appendChild(Object.assign(document.createElement("div"), { id: "print-report" }));
  const sheet = preview.cloneNode(true);
  sheet.classList.add("print-conclusion");
  const detail = document.createElement("section");
  detail.innerHTML = `<h3>부재별 공법</h3><table><thead><tr><th scope="col">부재 그룹</th><th scope="col">적용 공법</th></tr></thead><tbody>${methods.map(([label, method]) =>
    `<tr><th scope="row">${esc(label)}</th><td>${esc(method)}</td></tr>`).join("")}</tbody></table>`;
  sheet.append(detail);
  report.replaceChildren(sheet);
  document.body.classList.add("rp-printing");
  window.addEventListener("afterprint", () => {
    document.body.classList.remove("rp-printing");
    report.replaceChildren();
  }, { once: true });
  window.print();
}

/* ---------------- 그리기와 이벤트 ---------------- */
const HEAD = {
  model: ["건물·부재", "IFC 모델을 불러와 분석할 부재를 확인합니다."],
  rates: ["단가", "노임, 품, 처리비, 매각가, 회수율입니다. 모든 값에 출처와 기준 연도를 표시합니다."],
  methods: ["부재별 공법", "부재를 골라 적용할 공법과 예상 결과를 확인합니다."],
  compare: ["결과 비교", "일괄 압쇄와 내 선택을 기준으로 추천 조합을 비교합니다."],
  insight: ["데이터 인사이트", "조합 전체와 단가 불확실성을 돌려 탄소 감축 비용, 결정의 강건성, 먼저 모아야 할 데이터를 찾습니다."],
  impact: ["환경 효과", "조합별 탄소 감축량과 자재 회수율을 확인합니다."],
  evidence: ["이 결론은 얼마나 믿을 만한가", "추천 조합과 일괄 압쇄의 비용 구성, 결론을 뒤집는 단가, 단가 변동 시뮬레이션과 상세 내역입니다."],
  validation: ["해체계획서 검증·보정", "계획 공기와 사이트 계산을 비교하고, 유사한 현장 자료로 구조체 공기를 보정합니다."],
  export: ["내보내기", "부재별 결과와 비교 요약을 한 파일로 내보내 Revit 모델에 기록합니다."],
};

function render() {
  const d = derive();
  if (state.manualFloor && !d?.structureSegments.some(row => row.floor === state.manualFloor && row.group === state.manualGroup)) {
    state.manualFloor = "";
  }
  const current = k => k === state.tab ? 'aria-current="step"' : "";
  $("#tabs").innerHTML = TABS.map(([k, label], i) => `<button data-tab="${k}" ${current(k)}><span aria-hidden="true">0${i + 1}</span>${label}</button>`).join("");
  $("#analysis-tabs").innerHTML = ANALYSIS_TABS.map(([k, label]) => `<button data-tab="${k}" ${current(k)}>${label}</button>`).join("");
  $("#analysis-menu").classList.toggle("is-current", ANALYSIS_TABS.some(([k]) => k === state.tab));
  const project = $("#project-label");
  project.hidden = !state.source;
  project.textContent = state.source === "ifc" ? state.fileName : state.usage;
  project.title = project.textContent;
  const wasOpen = $("#site-details")?.open;
  const settlementOpen = $("#finish-settlement")?.open;
  const body = { validation: validationTab, model: modelTab, rates: ratesTab, methods: methodsTab, compare: optimizeTab, impact: impactTab, insight: insightTab, evidence: evidenceTab, export: exportTab }[state.tab](d);
  const [title, intro] = HEAD[state.tab];
  const displayTitle = { model: "MODEL INDEX", methods: "METHOD SELECT" }[state.tab];
  const hasBodyHeading = ["compare", "impact", "export"].includes(state.tab) && /<h1[\s>]/.test(body);
  const heading = displayTitle
    ? `<div class="workspace-heading"><div><p class="workspace-label">${title}</p><h1 class="workspace-display">${displayTitle}</h1></div><p>${intro}</p></div>`
    : `<div class="workspace-heading"><div><h1>${title}</h1><p>${intro}</p></div></div>`;
  const content = $("#content");
  content.dataset.screen = state.tab;
  content.innerHTML = (hasBodyHeading ? "" : heading) + body;
  if (settlementOpen && $("#finish-settlement")) $("#finish-settlement").open = true;
  if (wasOpen && $("#site-details")) $("#site-details").open = true;
  if (d) mountViewer(d);
  else { viewer?.dispose(); viewer = null; }
  mountMethodMap(d);
}

document.addEventListener("click", async (e) => {
  const menu = $("#analysis-menu");
  if (menu.open && !menu.contains(e.target)) menu.open = false;
  const t = e.target.closest("[data-tab],[data-act],[data-color]");
  if (!t) return;
  if (t.dataset.tab) {
    state.tab = t.dataset.tab;
    if (state.tab === "compare" && t.dataset.resultFocus === "manual") {
      state.resultFocus = "manual";
      state.impactFocus = "manual";
    }
    if (state.tab === "impact" && t.dataset.impactFocus) state.impactFocus = t.dataset.impactFocus;
    if (state.tab === "evidence") state.colorMode = "method";
    $("#analysis-menu").open = false;
    window.scrollTo(0, 0);
    render();
    if (t.closest(".site-header")) {
      const active = $("#tabs [aria-current]") ?? $("#analysis-menu summary");
      active.focus({ preventScroll: true });
    }
    return;
  }
  if (t.dataset.color) { state.colorMode = t.dataset.color; return render(); }
  if (t.dataset.act === "map-floor") { mapState.floor = t.dataset.key; return updateMethodMap(); }
  if (t.dataset.act === "map-key") {
    const key = t.dataset.key;
    if (mapState.hidden.has(key)) mapState.hidden.delete(key); else mapState.hidden.add(key);
    return updateMethodMap();
  }
  const act = t.dataset.act, d = derive();
  if (act === "manual-group") {
    const group = t.dataset.key;
    if (!d?.plans || ![...STRUCT_GROUPS, ...PLAN_GROUPS].some(({ key }) => key === group)) return;
    state.manualGroup = group;
    if (!d.structureSegments.some(row => row.floor === state.manualFloor && row.group === group)) state.manualFloor = "";
    render();
    $(`[data-act="manual-group"][data-key="${group}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (act === "scope-settings" || act === "cut-settings") {
    state.tab = "model"; render();
    const target = $(act === "cut-settings" ? "#concrete-cut" : "#site-details");
    if (target) {
      if (act === "scope-settings") target.open = true;
      target.scrollIntoView({ block: "start" });
    }
    return;
  }
  if (act === "cut-add" || act === "cut-add-candidate" || act === "cut-remove") {
    const rows = state.cutRows ?? [];
    if (act === "cut-remove") state.cutRows = rows.filter(row => row.id !== t.dataset.cutId);
    else {
      const candidate = act === "cut-add-candidate"
        ? d?.cutCandidates.find(item => String(item.id) === $("#cut-candidate")?.value) : null;
      if (act === "cut-add-candidate" && !candidate) {
        $("#cut-candidate")?.focus();
        return;
      }
      let index = rows.length + 1;
      while (rows.some(row => row.id === String(index))) index++;
      const measure = ["beam", "column"].includes(candidate?.category) ? "section" : ["slab", "wall", "roof"].includes(candidate?.category) ? "line" : "area";
      state.cutRows = [...rows, { id: String(index), candidateId: candidate?.id, label: "", method: "both", tool: "", measure, count: 1 }];
    }
    state.cutScopeChecked = false;
    sim = null; save(); render();
    if (act !== "cut-remove") $('[data-cut-row="' + state.cutRows.at(-1).id + '"][data-cut-field="label"]')?.focus();
    return;
  }
  if (act === "confirm-area" && state.source === "ifc") {
    state.areaConfirmed = true;
    sim = null;
    return render();
  }
  if (act === "apply-work-reference") {
    const reference = workReference();
    for (const [mode, , suffix] of concreteCutModes) for (const field of Object.keys(workScheduleFields)) {
      const value = reference?.[mode]?.[field];
      if (Number.isFinite(value) && value >= 0) state[workKey(field, suffix)] = value;
    }
    sim = null; save(); return render();
  }
  if (act === "sample") return loadIfc(await (await fetch("assets/data/sample.ifc")).arrayBuffer(), "sample.ifc (예시 5층 공동주택)");
  if (act === "plan-sample") return loadPlan(await json("plans/example.json"), "계획서 예시");
  if (act === "area" || act === "seodaesin") {
    ++loadVersion;
    Object.assign(state, Object.fromEntries(caseFields.map(key => [key, undefined])), defaultSiteInputs, {
      source: "area", plan: null, planExample: null, model: null, uploadedPlanScope: null, reference: null, areaBasis: "field", areaConfirmed: true, elements: [], overrides: {}, fileKey: null, manualPlan: null, manualGroup: "slab", manualFloor: "", resultFocus: "manual", impactFocus: "balance",
      planNotes: [], needsMountedProduction: false, area: 2400, floors: 5, usage: "공동주택", labor: "quantity",
      supplement: false, seed: 1, caseId: "", useCalibration: false, calibrationType: "plan",
      error: "", formError: "", busy: "", p: personalRates,
    });
    if (act === "seodaesin") {
      Object.assign(state, { area: 340.5, floors: 2, scope: "above", equipment: "mixed", usage: "비주거 RC", caseId: "seodaesin-474-47", tab: "model" });
    }
    sim = null; render();
    if (act === "seodaesin") $("#site-details").open = true;
    return;
  }
  if (act === "validation-export") return download("reclaim-validation.json", JSON.stringify({ schema: VALIDATION_SCHEMA, cases: state.cases }, null, 2), "application/json");
  if (act === "calibration-toggle") {
    state.useCalibration = !state.useCalibration;
    sim = null; return render();
  }
  if (act === "result-focus") {
    const key = t.dataset.v;
    if (key !== "manual" && !Object.hasOwn(OBJECTIVES, key)) return;
    state.resultFocus = key;
    state.impactFocus = key;
    if (key !== "manual" && key !== state.objective) {
      state.objective = key;
      sim = null;
    }
    render();
    $(`[data-act="result-focus"][data-v="${key}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (act === "sort-scope") {
    if (!Object.hasOwn(SORT_SCOPES, t.dataset.v) || state.sortScope === t.dataset.v) return;
    state.sortScope = t.dataset.v; sim = null; save(); return render();
  }
  if (act === "reset") { state.p = { ...defaults }; sim = null; save(); return render(); }
  if (["csv", "json", "revit"].includes(act) && !d?.cmp) return;
  if (act === "revit" && state.source === "ifc") {
    const projectSummary = summary(d);
    const name = (state.fileName || "reclaim").replace(/\.ifc$/i, "").replace(/[<>:"/\\|?*]/g, "_");
    const crushRows = exportElementRows(d, "crush");
    const elements = exportElementRows(d).map((r, index) => {
      const crush = r.category === "adjustment" ? null : crushRows[index];
      return {
        GlobalId: r.globalId,
        ElementId: String(r.tag ?? ""),
        Category: r.category,
        RC_Waste: r.stream,
        RC_Method: r.method,
        ...(r.category !== "adjustment" && exportPlanKey(d, r) ? { RC_PlanMethod: MAP_LABEL[exportPlanKey(d, r)] } : {}),
        RC_Tons: +r.tons.toFixed(4),
        RC_DisposalCost: Math.round(r.disposal),
        RC_Revenue: Math.round(r.revenue),
        ...(crush ? { RC_CrushMethod: crush.method, RC_CrushDisposalCost: Math.round(crush.disposal), RC_CrushRevenue: Math.round(crush.revenue) } : {}),
      };
    });
    const costChart = await revitCostChart(d).catch(() => null);
    return download(name + ".reclaim.json", JSON.stringify({
      schema: "reclaim-revit-v1", summary: projectSummary, elements, cost_chart_png: costChart,
      plan_methods: planMethodsSummary(d),
      unattributed: unattributedCosts(d),
      scenario_costs: Object.fromEntries(["selective", "crush"].map(key => [key, {
        disposal: Math.round(d.cmp[key].disposal),
        revenue: Math.round(d.cmp[key].revenue),
      }])),
    }, null, 2), "application/json");
  }
  if (act === "csv") {
    const rows = exportElementRows(d);
    const lines = toCsv(rows).trimEnd().split("\n");
    const csv = [lines[0] + ",RC_PlanMethod", ...lines.slice(1).map((line, i) => line + "," + (MAP_LABEL[exportPlanKey(d, rows[i])] ?? ""))].join("\n") + "\n";
    return download("reclaim_elements.csv", "\ufeff" + csv, "text/csv");
  }
  if (act === "json") return download("reclaim_summary.json", JSON.stringify(summary(d), null, 2), "application/json");
  if (act === "print-detail" && d?.cmp) return printReport(d);
  if ((act === "print" || act === "print-manual") && d?.cmp) return printConclusion(d, act === "print-manual");
});

document.addEventListener("keydown", e => {
  const menu = $("#analysis-menu");
  if (e.key === "Escape" && menu.open) {
    menu.open = false;
    menu.querySelector("summary").focus();
  }
});

document.addEventListener("change", async (e) => {
  const t = e.target;
  if (t.name === "report") { updateMethodMap(); return; }
  if (t.name === "impact") {
    if (t.value === "manual" || Object.hasOwn(OBJECTIVES, t.value)) state.impactFocus = t.value;
    return;
  }
  if (t.name === "manual-floor") {
    const d = derive();
    if (!d?.manualPlan || (t.value && !d.structureSegments.some(row => row.floor === t.value && row.group === state.manualGroup))) return;
    state.manualFloor = t.value;
    render();
    $('[name="manual-floor"]')?.focus({ preventScroll: true });
    return;
  }
  if (t.name === "manual-method") {
    const d = derive();
    if (!d?.manualPlan) return;
    const key = state.manualGroup;
    const method = t.value;
    const floor = state.manualFloor;
    if (!manualMethodVariants(d, key, floor).has(method)) return;
    state.manualPlan = manualPlanWithMethod(d, key, floor, method);
    render();
    $('input[name="manual-method"]:checked')?.focus({ preventScroll: true });
    return;
  }
  if (t.id === "file" && t.files[0]) return loadIfc(await t.files[0].arrayBuffer(), t.files[0].name);
  if (t.id === "plancase" && t.value) {
    const example = kalisCases.find(c => c.file === t.value);
    if (!example) return;
    try { return loadPlan(await json(example.file + "?v=scope-height-20261123"), `${example.label} (국토안전관리원 사례)`, example); }
    catch (e) { state.error = `사례 데이터를 읽지 못했습니다: ${e.message}`; return render(); }
  }
  if (t.dataset.facility) {
    const row = state.cases.find(item => item.id === t.dataset.facility);
    const facility = row?.facilities?.[Number(t.dataset.index)];
    if (!facility || !["crushQuote", "selectiveQuote", "steelTons"].includes(t.dataset.key)) return;
    if (!t.validity.valid) return render();
    if (t.value === "") delete facility[t.dataset.key];
    else facility[t.dataset.key] = Number(t.value);
    localCases.set(row.id, row);
    try { store.setItem("rc.validation", JSON.stringify({ schema: VALIDATION_SCHEMA, revision: 2, cases: [...localCases.values()] })); }
    catch { state.caseMessage = "현재 세션에 반영했습니다. 검증자료 JSON을 내려받아 보관하세요."; }
    return render();
  }
  if (t.id === "scope-plan" && t.files[0] && uploadedIfc()) {
    const version = loadVersion;
    try {
      const plan = JSON.parse(await t.files[0].text());
      if (plan.schema !== "reclaim-plan/1" || !plan.building) throw new Error("reclaim-plan/1 건물 정보가 필요합니다.");
      const { planConditions } = await import("./plan.js?v=scope-height-20261123");
      if (version !== loadVersion || !uploadedIfc()) return;
      const conditions = planConditions(plan, { sites: SITES, equipments: EQUIPMENT });
      const reference = referenceFor(plan, null, conditions);
      state.reference = reference;
      if (reference.basementCapOwner != null && reference.basementCapOwner !== state.basementCapOwner) {
        state.basementCapOwner = reference.basementCapOwner;
        state.cutScopeChecked = false;
      }
      if (reference.scope !== "unknown" && state.scope !== reference.scope) {
        state.scope = reference.scope;
        state.cutScopeChecked = false;
      }
      const planArea = planAreaFor(plan, state.scope, reference.scope);
      const modeled = modelAreaFor(state.model, state.scope);
      if (planArea || modeled.area > 0) state.area = planArea || Math.round(modeled.area * 100) / 100;
      state.areaBasis = planArea ? "plan" : modeled.basis;
      state.areaConfirmed = Boolean(planArea);
      state.scopeConfirmed = false;
      const floors = plan.building.floors_above;
      state.floors = state.scope === "below" ? 0 : Number.isInteger(floors) && floors >= 0 ? floors : state.model.aboveFloors ?? state.floors;
      state.asbestosStatus = plan.hazards?.asbestos === true ? "present" : plan.hazards?.asbestos === false ? "clear" : "unknown";
      state.error = "";
    } catch (error) {
      if (version !== loadVersion) return;
      state.error = "계획서 연결 실패 · " + error.message;
    }
    sim = null; return render();
  }
  if (t.id === "planfile" && t.files[0]) {
    try { return loadPlan(JSON.parse(await t.files[0].text()), t.files[0].name); }
    catch (e) { state.error = `JSON을 읽지 못했습니다: ${e.message}`; return render(); }
  }
  if (t.id === "validation-file" && t.files[0]) {
    try {
      const imported = validationCases(JSON.parse(await t.files[0].text()));
      for (const row of imported) localCases.set(row.id, row);
      state.cases = allCases();
      try {
        store.setItem("rc.validation", JSON.stringify({ schema: VALIDATION_SCHEMA, revision: 2, cases: [...localCases.values()] }));
        state.caseMessage = `${imported.length}건을 반영했습니다. 같은 ID는 새 자료로 갱신했습니다.`;
      } catch { state.caseMessage = "현재 세션에 반영했습니다. 유지하려면 검증자료 JSON을 내려받으세요."; }
    } catch (err) { state.caseMessage = err.message; }
    sim = null; save(); return render();
  }
  state.formError = "";
  if (t.dataset.cutRow && t.dataset.cutField) {
    if (!t.validity.valid) return render();
    const value = t.type === "number" ? (t.value === "" ? undefined : Number(t.value)) : t.value;
    if (t.type === "number" && value != null && (!Number.isFinite(value) || value < 0)) return render();
    const row = state.cutRows?.find(entry => entry.id === t.dataset.cutRow);
    if (!row || row[t.dataset.cutField] === value) return;
    state.cutRows = state.cutRows.map(entry => entry === row ? { ...entry, [t.dataset.cutField]: value } : entry);
    state.cutScopeChecked = false;
    sim = null; save(); return render();
  }
  if (t.dataset.p) {
    const key = t.dataset.p, meta = rates.params[key], v = Number(t.value);
    if (meta.optional && !t.value) state.p[key] = -1;
    else if (!meta.locked && t.value && validRate(key, v)) state.p[key] = v;
    else return render();
  }
  else if (t.dataset.set === "estimateServiceArea") state.estimateServiceArea = t.checked;
  else if (t.dataset.set === "cutScopeChecked" || /^cutReference(Common|Crush|Sel)$/.test(t.dataset.set)) state[t.dataset.set] = t.checked;
  else if (/^cutLift(Common|Crush|Sel)$/.test(t.dataset.set)) state[t.dataset.set] = t.value;
  else if (["scopeConfirmed", "basementCapOwner", "includeFoundation"].includes(t.dataset.set)) {
    state[t.dataset.set] = t.dataset.set === "basementCapOwner" ? t.value : t.checked;
    if (t.dataset.set !== "scopeConfirmed") {
      state.scopeConfirmed = false;
      state.cutScopeChecked = false;
    }
  }
  else if (t.dataset.set === "asbestosStatus") state.asbestosStatus = t.value;
  else if (t.dataset.set === "supplement") state.supplement = t.checked;
  else if (t.dataset.set === "blastAllowed") state.blastAllowed = t.checked;
  else if (t.dataset.set === "caseId") state.caseId = t.value;
  else if (t.dataset.set === "calibrationType") state.calibrationType = t.value;
  else if (t.dataset.set === "scope" && state.model) {
    state.scope = t.value;
    state.scopeConfirmed = false;
    state.cutScopeChecked = false;
    const reference = state.reference;
    const planArea = planAreaFor(reference?.plan, state.scope, reference?.scope);
    const modeled = modelAreaFor(state.model, state.scope);
    state.areaConfirmed = Boolean(planArea);
    state.areaBasis = planArea ? "plan" : modeled.basis;
    state.area = planArea || Math.round((modeled.area || state.model.gross.area) * 100) / 100;
    state.floors = state.scope === "below" ? 0 : state.model.aboveFloors ?? state.model.floors;
  }
  else if (["usage", "site", "labor", "equipment", "scope", "structure", "scaffold", "equipmentCrewPeriod"].includes(t.dataset.set)) state[t.dataset.set] = t.value;
  else if (caseFields.includes(t.dataset.set)) {
    const key = t.dataset.set, v = t.value === "" ? undefined : Number(t.value);
    const limit = t.max ? Number(t.max) : Infinity;
    if (v != null && (!Number.isFinite(v) || (v < 0 && key !== "pvcPrice") || v > limit || (["mountedProduction", "height"].includes(key) && v === 0))) state.formError = "입력 범위를 확인하세요.";
    else if (key.startsWith("mixed") && (v ?? 0) + (state[key === "mixedMineral" ? "mixedCombustible" : "mixedMineral"] ?? 0) > 100) {
      state.formError = "혼합·기타 중 건설폐재류와 가연물의 합은 100% 이하여야 합니다.";
    } else state[key] = v;
  }
  else if (t.dataset.set) {
    const v = Number(t.value);
    if ((v > 0 || (v === 0 && t.value !== "" && t.dataset.set === "floors")) && Number.isFinite(v)) {
      state[t.dataset.set] = t.dataset.set === "floors" ? Math.round(v) : v;
      if (t.dataset.set === "area") {
        state.areaConfirmed = true;
        state.areaBasis = "field";
        if (["below","partial"].includes(state.scope)) state.scopeConfirmed = false;
      }
    }
  }
  else if (t.dataset.override != null) {
    if (t.value) state.overrides[t.dataset.override] = t.value; else delete state.overrides[t.dataset.override];
    state.cutScopeChecked = false;
  }
  else return;
  sim = null; save(); render();
});

document.addEventListener("dragover", (e) => { if ($("#drop")) { e.preventDefault(); $("#drop").classList.add("over"); } });
document.addEventListener("dragleave", () => $("#drop")?.classList.remove("over"));
document.addEventListener("drop", async (e) => {
  if (!$("#drop")) return;
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (f) loadIfc(await f.arrayBuffer(), f.name);
});

const tip = $("#tip");
document.addEventListener("mousemove", (e) => {
  const t = e.target.closest?.("[data-tip]");
  if (!t) { tip.hidden = true; return; }
  tip.textContent = t.dataset.tip;
  tip.hidden = false;
  tip.style.left = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8) + "px";
  tip.style.top = e.clientY + 16 + "px";
});

render();
