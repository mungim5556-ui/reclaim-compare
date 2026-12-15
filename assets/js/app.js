// 화면과 상태. 계산은 scenario.js / sensitivity.js / classify.js가 한다.
import { SORT_SCOPES, PLAN_GROUPS, STRUCT_GROUPS, STRUCT_METHODS, FLOOR_STRUCT_METHODS, OBJECTIVES, structMethodLabel, structMethodAllowed, structureShares, planOptions, planLabel, planScore, compareScoredPlans, compareCarbonPlans, selectiveEquipmentHoursPerDay, costScenario, evaluatePlanOption, concreteCut, steelDismantling, compare, paramValues, quantitiesFromArea, paperMode, schedule, methodScheduleResearch, STREAMS, STREAM_LABEL, SEPARATED, SITES, LABOR_METHODS, EQUIPMENT, equipmentMode, selExtra, planExtra, laborWage, windowOpeningRate, CONCRETE_CASES, concreteGrades, streamTons, PRESS_FINISH_BASELINE, workScheduleIssues } from "./scenario.js?v=haul-c2-20261209";
import { VALIDATION_SCHEMA, MIN_CASES, SCOPES, PERIOD_UNITS, BENCHMARKS, validationCases, comparableCases, calibrateStructure, benchmark } from "./calibration.js?v=ifc-assigned-input-20261207";
import { variables, tornado, breakEven, simulate, histogram, costVerdict } from "./sensitivity.js?v=ifc-assigned-input-20261207";
import { trainTree, predict, evaluate, rules } from "./insight.js?v=tree-20261207";
import { applyAreaMaterialQuantities, insightSnapshotMatches, isStructurePredictionEligible, mainStructuralMethod } from "./insight-data.js?v=ifc-assigned-input-20261207";
import { CARBON_REFS, DECISION_GROUPS, abatementOptions, abatementCurve, carbonPriceSweep, decisionRobustness } from "./decision-insight.js?v=ifc-assigned-input-20261207";
import { classify, quantitiesFromElements, connectFinishTakeoff, supplement, checkAgainstUnits, elementResults, isStructuralSteelPart, reconcileElementResults, toCsv, groupKey, CATEGORY_LABEL, isOpenSteelFrame } from "./classify.js?v=ifc-assigned-input-20261207";
import { planScatter, COST_PARTS, REVENUE_COLOR, stackedBars, tornadoChart, histChart, legend, mil, num, formatCostDifference } from "./charts.js?v=reclaim-workspace-20261203";
import { ifcBuildingUse, ifcScopeElements } from "./ifc.js?v=epset2-20261210";
import { structureLevels, groupShares } from "./structure-levels.js?v=floor-plan-search-20261207";
import { createIfcPreview } from "./ifc-preview.js?v=ifc-lines-20261203";
import { MAP_KEYS, MAP_COLOR, MAP_LABEL, elementMethod, methodById, methodTotals, mapLevels, planBounds, floorPlanSvg } from "./method-map.js?v=svg-text-20261210";
import { DEMOLITION_COLORS, PLAYBACK_RATES, floorDemolitionTimeline, guidedDemolitionTimeline, mountDemolitionPlayback } from "./demolition-playback.js?v=speed-20261210";
import { reportHtml, kstStamp, fitSchedules, scheduleBasisLabel, steelScheduleBasis, floorSheets } from "./report.js?v=rc04-conclusion-20261210";
import { demolitionSequence, timelinerCsv, timelinerElementCsv, TIMELINER_TYPES, isoDate, parseDate } from "./demolition-sequence.js?v=demolition-seq-20261215";
import { identifyIfcServices, ifcServiceInventory, serviceItems, serviceSalvage } from "./service-salvage.js?v=service-recovery-20261123";
import { concreteCutCandidates } from "./concrete-cut.js?v=equipment-compare-20261123";
import { concreteCutControls, concreteCutInput, cutProjectFields } from "./cut-controls.js?v=concrete-cut-20261123";
import { uploadedPlanCase, validationPlan } from "./ifc-plan-links.js?v=ifc-plan-alternatives-20261207";
import { environmentalPlan, environmentalPlanDeltas, ENVIRONMENTAL_PLAN_DEFAULT_MAX_EXTRA_PCT, ENVIRONMENTAL_PLAN_MIN_CO2, ENVIRONMENTAL_PLAN_RECOVERY_RETENTION } from "./environmental-plan.js?v=abatement-efficiency-20261207";
import { environmentalValue } from "./environmental-value.js?v=constrained-recovery-20261207";
import { checkEnvironmentalPlan } from "./environmental-check.js?v=ifc-assigned-input-20261207";
import { searchFloorPlans } from "./floor-plan-search.js?v=ifc-assigned-input-20261207";
import { residueSavedRange } from "./residue-range.js?v=residue-ademe-20261209";
import { impactMetrics, carbonCause, impactLever, carbonFrame, verdictLine, CARBON_FRAMES } from "./impact-summary.js?v=impact-redesign-20261212";
import { loadHaulData, sidoNames, sggNames, dongRows, sggLabel, findDong, sggDistance, locateIfcSite } from "./haul-site.js?v=haul-c2-20261209";
import { limitedIfcResults } from "./limited-ifc-results.js?v=ifc-assigned-input-20261207";
import { ifcScenarioView } from "./ifc-scenario-view.js?v=svg-text-20261210";
import { applyIfcInputBasis } from "./ifc-input-basis.js?v=ifc-assigned-input-20261207";
import { assignedStructureGroup, priceAssignedPlan } from "./ifc-assigned-plan.js?v=ifc-assigned-input-20261207";
import { WINDOW_ASSUMPTION, frameMaterials, frameFields, disposalFields, concreteCutModes, basementCapOwners, heightSources, concreteCutFields, workScheduleFields, workKey, workFields, separationLaborFields, concreteCaseFor, caseFields, defaultSiteInputs, usesBasement, officeRecoveryEnabled as officeRecoveryEnabledFor, projectInputs, normalizeManualPlan, priceManualPlan, addFloorOptions, recommendationKey, derive as deriveState } from "./pipeline.js?v=svg-text-20261210";
import { openPdf, renderPage, readDrawings, layoutSvg, MAX_DRAWING_PAGES } from "./drawing-ai.js?v=drawing-20261209";
import { planDocument, equipmentRows, fallbackSequence } from "./demolition-plan.js?v=plan-doc-a1-20261212";
import { targetOf, similarCases, SIMILAR_MIN, planDigest, candidateRows, buildingSummary, checklist, fallbackReport, runAgent, mdToHtml, TOOL_LABEL, PROVIDERS, aiProgress } from "./ai-agent.js?v=similar-min-20261215";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const json = async (f) => (await fetch(`assets/data/${f}`)).json();
const [rates, paper, validationDoc, kalisCases, aiConfig] = await Promise.all([
  json("rates.json?v=haul-c2-20261209"), json("paper2023_case.json"), json("plan-validation.json?v=plans12-20261210"),
  json("plans/kalis/index.json?v=scope-report-20261123").then(d => d.items ?? []).catch(() => []),
  json("ai-config.json?v=ai-endpoint-20261209").catch(() => ({})),
]);
const sampleCases = validationCases(validationDoc);
const defaults = paramValues(rates);

const TABS = [["model", "건물·부재"], ["methods", "부재별 공법"], ["ai", "AI 추천 공법"], ["compare", "결과 비교"], ["impact", "환경 효과"], ["export", "내보내기"]];
// 화면 흐름: 3단계(건물 넣기 → 공법 정하기 → 결과). 단계 안의 세부 화면은 위쪽 작은 탭으로 고른다.
const STEPS = [
  { tab: "model", label: "건물 넣기", tabs: ["model"] },
  { tab: "methods", label: "공법 정하기", tabs: ["methods", "ai"] },
  { tab: "compare", label: "결과", tabs: ["compare", "impact"] },
  { tab: "export", label: "내보내기", tabs: ["export"] },
];
const SUBNAV = {
  methods: [["methods", "부재별 직접 선택"], ["ai", "AI 추천 공법"]],
  ai: [["methods", "부재별 직접 선택"], ["ai", "AI 추천 공법"]],
  compare: [["compare", "결과 비교"], ["impact", "환경 효과"]],
  impact: [["compare", "결과 비교"], ["impact", "환경 효과"]],
};
const subnavHtml = tab => SUBNAV[tab] ? `<nav class="v2-subnav" aria-label="세부 화면">${SUBNAV[tab].map(([k, label]) =>
  `<button data-tab="${k}"${k === tab ? ' aria-current="page"' : ""}${k === "ai" ? ' class="is-ai"' : ""}>${k === "ai" ? AI_SPARK : ""}${label}</button>`).join("")}</nav>` : "";

const ANALYSIS_TABS = [["insight", "데이터 인사이트"], ["evidence", "근거·민감도"], ["rates", "단가"], ["validation", "검증·보정"]];
// AI 탭과 버튼 앞에 붙이는 반짝임 표시(로고 대신 쓰는 단순한 별 모양)
const AI_SPARK = '<svg class="ai-spark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9zM19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z"/></svg>';
const STREAM_COLOR = { masonry: "#aa7259", concrete: "#9c9084", metal: "#4a6fa5", wood: "#b0783c", resin: "#c05a9a", glass: "#58b8d8", tile: "#9180a6", panel: "#ad9c5a", board: "#d9b23a", mixed: "#6f747d", copper: "#c8642a", aluminum: "#b8c4d0", excluded: "#d6d3ce" };
const METHOD_COLOR = { 분별: "#1baf7a", 압쇄: "#9c9084" };

// 저장소가 막힌 환경(공유 페이지 등)에서도 동작하도록 감싼다
const store = (() => { try { const s = window.localStorage; s.getItem("rc.state"); return s; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; } })();

// 간결 보기: 계산 근거·가정 설명 문구를 숨긴다(기본). 머리글 '설명 보기'로 켜고 끈다.
const applyExplain = on => {
  document.body.classList.toggle("concise", !on);
  const btn = document.getElementById("explain-toggle");
  if (btn) { btn.setAttribute("aria-pressed", String(on)); btn.textContent = on ? "설명 숨기기" : "설명 보기"; }
};
applyExplain(store.getItem("rc.explain") === "1");
document.getElementById("explain-toggle")?.addEventListener("click", () => {
  const on = !document.body.classList.contains("concise");
  store.setItem("rc.explain", on ? "0" : "1");
  applyExplain(!on);
});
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
const settings = ["area", "floors", "usage", "site", "labor", "sortScope", "blastAllowed", "concreteCase", ...caseFields];
const projectFields = [...settings, "areaConfirmed", "areaBasis", "overrides", "supplement", "seed", "caseId", "useCalibration", "calibrationType"];
const defaultCarbonPrice = CARBON_REFS[0].value;
const SCENARIO_METHODS = ["crush", "cut", "mech"];
const state = {
  tab: "model", objective: "cost", source: null, fileName: "", model: null, elements: [], overrides: {},
  manualPlan: null, manualGroup: "slab", manualFloor: "", resultFocus: "manual", impactFocus: "cost", impactCarbonFrame: "pct", scenarioFloor: "", scenarioMethod: "", reportUsesManual: false,
  environmentalBudgetPct: ENVIRONMENTAL_PLAN_DEFAULT_MAX_EXTRA_PCT,
  insightCarbonPrice: defaultCarbonPrice,
  area: saved.area || 2400, floors: saved.floors || 5, usage: saved.usage || "공동주택", supplement: false,
  site: saved.site in SITES ? saved.site : "normal", labor: saved.labor in LABOR_METHODS ? saved.labor : "paper",
  sortScope: saved.sortScopeRevision === 1 && Object.hasOwn(SORT_SCOPES, saved.sortScope) ? saved.sortScope : "raw", blastAllowed: saved.blastAllowed === true,
  concreteCase: concreteCaseFor(saved.concreteCase),
  equipment: "auto", scope: "unknown", structure: "rc", scaffold: "yes", equipmentCrewPeriod: "structure",
  ...Object.fromEntries(caseFields.filter(key => saved[key] != null && !workFields.includes(key) && !cutProjectFields.includes(key) && !["scopeConfirmed","basementCapOwner","includeFoundation","asbestosStatus"].includes(key)).map(key => [key, saved[key]])),
  p: personalRates, seed: 1, colorMode: "stream", busy: "", error: "",
  cases: allCases(), caseMessage: "", calibrationType: "plan", useCalibration: false,
};
let viewer = null, sim = null, mapViewer = null;
const mapState = { d: null, floor: "", hidden: new Set(), playback: null, stopPlayback: null, stopFloorPlayback: null, motion: null, progress: 0, seqStart: isoDate(new Date()), seqType: TIMELINER_TYPES[0] };
const uploadedIfc = () => state.source === "ifc" && !state.plan;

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
    if (!plans.activeGroups.includes(key)) return new Map();
    if (floor && !structureSegments.some(segment => segment.floor === floor && segment.group === key)) return new Map();
    methods = floor ? FLOOR_STRUCT_METHODS : plans.methods;
    methods = methods.filter(method => method === "crush" || plans.structSingle[key]?.[method]);
  } else {
    methods = plans.available[key] ? ["off", "on"] : ["off"];
  }
  return new Map(methods.map(method => {
    const plan = manualPlanWithMethod(d, key, floor, method);
    return [method, priceManualPlan(plans, q, structureSegments, plan, d.classified, state.p)];
  }));
}

function manualStructureLabel(d, key) {
  const base = d.manualPlan.structure[key];
  if (d.manualPlan.structureByElement) {
    const methods = new Set(d.classified.filter(el => Object.hasOwn(d.manualPlan.structureByElement, el.expressID) && assignedStructureGroup(el) === key)
      .map(el => elementMethod(el, d.manualPlan)).filter(Boolean));
    if (methods.size) return methods.size === 1 ? structMethodLabel(methods.values().next().value) : "부재별 혼합 배치";
  }
  const byFloor = d.manualPlan.structureBySegment ?? {};
  const methods = new Set(d.structureSegments.filter(segment => segment.group === key)
    .map(segment => byFloor[segment.key] ?? base));
  if (!methods.size) return structMethodLabel(base);
  return methods.size > 1 ? "층별 공법" : structMethodLabel(methods.values().next().value);
}

function manualFloorOverrides(d) {
  if (d.manualPlan.structureByElement) {
    const labels = new Map(mapLevels(d.classified, state.model?.storeys).map(({ key, label }) => [key, label]));
    const groups = new Map();
    for (const el of d.classified) {
      const method = d.manualPlan.structureByElement[el.expressID];
      if (!method) continue;
      const name = `${labels.get(String(el.storeyIndex)) ?? "층 미지정"} · ${CATEGORY_LABEL[el.category] ?? el.category}`;
      if (!groups.has(name)) groups.set(name, new Map());
      const counts = groups.get(name);
      counts.set(method, (counts.get(method) ?? 0) + 1);
    }
    return [...groups].map(([name, counts]) => [name, [...counts].map(([method, count]) => `${MAP_LABEL[method]} ${num(count)}개`).join(" · ")]);
  }
  const overrides = d.manualPlan.structureBySegment ?? {};
  return d.structureSegments.filter(segment => Object.hasOwn(overrides, segment.key))
    .map(segment => [segment.label, structMethodLabel(overrides[segment.key])]);
}

const save = () => {
  if (uploadedIfc()) return;
  const values = Object.fromEntries(settings.map((key) => [key, state[key]]));
  personalRates = state.p;
  const p = Object.fromEntries(Object.entries(personalRates).filter(([key, value]) => value !== defaults[key]));
  try {
    if (state.plan && state.fileKey) {
      const project = { ...Object.fromEntries(projectFields.map(k => [k, state[k]])), supplementSelected: true, planApplied: true, planEquipmentRevision: 2, planConditionsRevision: 1, sortScopeRevision: 1 };
      store.setItem(state.fileKey, JSON.stringify(project));
    }
    for (const field of cutProjectFields) delete values[field];
    store.setItem("rc.state", JSON.stringify({ ...values, p, rateRevision: 3, sortScopeRevision: 1 })); }
  catch { /* 저장 불가여도 계산은 된다 */ }
};

async function sha256(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
}

function validRate(key, value) {
  const meta = rates.params[key];
  const signed = key === "net_wood" || key === "net_resin" || meta.min < 0;
  const nonzero = /per_day$|per_1000m2$/.test(key) && !key.startsWith("sched_") && key !== "indirect_per_day" && key !== "crane_per_day"
    || ["crew_size", "area_per_excavator", "hours_per_day", "crush_m3_per_day_small", "sched_struct_m2_per_day",
      "rc_concrete_m3_per_m2", "crush_m3_per_day_with_rebar_cut"].includes(key);
  return Number.isFinite(value) && (signed || value >= 0) && (!nonzero || value > 0) && (meta.unit !== "비율" || value <= 1);
}

const opts = (options, value) => Object.entries(options).map(([key, label]) =>
  `<option value="${key}" ${value === key ? "selected" : ""}>${label}</option>`).join("");
const numeric = (key, label, { max = "", placeholder = "미입력" } = {}) =>
  `<label class="field">${label}<input class="input" type="number" ${key === "pvcPrice" ? "" : 'min="0"'} ${max === "" ? "" : `max="${max}"`} step="any" placeholder="${placeholder}" data-set="${key}" value="${state[key] ?? ""}"></label>`;

// 현장 위치 → 처리장 운반거리 (행정동별 사전 계산 데이터, 처음 필요할 때 불러온다)
let haulData = null, haulDataError = "";
function ensureHaulData() {
  if (haulData || haulDataError) return haulData;
  loadHaulData("assets/data/haul-distance.json?v=haul-c2-20261209")
    .then(data => { haulData = data; applyIfcSite(); render(); })
    .catch(() => { haulDataError = "운반거리 데이터를 불러오지 못했습니다."; render(); });
  return null;
}
function setSite(found, source) {
  Object.assign(state, { siteSido: found?.sido, siteSgg: found?.sgg, siteDong: found?.code || undefined,
    siteHaulKm: found?.km, siteNearestKm: found?.nearestKm, siteSource: found ? source : undefined });
}
// IFC에 현장 좌표·주소가 있고 아직 위치를 고르지 않았으면 자동으로 정한다
function applyIfcSite() {
  if (!haulData || state.source !== "ifc" || state.siteSource || !state.model?.site) return;
  const found = locateIfcSite(haulData, state.model.site);
  if (found) { setSite(found, found.from); save(); }
}
function siteLocationField() {
  const data = ensureHaulData();
  const label = `<label>현장 위치 (처리장 운반거리)</label>`;
  if (!data) return `<div class="field">${label}<span class="caption muted">${haulDataError || "행정동 목록을 불러오는 중…"}</span></div>`;
  const sido = state.siteSido, sgg = state.siteSgg;
  const option = (value, text, selected) => `<option value="${esc(value)}" ${selected ? "selected" : ""}>${esc(text)}</option>`;
  const select = (level, placeholder, items) => `<select class="select" data-site="${level}" aria-label="${placeholder}">${option("", placeholder, false)}${items}</select>`;
  const from = { "ifc-coord": "IFC 현장 좌표에서 인식 · 확인 필요", "ifc-address": "IFC 주소에서 인식 · 확인 필요", manual: "직접 선택" }[state.siteSource] ?? "";
  const summary = state.siteHaulKm != null
    ? `가까운 처리시설 3곳 평균 ${num(state.siteHaulKm, 1)}km (최근접 ${num(state.siteNearestKm, 1)}km)${state.siteDong ? "" : " · 시군구 평균"}${from ? ` · ${from}` : ""}${state.haulDistanceKm != null ? " · 직접 입력한 운반거리가 우선" : ""} · 운반 탄소(C2)에만 적용`
    : `미지정: 운반 탄소(C2)는 전국 기본 ${num(state.p.haul_km_default ?? 10, 0)}km`;
  return `<div class="field site-location">${label}<div class="row">
    ${select("sido", "시도", sidoNames(data).map(name => option(name, name, name === sido)).join(""))}
    ${sido ? select("sgg", "시군구", sggNames(data, sido).map(name => option(name, sggLabel(name), name === sgg)).join("")) : ""}
    ${sido && sgg ? select("dong", "행정동", dongRows(data, sido, sgg).map(row => option(row[1], row[0], row[1] === state.siteDong)).join("")) : ""}
    </div><span class="caption muted">${summary}</span></div>`;
}

// 계산은 pipeline.js가 한다. 화면은 현재 상태를 넘기기만 한다.
function derive() { return deriveState(state, { rates, defaults, sampleCases }); }
function officeRecoveryEnabled() { return officeRecoveryEnabledFor(state); }

/* ---------------- 모델 ---------------- */
// 해체계획서 데이터(JSON) → 구조체 IFC를 만들어 그대로 읽어 들인다
async function loadPlan(plan, name, planExample = null) {
  try {
    if (plan.schema !== "reclaim-plan/1") throw new Error('schema가 "reclaim-plan/1"이 아닙니다');
    const { planToIfc, planConditions } = await import("./plan.js?v=ifc-assigned-input-20261207");
    const b = plan.building || {};
    const conditions = planConditions(plan, { sites: SITES, equipments: EQUIPMENT });
    Object.assign(conditions.values, planExample?.inputs);
    if (!/탑재/.test(plan.demolition?.method ?? "") && conditions.values.equipment === "mounted") delete conditions.values.equipment;
    await loadIfc(new TextEncoder().encode(planToIfc(plan)).buffer, `${name} → 자동 생성 구조체 모델`, b.demolition_area_m2 || b.area_m2, plan, conditions, planExample);
  } catch (e) {
    state.error = `계획서 데이터를 읽지 못했습니다: ${e.message}`; render();
  }
}

/* ---------------- 도면 PDF → AI 판독 → 구조체 모델 ---------------- */
let drawingJob = null;
const DRAWING_THUMBS = 60;
function drawingPanel() {
  const job = drawingJob;
  if (!job) return "";
  const ready = aiEndpoint && providerInfo("gemini").ready;
  const head = `<div class="drawing-head"><b>${esc(job.fileName)}</b><span class="muted">${job.pageCount ? `${num(job.pageCount)}쪽` : ""}</span>
    <button type="button" class="btn-link" data-act="drawing-clear">닫기</button></div>`;
  if (job.status === "error") {
    const claude = providerInfo("claude").ready, gemini = providerInfo("gemini").ready;
    const retry = job.images?.length ? `<div class="row">
      ${gemini ? `<button type="button" class="btn btn-primary btn-sm" data-act="drawing-read" data-v="gemini">Gemini로 다시 시도</button>` : ""}
      ${claude ? `<button type="button" class="btn btn-outline btn-sm" data-act="drawing-read" data-v="claude">Claude로 판독</button>` : ""}
      <button type="button" class="btn btn-outline btn-sm" data-act="drawing-back">페이지 다시 고르기</button></div>` : job.thumbs.length ? `<button type="button" class="btn btn-outline btn-sm" data-act="drawing-back">페이지 다시 고르기</button>` : "";
    return `<div class="drawing-panel">${head}<p class="audit-warn">${esc(job.error)}</p>
      ${job.location ? `<p class="caption muted">Cloudflare가 요청을 Gemini 미지원 지역(홍콩 등) 서버로 보낸 경우입니다. Worker 설정에서 실행 지역을 미국으로 고정하면 해결됩니다(worker/README.md).</p>` : ""}
      ${job.busy ? `<p class="caption muted">Gemini 서버가 붐벼서 생긴 일시적인 오류입니다. 잠시 뒤 다시 시도하거나${claude ? " Claude로 판독하세요(Claude 크레딧 사용)" : " 페이지 수를 줄여 보세요"}.</p>` : ""}
      ${retry}</div>`;
  }
  if (job.status === "opening") return `<div class="drawing-panel">${head}<p class="muted">PDF를 여는 중…</p></div>`;
  if (job.status === "reading") return `<div class="drawing-panel">${head}
    <div class="ai-step is-run"><div class="ai-step-head"><span class="ai-dot">AI</span><b>${esc(job.stage)}</b><span class="ai-spin" aria-label="진행 중"></span></div>
    <p class="caption muted">선택한 ${num(job.selected.size)}쪽을 ${job.provider === "claude" ? "Claude" : "Gemini"}가 읽고 있습니다. 도면이 많으면 1~2분 걸릴 수 있습니다.</p></div></div>`;
  if (job.status === "done") {
    const r = job.result, p = r.plan, b = p.building;
    const typical = p.levels[Math.floor((p.levels.length - 1) / 2)]?.layout ?? p.levels[0].layout;
    const kindLabel = { column: "기둥", beam: "보", wall: "벽", slab: "슬래브", finish: "바닥 마감" };
    return `<div class="drawing-panel">${head}
      <div class="drawing-result">
        <div class="drawing-preview">${layoutSvg(p, typical)}<span class="caption muted">${esc(typical)} 평면 · 주황 기둥, 굵은 선 벽, 가는 선 보, 파란 면 슬래브</span></div>
        <div>
          <div class="ai-facts">
            <div><span>층</span><b>지상 ${num(b.floors_above)}${b.floors_below ? ` · 지하 ${num(b.floors_below)}` : ""}</b></div>
            <div><span>연면적</span><b>${num(b.area_m2)}㎡</b></div>
            <div><span>높이</span><b>${num(b.height_m, 1)}m</b></div>
            <div><span>구조체 부피</span><b>${num(r.volumes.structure, 0)}㎥</b></div>
            <div><span>폐콘크리트 추정</span><b>${num(r.concreteTons, 0)}t</b></div>
            <div><span>판독 신뢰도</span><b>${r.confidence == null ? "미표시" : num(r.confidence * 100, 0) + "%"}</b></div>
          </div>
          <p class="caption">${Object.entries(r.kinds).map(([k, n]) => `${kindLabel[k] ?? k} ${num(n)}개`).join(" · ")} · 층 ${p.levels.map(lv => esc(lv.name)).join(", ")}</p>
          ${r.usage ? `<p class="caption muted">${r.provider === "claude" ? "Claude" : "Gemini"} 사용 토큰: 입력 ${num(r.usage.input)} · 출력 ${num(r.usage.output)} (합계 ${num(r.usage.total)})</p>` : ""}
        </div>
      </div>
      ${r.warnings.length ? `<p class="audit-warn">자동으로 고친 점: ${r.warnings.map(esc).join(" / ")}</p>` : ""}
      ${r.assumptions.length ? `<details><summary>AI가 추정한 내용 ${num(r.assumptions.length)}건</summary><ul>${r.assumptions.map(a => `<li>${esc(a)}</li>`).join("")}</ul></details>` : ""}
      <p class="caption muted">AI가 도면을 읽어 만든 <b>추정 모델</b>입니다. 층수·면적·부재 수가 도면과 맞는지 확인한 뒤 사용하세요. 고칠 곳이 있으면 JSON을 내려받아 수정하고 '계획서 데이터(JSON) 고르기'로 다시 올리면 됩니다.</p>
      <div class="row"><button type="button" class="btn btn-primary" data-act="drawing-use">이 데이터로 모델 만들기</button>
        <button type="button" class="btn btn-outline" data-act="drawing-json">JSON 내려받기</button>
        <button type="button" class="btn btn-outline" data-act="drawing-back">페이지 다시 고르기</button></div>
    </div>`;
  }
  const done = job.thumbs.length, more = job.pageCount > DRAWING_THUMBS;
  return `<div class="drawing-panel">${head}
    <p class="caption">${job.pageCount <= MAX_DRAWING_PAGES ? "모든 페이지를 골라 두었습니다. 구조와 관계없는 페이지는 눌러서 빼세요." : `구조평면도·부재일람표·단면도 페이지를 눌러 고르세요 (최대 ${MAX_DRAWING_PAGES}쪽).`} 파란 테두리 페이지만 Gemini로 보냅니다.${done < Math.min(job.pageCount, DRAWING_THUMBS) ? ` 미리보기 ${num(done)}/${num(Math.min(job.pageCount, DRAWING_THUMBS))}쪽…` : ""}</p>
    <div class="drawing-thumbs">${job.thumbs.map((src, i) => `<button type="button" class="drawing-thumb${job.selected.has(i + 1) ? " is-on" : ""}" data-act="drawing-page" data-v="${i + 1}" aria-pressed="${job.selected.has(i + 1)}"><img src="${src}" alt="${i + 1}쪽"><span>${i + 1}</span></button>`).join("")}</div>
    ${more ? `<p class="caption muted">${num(DRAWING_THUMBS)}쪽까지만 미리보기를 보여줍니다. 뒤쪽 페이지는 번호로 넣으세요: <input class="input sm" id="drawing-pages" placeholder="예: 72-75, 80"></p>` : ""}
    <div class="row"><button type="button" class="btn btn-primary" data-act="drawing-read" ${job.selected.size && ready ? "" : "disabled"}>선택한 ${num(job.selected.size)}쪽 AI로 판독</button>
      <span class="caption muted">${ready ? "Gemini · 도면 이미지가 Google 서버로 전송됩니다." : "AI 추천 공법 탭에서 Gemini 연결을 먼저 확인하세요."}</span></div>
  </div>`;
}
function drawingPaint() { const box = $("#drawing-box"); if (box) box.innerHTML = drawingPanel(); }

async function startDrawing(file) {
  const job = { fileName: file.name, status: "opening", pageCount: 0, thumbs: [], selected: new Set(), doc: null };
  drawingJob = job; checkAiServer(); render();
  try {
    job.doc = await openPdf(await file.arrayBuffer());
    job.pageCount = job.doc.numPages;
    // 페이지가 적으면 모두 골라 둔다(바로 판독 가능). 많으면 사용자가 구조도면 페이지를 고른다.
    if (job.pageCount <= MAX_DRAWING_PAGES) for (let n = 1; n <= job.pageCount; n++) job.selected.add(n);
    job.status = "pick"; drawingPaint();
    for (let n = 1; n <= Math.min(job.pageCount, DRAWING_THUMBS); n++) {
      if (drawingJob !== job) return;
      job.thumbs.push(await renderPage(job.doc, n, 220, 0.6));
      if (n % 4 === 0 || n === Math.min(job.pageCount, DRAWING_THUMBS)) drawingPaint();
    }
  } catch (e) {
    if (drawingJob !== job) return;
    job.status = "error"; job.error = `PDF를 열지 못했습니다: ${e.message}`; drawingPaint();
  }
}
async function readDrawingJob(provider = "gemini") {
  const job = drawingJob;
  if (!job?.doc) return;
  job.provider = provider;
  const typed = ($("#drawing-pages")?.value ?? "").split(",").flatMap(part => {
    const [a, b] = part.split("-").map(v => parseInt(v, 10));
    return Number.isFinite(a) ? Array.from({ length: Math.max(1, (Number.isFinite(b) ? b : a) - a + 1) }, (_, i) => a + i) : [];
  }).filter(n => n >= 1 && n <= job.pageCount);
  for (const n of typed) if (job.selected.size < MAX_DRAWING_PAGES) job.selected.add(n);
  const pages = [...job.selected].sort((a, b) => a - b).slice(0, MAX_DRAWING_PAGES);
  const pageKey = pages.join(",");
  job.status = "reading"; job.stage = "페이지를 고해상도 이미지로 바꾸는 중"; job.busy = false; drawingPaint();
  const label = provider === "claude" ? "Claude" : "Gemini";
  try {
    if (job.imageKey !== pageKey) {
      job.images = [];
      for (const n of pages) job.images.push(await renderPage(job.doc, n, 2000, 0.85));
      job.imageKey = pageKey;
    }
    if (drawingJob !== job) return;
    job.stage = `${label}가 도면을 읽는 중`; drawingPaint();
    job.result = await readDrawings({ endpoint: aiEndpoint, images: job.images, fileName: job.fileName, provider,
      onRetry: (n, ms) => { if (drawingJob === job) { job.stage = `${label} 서버가 붐벼 ${Math.round(ms / 1000)}초 뒤 다시 보내는 중 (${n}번째)`; drawingPaint(); } } });
    if (drawingJob !== job) return;
    job.status = "done";
  } catch (e) {
    if (drawingJob !== job) return;
    job.status = "error"; job.error = `판독하지 못했습니다: ${e.message}`; job.busy = Boolean(e.busy); job.location = Boolean(e.location);
  }
  drawingPaint();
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

function planUsage(building, fallback) {
  return building?.wasteUnit in rates.wasteUnits ? building.wasteUnit
    : ifcBuildingUse(building?.usage, building?.name).usage ?? fallback;
}

function planAsbestosStatus(plan) {
  return plan?.hazards?.asbestos === true ? "present" : plan?.hazards?.asbestos === false ? "clear" : "unknown";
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
  const id = state.uploadedPlanScope?.validationId;
  const row = id && ref?.plan.source?.validation_id === id ? sampleCases.find(item => item.id === id) : null;
  if (!row || state.scope !== row.scope || !row.total_days) return null;
  return { crush: { totalDays: row.total_days, structureDays: row.structure_days } };
}

function applyReferenceSchedule(preserveInputs = false) {
  const reference = workReference();
  for (const [mode, , suffix] of concreteCutModes) for (const field of Object.keys(workScheduleFields)) {
    const value = reference?.[mode]?.[field];
    const key = workKey(field, suffix);
    if (Number.isFinite(value) && value >= 0 && (!preserveInputs || state[key] == null)) state[key] = value;
  }
}

let loadVersion = 0;
async function loadIfc(buffer, name, area, plan = null, conditions = null, planExample = null) {
  const version = ++loadVersion;
  state.busy = "IFC를 읽는 중입니다…"; state.error = ""; state.formError = ""; render();
  try {
    const { parseIfc } = await import("./ifc.js?v=epset2-20261210");
    const model = await parseIfc(buffer);
    if (!model.elements.some(e => e.category !== "other" && e.volume > 0)) throw new Error("비용 산정에 사용할 건축 부재 물량을 찾지 못했습니다.");
    const digest = globalThis.crypto?.subtle ? await sha256(buffer) : null;
    const uploadedPlanScope = !plan && !model.scenario ? uploadedPlanCase(digest) : undefined;
    let sourcePlan = plan, sourceExample = planExample;
    let linkedPlanError = "";
    if (uploadedPlanScope) {
      try {
        const { caseFile, validationId, materialsOnly, planReference } = uploadedPlanScope;
        const row = sampleCases.find(item => item.id === validationId);
        sourceExample = caseFile ? kalisCases.find(item => item.file.endsWith("/" + caseFile)) : null;
        sourcePlan = caseFile ? await json("plans/kalis/" + caseFile + "?v=scope-height-20261123") : row && validationPlan(row, uploadedPlanScope);
        if (!sourcePlan?.building) throw new Error("연결된 계획서 데이터가 없습니다.");
        if (planReference?.asbestosArea) {
          sourcePlan.hazards = { ...sourcePlan.hazards, asbestos: true, affected_m2: planReference.asbestosArea,
            source: `석면조사 결과서 p.${planReference.asbestosPage}` };
        }
        const { planConditions } = await import("./plan.js?v=ifc-assigned-input-20261207");
        conditions = planConditions(sourcePlan, { sites: SITES, equipments: EQUIPMENT });
        Object.assign(conditions.values, sourceExample?.inputs);
        if (row?.structure) conditions.values.structure = row.structure;
        if (!/탑재/.test(sourcePlan.demolition?.method ?? "") && conditions.values.equipment === "mounted") delete conditions.values.equipment;
        if (materialsOnly) conditions.notes = ["계획서가 연결됐습니다. 자재 집계와 현장 순견적을 비교하는 개방형 철골 구조입니다."];
      } catch {
        sourcePlan = null;
        conditions = null;
        linkedPlanError = "이 IFC에 해당하는 계획서 데이터를 읽지 못했습니다. 계획서 JSON을 연결하거나 다시 불러오세요.";
      }
    }
    const b = sourcePlan?.building;
    const reference = referenceFor(sourcePlan, sourceExample, conditions);
    const initialScope = model.scenario?.scope ?? (uploadedPlanScope?.materialsOnly ? "unknown"
      : reference?.scope ?? (model.basementOnlyCandidate ? "below" : "unknown"));
    const appliedConditions = uploadedPlanScope?.materialsOnly ? {} : conditions?.values;
    const referenceArea = planAreaFor(sourcePlan, initialScope, reference?.scope);
    const resolvedArea = area || referenceArea;
    const detectedArea = modelAreaFor(model, initialScope);
    const fileKey = plan && digest ? "rc.ifc." + digest + JSON.stringify(plan.building) : null;
    if (version !== loadVersion) return;
    let previous;
    if (fileKey) {
      try { previous = JSON.parse(store.getItem(fileKey)); } catch {}
    }
    if (previous && !previous.supplementSelected) previous.supplement = false;
    if (previous && previous.sortScopeRevision !== 1) delete previous.sortScope;
    if (previous && previous.basementCapOwner == null && previous.includeBasementCap === false) previous.basementCapOwner = "above";
    if (previous && previous.height === b?.height_m) delete previous.height;
    if (previous && previous.planEquipmentRevision !== 2 && /탑재|크레인/.test(plan?.demolition?.method || "")) {
      if (previous.equipment === "mounted") delete previous.equipment;
      if (previous.site === "tight" && !plan.demolition.site) delete previous.site;
    }
    const previousInputs = Object.fromEntries(projectFields.filter(key => previous?.[key] != null).map(key => [key, previous[key]]));
    Object.assign(state, { fileKey, plan, planExample, source: "ifc", model, elements: model.elements,
      fileName: model.scenario ? name.replace(/_가상공법(?=\.ifc$)/i, "_공법배치") : name,
      overrides: {}, caseId: "", manualPlan: null, manualGroup: "slab", manualFloor: "", resultFocus: "manual", impactFocus: model.scenario ? "manual" : "cost", objective: "cost",
      p: plan ? personalRates : { ...defaults },
      ...Object.fromEntries(caseFields.map((key) => [key, undefined])),
      uploadedPlanScope, reference, linkedPlanError, scopeConfirmed: Boolean(sourcePlan && !uploadedPlanScope?.materialsOnly && !uploadedPlanScope?.restrictPartial && initialScope !== "unknown"),
      includeFoundation: true,
      asbestosStatus: planAsbestosStatus(sourcePlan),
      areaBasis: resolvedArea ? "plan" : detectedArea.basis,
      areaConfirmed: Boolean(resolvedArea),
      area: resolvedArea || Math.round((detectedArea.area || model.gross.area) * 100) / 100,
      floors: initialScope === "below" ? 0 : (Number.isInteger(b?.floors_above) && b.floors_above >= 0 ? b.floors_above : model.aboveFloors ?? model.floors) });
    const usage = planUsage(b, model.usage ?? "공동주택");
    Object.assign(state, { ...defaultSiteInputs, scope: initialScope, structure: plan ? "unknown" : defaultSiteInputs.structure, usage,
      labor: "quantity", supplement: false, seed: 1, useCalibration: false, calibrationType: "plan" },
      // 계획서의 현장·장비 조건은, 이 기능 이전에 저장된 값(기본값 "보통")보다 우선한다. 이후 사용자가 고친 값은 유지한다.
      appliedConditions, previousInputs);
    if (appliedConditions && !previous?.planApplied) Object.assign(state, appliedConditions);
    if (previous && !previous.planConditionsRevision) {
      for (const key of ["structure", "scope"]) {
        if (previous[key] === defaultSiteInputs[key]) state[key] = appliedConditions?.[key] ?? "unknown";
      }
    }
    if (sourcePlan?.demolition?.work_schedule || uploadedPlanScope?.applyWorkSchedule) applyReferenceSchedule(true);
    state.needsMountedProduction = conditions?.needsMountedProduction ?? false;
    state.planNotes = conditions?.notes ?? [];
    state.scenarioFloor = ""; state.scenarioMethod = "";
    state.reportUsesManual = Boolean(model.scenario);
    state.tab = "model"; state.colorMode = "stream";
    if (!previous?.siteSource) applyIfcSite();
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
      ${reference ? `<p>연결된 계획서 · ${esc(reference.plan.source?.document ?? reference.plan.building?.name ?? "현장 계획서")}${SCOPES[reference.scope] ? " · " + SCOPES[reference.scope] : ""}</p>` : ""}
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

function researchSchedulePanel(d) {
  const q = d?.q;
  if (q?.openSteelFrame || q?.steelWork || state.structure === "steel" || state.scope === "below") return "";
  const p = state.p;
  const applied = d?.cmp?.crush.schedule.research;
  const crewInputs = { crews: applied?.crews ?? 1, parallelGain: q?.parallelGain ?? 0 };
  const estimate = methodScheduleResearch(state.area, p, crewInputs);
  const withRebar = methodScheduleResearch(state.area, p, { ...crewInputs, rebarCut: true });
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
    <p class="lead">연면적 ${num(estimate.area)}㎡ · 장비 ${num(estimate.crews)}조 기준. 고정 공기에 연면적에 비례하는 작업기간을 더합니다.</p>
    ${d?.cmp ? `<p>${applied ? `압쇄 조사 공기 <b>${num(d.cmp.crush.days, 1)}일</b>을 결과와 비용에 반영했습니다. 추천안의 전체 공기는 <b>${num(d.cmp.selective.days, 1)}일</b>입니다.` : `현재 입력의 압쇄 공기는 <b>${num(d.cmp.crush.days, 1)}일</b> (${esc(scheduleBasisLabel(d.cmp.crush.schedule))}). 아래 표는 장비 1조의 조사 참고치입니다.`}</p>` : ""}
    <div class="table-wrap"><table class="tbl">
      <thead><tr><th scope="col">공법</th><th scope="col" class="r">고정 (일)</th><th scope="col" class="r">변동 (일/1,000㎡)</th><th scope="col" class="r">합계 (일)</th><th scope="col">근거</th></tr></thead>
      <tbody>${rows.map(([label, value, basis]) => `<tr><th scope="row">${label}</th><td class="r">${num(value.fixedDays, 1)}</td>
        <td class="r">${num(value.variableDaysPer1000m2, 1)}</td><td class="r">${num(value.totalDays, 1)}</td><td>${basis}</td></tr>`).join("")}</tbody>
    </table></div>
    <p>${crossover}</p>
    <p class="caption muted">압쇄 생산성 ${num(estimate.production, 1)}㎥/일(철근 절단 포함 ${num(withRebar.production, 1)}㎥/일)과 잠정 콘크리트 원단위 ${num(estimate.volumePerM2, 3)}㎥/㎡를 사용합니다. 전도 변동 공기는 기본 압쇄와 같습니다. 계수는 ‘단가’에서 수정할 수 있습니다.</p>
    <p class="caption muted">조사 공기는 허가 이후 착수부터 비교합니다. 압쇄 생산성은 높이 10m 이하의 지상 대형장비 표준품셈을 참고했습니다. 높이가 미확인인 면적 기반 RC는 이 조건으로 추정합니다. IFC 물량, 현장 공정표, 지하·탑재·복합 공정에는 해당 입력과 장비 산정을 사용합니다. 발파 ${num(p.research_blast_min_case_floors)}층은 조사 사례의 관측 하한이고, ${num(p.sm_blast_min_floors)}층은 모델의 경제성 비교 기준입니다.</p>
  </section>`;
}

function modelWorkbench(d) {
  const inventory = [["벽체", ["wall"]], ["슬래브", ["slab"]], ["기둥·보", ["column", "beam"]],
    ["내장 마감재", ["covering"]], ["설비 배관", ["pipe"]], ["철근", ["rebar"]]];
  const isIfc = state.source === "ifc";
  const scenario = state.model?.scenario;
  const showIfcResults = isIfc && Boolean(d?.comparisonLimit || d?.openSteelFrame);
  return `<div class="model-workspace workspace-panel">
    <section class="model-info">
      <h2>모델 정보</h2>
      <div class="drop" id="drop">
        <p class="model-file">${isIfc ? esc(state.fileName) : state.source === "area" ? "면적 기반 분석" : "IFC 또는 도면 PDF를 선택하거나 여기에 놓으세요."}</p>
        <label class="btn btn-primary model-upload">IFC 파일 불러오기 <span aria-hidden="true">↑</span><input type="file" id="file" accept=".ifc"></label>
        <label class="btn btn-primary model-upload">도면 PDF 파일 불러오기 <span aria-hidden="true">↑</span><input type="file" id="drawingfile" accept=".pdf,application/pdf"></label>
        <span class="caption muted model-upload-note">도면 PDF는 AI(Gemini)가 구조도면을 읽어 모델을 만듭니다.</span>
        <button class="btn btn-outline" data-act="sample">예시 모델 불러오기</button>
        <button class="btn btn-outline" data-act="area">IFC 없이 면적으로 계산</button>
        ${state.busy ? `<p role="status" class="badge badge-info">${esc(state.busy)}</p>` : ""}
        ${state.error ? `<p role="alert" class="badge badge-danger">${esc(state.error)}</p>` : ""}
      </div>
      <dl class="model-meta"><dt>건물 용도</dt><dd>${d ? esc(state.usage) : "—"}</dd><dt>${scenario ? "IFC 모델 면적" : "해체 대상 면적"}</dt><dd>${d ? num(state.area, 2) + " m²" + (state.areaBasis === "plan" ? " · 계획서" : "") : "—"}</dd><dt>지상 층수</dt><dd>${d ? num(state.floors) + "층" : "—"}</dd>${isIfc ? `<dt>${scenario ? "공법 입력" : "계획서"}</dt><dd>${scenario ? "IFC 부재별 공법" : state.reference ? esc(state.reference.plan.source?.document ?? state.reference.plan.building?.name ?? "현장 계획서") : state.linkedPlanError ? "연결 확인 필요" : "연결 없음"}</dd>` : ""}</dl>
    </section>
    <div class="model-preview">${isIfc ? viewerBox() : `<figure class="model-placeholder"><img src="assets/img/reclaim-model.webp" alt=""><figcaption>예시 모델</figcaption></figure>`}</div>
    <section class="model-members">
      <h2>인식된 부재</h2>
      ${isIfc ? `<ul class="model-inventory">${inventory.map(([label, categories]) => `<li><span>${label}</span><strong>${num(d.classified.filter(el => categories.includes(el.category)).length)}</strong></li>`).join("")}</ul>
        <p class="model-inventory-total"><span>인식된 전체 부재</span><strong>${num(d.classified.length)}개</strong></p>`
      : `<p class="muted">${d ? "IFC를 불러오면 모델 부재를 확인할 수 있습니다." : "IFC를 불러오면 인식된 부재가 여기에 표시됩니다."}</p>`}
    </section>
  </div>
  <div class="workspace-actions model-next"><span>${scenario ? "3D 모델과 층별 평면도에서 부재의 적용 공법을 확인하세요." : isIfc ? "현장 조건과 인식된 부재를 확인하세요." : "IFC 또는 연면적으로 분석을 시작하세요."}</span>
    ${showIfcResults ? `<button class="btn btn-primary" data-tab="compare">결과 비교 보기 <span aria-hidden="true">↗</span></button>`
      : `<div class="model-next-choices">
        <button class="btn btn-primary" data-tab="methods" ${!d ? "disabled" : ""}>부재별 공법 직접 선택 <span aria-hidden="true">↗</span></button>
        <button class="btn btn-ai" data-tab="ai" ${!d ? "disabled" : ""}>${AI_SPARK}AI 추천 공법 받기 <span aria-hidden="true">↗</span></button></div>`}</div>`;
}

// 첫 화면: 파일을 넣거나 연면적 세 칸으로 시작한다.
function startScreen() {
  return `<div class="v2-start">
    <section class="v2-start-copy">
      <p class="v2-kicker">BIM 기반 해체 공법 추천</p>
      <h1>건물을 넣으면<br>가장 좋은<br>해체 방법을 찾아요</h1>
      <p class="v2-sub">비용 · 공기 · 탄소 · 재활용을 한눈에</p>
      <img src="assets/img/reclaim-detail.webp" alt="해체 대상 건물 모델">
    </section>
    <section class="v2-start-card" aria-label="건물 넣기">
      <div class="drop v2-drop" id="drop">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>
        <p class="v2-drop-title">IFC · 도면 PDF를 끌어다 놓으세요</p>
        <div class="v2-drop-buttons">
          <label class="btn btn-primary">IFC 파일 선택<input type="file" id="file" accept=".ifc" hidden></label>
          <label class="btn btn-outline">도면 PDF <small>AI 판독</small><input type="file" id="drawingfile" accept=".pdf,application/pdf" hidden></label>
        </div>
        ${state.busy ? `<p role="status" class="badge badge-info">${esc(state.busy)}</p>` : ""}
        ${state.error ? `<p role="alert" class="badge badge-danger">${esc(state.error)}</p>` : ""}
      </div>
      <div id="drawing-box">${drawingPanel()}</div>
      <p class="v2-or"><span>파일이 없으면</span></p>
      <div class="v2-quick">
        <label>연면적 (㎡)<input class="input" type="number" min="1" step="any" data-set="area" value="${state.area}"></label>
        <label>층수<input class="input" type="number" min="1" step="1" data-set="floors" value="${state.floors}"></label>
        <label>용도<select class="select" data-set="usage">${Object.keys(rates.wasteUnits).map((u) => `<option ${u === state.usage ? "selected" : ""}>${u}</option>`).join("")}</select></label>
      </div>
      <button class="btn btn-dark-outline v2-wide" data-act="area">면적으로 계산하기</button>
      <button class="v2-link" data-act="sample">예시 건물로 둘러보기 →</button>
    </section>
  </div>
  <section class="v2-features" aria-label="할 수 있는 일">
    <div><i class="v2-ic v2-ic-orange" aria-hidden="true">▦</i><p><b>부재별 공법 조합</b><span>압쇄 · 절단 · 발파 등 수백 가지 비교</span></p></div>
    <div><i class="v2-ic v2-ic-violet" aria-hidden="true">${AI_SPARK}</i><p><b>AI 추천 공법</b><span>비슷한 해체 사례로 추천</span></p></div>
    <div><i class="v2-ic v2-ic-green" aria-hidden="true">▤</i><p><b>해체계획서 자동 작성</b><span>표준서식 + Revit 도면</span></p></div>
  </section>`;
}

// 결과 아래 내보내기 버튼 줄
function resultActions(d) {
  const ifc = state.source === "ifc";
  return `<section class="v2-actions" aria-label="내보내기">
    <button class="btn btn-primary" data-act="plan-doc-print">해체계획서 PDF</button>
    <button class="btn btn-outline" data-act="print-detail">도면 PDF (A1)</button>
    ${ifc ? '<button class="btn btn-outline" data-act="revit">Revit으로 보내기</button>' : ""}
    <button class="btn btn-dark-outline" data-tab="export">4 내보내기로 →</button>
  </section>`;
}

function modelTab(d) {
  if (!d && !state.model) return startScreen();
  const input = `
    ${modelWorkbench(d)}
    <div id="drawing-box">${drawingPanel()}</div>
    <section class="card model-settings">
      <h2>물량과 현장 조건</h2>
      <details class="plan-source"><summary>해체계획서 데이터로 모델 만들기</summary>
        <div class="row no-print">
          <label class="btn btn-outline">계획서 데이터(JSON) 고르기<input type="file" id="planfile" accept=".json" hidden></label>
          <button class="btn btn-outline" data-act="plan-sample">계획서 예시 불러오기</button>
          ${kalisCases.length ? `<select class="select" id="plancase" aria-label="국토안전관리원 해체계획서 사례">
            <option value="">국토안전관리원 사례 ${kalisCases.length}건</option>
            ${kalisCases.map(c => `<option value="${esc(c.file)}">${esc(c.label)} · ${esc(c.floors)} · ${num(c.area_m2)}㎡</option>`).join("")}
          </select>` : ""}
        </div>
      </details>
      <div class="form-grid" style="margin-top:16px">
        <div class="field"><label>해체 대상 면적 (㎡)</label><input class="input" type="number" min="1" step="any" data-set="area" value="${state.area}">${state.source === "ifc" && !d?.openSteelFrame && !state.areaConfirmed ? '<button class="btn" data-act="confirm-area">현재 면적 확인</button>' : ""}</div>
        <div class="field"><label>지상 층수 (공기 계산용)</label><input class="input" type="number" min="0" step="1" data-set="floors" value="${state.floors}"></div>
        <label class="field">폐콘크리트 성상 가정 <select class="select" data-set="concreteCase">${opts(
          Object.fromEntries(Object.entries(CONCRETE_CASES).map(([key, item]) => [key, item.label])),
          concreteCaseFor(state.concreteCase))}</select><span class="caption muted">기본은 양쪽 순수 비율 66%. 중간·양호와 조사 B안은 선택형 가정입니다. 조사 B안의 공법별 비율은 ‘근거·민감도’에서 확인할 수 있습니다.</span></label>
        <div class="field"><label>용도·구조 (원단위 기준)</label><select class="select" data-set="usage">${Object.keys(rates.wasteUnits).map((u) => `<option ${u === state.usage ? "selected" : ""}>${u}</option>`).join("")}</select></div>
        <div class="field"><label>대지 조건 (장비 구성)</label><select class="select" data-set="site">${Object.entries(SITES).map(([k, v]) => `<option value="${k}" ${k === state.site ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        ${siteLocationField()}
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
          ${numeric("serviceSeparationPd", "설비 배관·전선 추가 공수 (인·일)", { placeholder: "빈칸이면 설치 중량 × 가정 품" })}
          ${numeric("metalSeparationPd", "금속 선별 추가 공수 (인·일)", { placeholder: "빈칸이면 금속 중량 × 가정 품" })}
          <p class="caption muted">압쇄와 공통 작업을 제외한 추가 공수를 입력합니다. 작업 인원 × 작업시간 ÷ 8로 환산할 수 있습니다.</p>
          ${numeric("selectiveEquipmentHours", "분별 추가 보조 장비 총 가동시간 (h)", { placeholder: "미입력 시 추가 작업일로 추정" })}
          ${numeric("selectiveEquipmentQuote", "분별 선철거·선별 추가 장비 견적 (원)", { placeholder: "입력 시 가동시간 산정 대체" })}
          ${numeric("haulDistanceKm", "현장→처리장 운반거리 (km)", { placeholder: "기본 30 km" })}
          ${numeric("transportCrush", "일괄 압쇄 수집·운반 견적 (원, VAT 별도)")}
          ${numeric("transportSel", "전면 분별 수집·운반 견적 (원, VAT 별도)")}
          <p class="caption muted">입력한 운반거리는 운반비와 운반 탄소(C2)에 함께 씁니다. 비워 두면 운반비는 30km 계약 단가, 운반 탄소는 현장 위치의 처리시설 거리(위치가 없으면 전국 기본 10km)를 씁니다. 양쪽 견적이 있으면 운반비는 현장 견적을 사용합니다. 그 외에는 상차비에 30km 계약 단가를 거리 비례로 환산한 운반비를 더합니다. 처리 견적에 운반비가 포함돼 있다면 해당 운반 견적에 0원을 입력하세요.</p>
          <fieldset><legend>창틀 회수 · 현장 확인값</legend>
          ${d?.q.windowMode ? `<p>${WINDOW_ASSUMPTION}. 주택의 재질 미확인 창틀은 PVC, 그 외는 알루미늄으로 추정합니다. 창호 유리는 혼합 반출합니다.</p>${numeric("glassPdPerM2","창짝·유리 철거 공수 (인·일/㎡)",{placeholder:"미입력 시 창짝 실측 품 참조"})}` : ""}
          <p>유리·보강철을 제외한 프레임 중량을 입력하세요. 규격이 여러 개면 전체 순중량을 총 세트 수로 나눈 값을 사용하세요. 계근한 전체 중량은 1묶음으로 입력할 수 있습니다. 공법별 회수율이 같으면 같은 %를 입력하세요.</p>
          ${frameMaterials.map(([key,label]) => `<h3>${label} 창틀</h3><div class="form-grid">${numeric(key+"Count","세트 수")}${numeric(key+"Kg","세트당 순중량 (kg)")}${d?.q.windowMode ? (key === "al" ? "<p>알루미늄 창틀은 양 공법에서 전량 매각합니다.</p>" : "<p>PVC 창틀은 인수단가 입력 시 양 공법에 전량 적용합니다.</p>") : numeric(key+"Crush","압쇄 회수율 (%)",{max:100}) + numeric(key+"Sel","분별 회수율 (%)",{max:100})}${numeric(key+"Price",key === "pvc" ? "인수단가 (원/kg, 매각 + · 무상 0 · 처리비 −)" : "매입단가 (원/kg)", key === "al" && state.source === "ifc" ? {placeholder: "미입력 시 단가 탭 알루미늄 단가"} : key === "pvc" ? { placeholder: "문헌 참고 " + num(state.p.price_pvc_reference) + "원/kg" } : {})}</div>`).join("")}
          <p>현장 물량은 식별된 IFC 창틀 물량을 대체합니다. 원단위 추정량에는 확인한 창틀이 포함된 것으로 계산합니다. 철거 공수는 작업량 방식의 창틀 면적과 일반해체 공수로 계산합니다.</p></fieldset>
          ${numeric("panelTons", "폐샌드위치패널 확인 중량 (t)")}
          ${(state.source === "ifc" || state.labor === "quantity") ? [
            numeric("boardM2", "보드 면적 (㎡)", { placeholder: "IFC 또는 면적비" }),
            numeric("tileM2", "타일 면적 (㎡)", { placeholder: "IFC 또는 면적비" }),
            numeric("pvcM2", "PVC 창틀 면적 (㎡)", { placeholder: "IFC 또는 면적비" }),
            numeric("alM2", "알루미늄 창틀 면적 (㎡)", { placeholder: "IFC 또는 면적비" }),
            numeric("woodFloorM2", "분별안만 선철거하는 목재 강마루 면적 (㎡)", { placeholder: "확인한 마감 면적" }),
            numeric("pvcFloorM2", "분별안만 선철거하는 PVC 시트 바닥재 면적 (㎡)", { placeholder: "확인한 마감 면적" }),
            numeric("carpenterShare", "현장 직종 재지정 · 추가 공수 중 목공 (%)", { max: 100, placeholder: "기본: 표준품셈 직종 배분" }),
            numeric("generalFinishPd", "동일 범위의 일반해체 공수 (인·일)", { placeholder: "기본: 내부 철거 공수 차감" }),
          ].join("") : ""}
        </div>
        <p class="caption muted" style="margin-top:8px">비율 합계에서 남는 혼합·기타 물량은 성상 미확인으로 계산합니다. 높이는 비교 기록에 쓰입니다. 장비 방식은 현장 조건에 맞춰 지정하세요. 작업량 방식의 공란 면적은 식별된 IFC 물량 또는 면적비를 사용합니다.</p>
      </details>
      ${state.formError ? `<p class="badge badge-danger">${esc(state.formError)}</p>` : ""}
      ${state.source === "ifc" ? `<p class="caption muted" style="margin-top:8px">${state.areaBasis === "plan" ? "해체 대상 면적과 계획서에서 확인한 층수를 적용했습니다. 부재 물량은 불러온 IFC에서 집계합니다." : `IFC 면적은 ${state.model?.gross?.basis === "slab" ? "바닥 슬래브 면적의 합" : "외곽 크기 × 층수로 잡은 추정값"}이며, IFC 지상 층수는 층 이름에서 지하·옥상 레벨을 제외해 추정합니다. 실제 값과 다르면 고치세요.`}${state.model?.lengthScale && state.model.lengthScale !== 1 ? ` 이 파일의 길이 단위는 ${state.model.lengthScale === 0.001 ? "mm" : `${state.model.lengthScale} m`}이며 m로 바꿔 계산했습니다.` : ""}</p>` : ""}
      ${state.planNotes?.length ? `<p class="caption muted">계획서에서 가져온 현장 조건: ${esc(state.planNotes.map(note => note.replace(/\.+$/, "")).join(" · "))}. 실제와 다르면 현장 조건·자재 면적 입력에서 고치세요.</p>` : ""}
      ${state.source === "ifc" && state.model?.volumeCheck ? (({ qto, mesh, medianDiff, over10 }) => `<p class="caption muted">부재 부피: IFC 수량(Qto) ${num(qto)}개 · 형상 계산 ${num(mesh)}개.${qto && medianDiff != null ? ` Qto와 형상 부피 차이 중앙값 ${num(medianDiff * 100, 1)}%${over10 ? `, 10% 넘게 다른 부재 ${num(over10)}개 (Qto 값을 사용)` : ""}.` : ""}${!qto ? " Revit 내보내기에서 \"기본 수량 내보내기(Export base quantities)\"를 켜면 Revit이 계산한 부피를 씁니다." : ""}</p>`)(state.model.volumeCheck) : ""}
    </section>
    ${researchSchedulePanel(d)}`;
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
  if (state.model?.scenario) {
    const items = SCENARIO_METHODS.map(key => [MAP_LABEL[key], MAP_COLOR[key]]);
    return `<div class="viewer" id="viewer"><div class="pick" id="pick">부재를 누르면 적용 공법이 표시됩니다.</div></div>${legend(items)}`;
  }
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
    if (model.scenario) {
      const method = (d.manualPlan?.structureByElement ?? model.scenario.assignments)[id];
      return method ? MAP_COLOR[method] : [MAP_COLOR.together, 0.18];
    }
    if (state.colorMode === "stream") return STREAM_COLOR[e.stream];
    return SEPARATED.has(e.stream) ? METHOD_COLOR.분별 : [METHOD_COLOR.압쇄, 0.06];
  };
  try {
    const { createViewer } = await import("./viewer3d.js?v=team-sync-20261212");
    if (!box.isConnected) return;
    const pick = box.querySelector("#pick");
    viewer = createViewer(box, model, color, id => {
      const e = byId.get(id);
      if (model.scenario) {
        const method = (d.manualPlan?.structureByElement ?? model.scenario.assignments)[id];
        pick.innerHTML = e ? `<strong>${esc(CATEGORY_LABEL[e.category])} #${e.expressID}</strong> · ${method ? MAP_LABEL[method] : "공법 미지정"}` : "부재를 누르면 적용 공법이 표시됩니다.";
        return;
      }
      pick.innerHTML = e ? `<strong>${CATEGORY_LABEL[e.category]}</strong> ${esc(e.name)} · ${e.floor}층 · ${num(e.tons, 3)} t · ${STREAM_LABEL[e.stream]}<br><span class="muted">${esc(e.layers.map(l => l.name).join(" + ") || "재료 없음")} · Revit ID ${esc(e.tag || "–")}</span>` : "부재를 누르면 정보가 나옵니다.";
    });
  } catch {
    if (box.isConnected) box.querySelector("#pick").textContent = "3D 모델을 표시하지 못했습니다. 부재 목록과 계산 결과는 사용할 수 있습니다.";
  }
}

/* ---------------- 단가 ---------------- */
function researchPriceTables() {
  const research = rates.researchReferences;
  if (!research) return "";
  const marketRows = research.markets.map(({ label, range, unit, basis, url }) => `<tr>
    <th scope="row">${esc(label)}</th><td class="r">${esc(range)} ${esc(unit)}</td>
    <td>${esc(basis)}${url ? ` · <a href="${esc(url)}" target="_blank" rel="noopener">가격 근거</a>` : ""}</td></tr>`).join("");
  return `<section class="card">
    <h2>조사 자료 4번 단가 검토</h2>
    <details><summary>2026년 공표 중간처리단가와 반입 조건</summary>
      <div class="table-wrap"><table class="tbl"><thead><tr><th scope="col">품목</th><th scope="col" class="r">원/t</th><th scope="col">반입 조건</th></tr></thead>
      <tbody>${research.disposal.map(({ label, value, basis }) => `<tr><th scope="row">${esc(label)}</th><td class="r">${num(value)}</td><td>${esc(basis)}</td></tr>`).join("")}</tbody></table></div>
      <p class="caption muted">${esc(research.disposalNote)} 폐아스콘·건설오니는 단가 조회용입니다. <a href="${esc(research.disposalUrl)}" target="_blank" rel="noopener">2026년 단가 원표</a></p>
    </details>
    <details><summary>금속 등급별 매입가와 순환골재 공급가</summary>
      <div class="table-wrap"><table class="tbl"><thead><tr><th scope="col">품목</th><th scope="col" class="r">조사 값</th><th scope="col">등급·시점·검증 내용</th></tr></thead>
      <tbody>${marketRows}</tbody></table></div>
      <p class="caption muted">${esc(research.marketNote)}</p>
    </details>
  </section>`;
}

function laborResearchTable() {
  if (!rates.laborResearch?.rows?.length) return "";
  const rows = rates.laborResearch.rows.map(({ label, value, unit, basis, url }) => `<tr>
    <th scope="row">${esc(label)}</th><td>${esc([value, unit].filter(x => x != null).join(" "))}</td>
    <td>${esc(basis)}${url ? ` · <a href="${esc(url)}" target="_blank" rel="noopener">원문</a>` : ""}</td></tr>`).join("");
  return `<details class="card"><summary>선행 분리 인력 품 검토</summary>
    <p class="caption muted">인·일/㎡는 해당 자재의 철거 면적 기준입니다. 논문 표 3·4의 차이 품은 논문 공사면적에 적용합니다. 설비 회수·금속 선별의 추가 품과 작업조 인원은 현장 입력으로 보정할 수 있습니다.</p>
    <div class="table-wrap"><table class="tbl"><thead><tr><th scope="col">작업</th><th scope="col">품·인원</th><th scope="col">산정 범위와 출처</th></tr></thead><tbody>${rows}</tbody></table></div>
  </details>`;
}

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
  return `${laborResearchTable()}${researchPriceTables()}
    <section class="card"><div class="row" style="justify-content:space-between"><h2>단가·품·회수율</h2><button class="btn btn-outline btn-sm no-print" data-act="reset">기본값으로 되돌리기</button></div>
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
    <div class="row">${state.source === "ifc" ? '<button class="btn btn-outline" data-tab="compare">IFC 물량 결과 보기</button>' : ""}
    <button class="btn btn-outline" data-act="scope-settings">현장 조건·모델 물량 보기</button>
    ${d.cutPlan.issues.length ? '<button class="btn btn-outline" data-act="cut-settings">절단면 입력 수정</button>' : ""}</div></section>`;
}

function ifcQuantityTable(label, rows) {
  return `<div class="table-wrap"><table class="tbl">
    <thead><tr><th scope="col">${label}</th><th scope="col" class="r">중량 (t)</th><th scope="col" class="r">부재 수</th></tr></thead>
    <tbody>${rows.map(row => `<tr><th scope="row">${esc(row.label)}</th><td class="r">${ifcTons(row.tons)}</td><td class="r">${num(row.count)}개</td></tr>`).join("")}</tbody>
  </table></div>`;
}

function ifcTons(tons) {
  return tons > 0 && tons < 0.005 ? "&lt;0.01" : num(tons, 2);
}

function limitedPlanReference(d) {
  if (d.partialCase) {
    const row = d.partialCase;
    const items = [row.area_m2 == null ? "대상 면적 미확인" : `대상 면적 ${num(row.area_m2, 2)}㎡`];
    if (row.period_length != null) items.push(`계획 기간 ${num(row.period_length, 1)}${PERIOD_UNITS[row.period_unit]}`);
    else if (row.total_days != null) items.push(`계획 공기 ${num(row.total_days, 1)}일`);
    if (row.budget_won != null) items.push(`기재 예산 ${num(row.budget_won)}원`);
    if (row.concrete_t != null) items.push(`콘크리트·시멘트 ${num(row.concrete_t, 2)}t`);
    return `<section class="card"><h2>부분해체 계획서 참고</h2><p>${items.join(" · ")}</p>
      <p class="caption muted">${esc(row.source)}</p></section>`;
  }
  if (d.planReference) {
    const { wasteTons, wasteScope, wastePage, asbestosArea, asbestosPage } = d.planReference;
    return `<section class="card"><h2>해체계획서 참고</h2>
      <p>계획 폐기물량 · ${Object.entries(wasteTons).map(([key, tons]) => `${STREAM_LABEL[key]} ${num(tons)}t`).join(" · ")}</p>
      <p>석면 조사 면적 · 지붕 ${num(asbestosArea.roof)}㎡ · 천장 ${num(asbestosArea.ceiling)}㎡</p>
      <p class="caption muted">폐기물량 ${num(wastePage)}쪽 · ${esc(wasteScope)}. 석면조사 결과서 ${num(asbestosPage)}쪽.</p></section>`;
  }
  return "";
}

function limitedIfcResultsTab(d) {
  const { totalTons, quantifiedElements, unquantifiedElements, excludedElements, materials, categories, levels } =
    limitedIfcResults(d.classified, state.model.storeys, d.scopedServices);
  const restricted = Boolean(d.partialCase);
  const retainedCount = state.model.retainedCount ?? 0;
  const review = [...new Set(d.review.filter(note => note !== d.comparisonLimit))];
  return `<div class="workspace-heading compare-toolbar"><div><h1>결과 비교</h1><p>${esc(state.fileName)}</p></div></div>
    ${d.comparisonLimit ? `<section class="card ifc-result-status" aria-labelledby="ifc-status-title">
      <h2 id="ifc-status-title">전체 공사비·공기·공법 순위 산정에 필요한 자료</h2>
      <p>${esc(d.comparisonLimit)}</p>
      <div class="row">${restricted ? '<button class="btn btn-outline" data-tab="model">대상 IFC 다시 불러오기</button>' : '<button class="btn btn-outline" data-act="scope-settings">현장 조건 확인·입력</button>'}
      ${d.cutPlan.issues.length ? '<button class="btn btn-outline" data-act="cut-settings">절단면 입력 수정</button>' : ""}</div>
    </section>` : ""}
    <section class="card" id="ifc-limited-results" aria-labelledby="ifc-limited-title">
      <h2 id="ifc-limited-title">IFC 물량${restricted ? " · 모델 전체 참고" : ""}</h2>
      <p>${restricted ? "계획서의 부분해체 대상 외 부재도 아래 집계에 포함될 수 있습니다." : `집계 범위 · ${esc(SCOPES[d.q.scope] ?? SCOPES.unknown)}${d.q.scope === "unknown" ? " (IFC에 포함된 부재)" : ""}`}</p>
      <dl class="ifc-result-metrics">
        <div><dt>집계 중량</dt><dd>${totalTons == null ? "미산정" : `${ifcTons(totalTons)} <small>t</small>`}</dd></div>
        <div><dt>중량 산정 부재</dt><dd>${num(quantifiedElements)} <small>개</small></dd></div>
        <div><dt>중량 미확인 부재</dt><dd>${num(unquantifiedElements)} <small>개</small></dd></div>
      </dl>
      ${materials.length ? ifcQuantityTable("재료", materials) : '<p>선택한 범위에서 중량을 산정할 수 있는 부재가 없습니다.</p>'}
      ${categories.length ? `<details><summary>부재 종류별 물량</summary>${ifcQuantityTable("부재 종류", categories)}</details>` : ""}
      ${levels.length ? `<details><summary>층별 물량</summary>${ifcQuantityTable("층", levels)}</details>` : ""}
      <p class="caption muted">IFC의 중량 또는 형상·재료별 밀도로 산정했습니다. 복합 부재는 재료별 부재 수에 중복 집계될 수 있습니다.</p>
      ${excludedElements || retainedCount ? `<p class="caption muted">${[retainedCount ? `IFC 존치 표시 ${num(retainedCount)}개` : "", excludedElements ? `집계 제외 분류 ${num(excludedElements)}개` : ""].filter(Boolean).join(" · ")}</p>` : ""}
    </section>
    ${d.comparisonLimit ? `${limitedPlanReference(d)}${review.length ? `<section class="card"><details><summary>추가 확인 항목</summary><ul>${review.map(note => `<li>${esc(note)}</li>`).join("")}</ul></details></section>` : ""}` : openSteelNotice(d)}`;
}

function openSteelNotice(d) {
  const { openSteelCrushQuote: crush, openSteelSelectiveQuote: selective, openSteelCrushDays: crushDays, openSteelSelectiveDays: selectiveDays } = state;
  const ready = crush != null && selective != null;
  const delta = ready ? selective - crush : null;
  const p = state.p;
  const crushScenario = costScenario(d.q, p, "crush");
  const selectiveScenario = costScenario(d.q, p, "selective");
  const crushMaterials = crushScenario.rows.filter(row => row.group === "처리비" || row.group === "매각수익");
  const concreteNames = new Set([...concreteGrades(p, false, d.q.concreteCase).map(grade => grade.name), "별도 반입 콘크리트 (현장 견적)"]);
  const selectiveConcrete = selectiveScenario.rows.filter(row => row.group === "처리비" && concreteNames.has(row.item));
  const selectiveMaterials = [...crushMaterials.filter(row => row.group !== "처리비" || !concreteNames.has(row.item)), ...selectiveConcrete];
  const byItem = rows => new Map(rows.map(row => [row.item, row]));
  const crushRows = byItem(crushMaterials), selectiveRows = byItem(selectiveMaterials);
  const names = new Set([...crushRows.keys(), ...selectiveRows.keys()]);
  const amountCell = value => '<td class="r">' + num(value) + '원</td>';
  const materialCell = row => row ? '<td class="r">' + num(row.qty, 2) + ' ' + row.unit + ' · ' + num(row.amount) + '원</td>' : '<td class="r">–</td>';
  const net = rows => rows.reduce((sum, row) => sum + row.amount, 0);
  return `<section class="card"><h2>개방형 철골 · IFC 비용 비교</h2>
    <p>${esc(state.fileName)} · IFC 강재 ${num(d.q.t.metal, 2)}t · 콘크리트 ${num(d.q.t.concrete, 2)}t · 합성수지 ${num(d.q.t.resin, 2)}t</p>
    ${state.model?.retainedCount ? `<p class="caption muted">IFC에서 존치로 지정한 부재 ${num(state.model.retainedCount)}개를 해체 물량에서 제외했습니다.</p>` : ""}
    ${d.q.panelWeightMissing ? '<p class="caption muted">부속 샌드위치패널 중량 미확인 · 견적에 철거와 처리 범위를 확인하세요.</p>' : ""}
    <p class="verdict">IFC 물량 기준으로 폐콘크리트 처리비와 매각수익을 비교합니다.</p>
    <p class="caption muted">폐콘크리트 성상은 압쇄 ${gradeSharesLabel(crushScenario.concreteGrades)}%, 분별 ${gradeSharesLabel(selectiveScenario.concreteGrades)}%를 적용합니다. 구조용 철골 회수율은 공통입니다. 고철 수익에는 기초 콘크리트에서 추정한 철근 회수분도 포함합니다. 철골 절단·인양비, 현장 인건비와 운반비는 아래 현장 순견적에 포함해 비교할 수 있습니다.</p>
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


function gradeSharesLabel(grades) {
  return grades.map(grade => num(grade.share * 100, 1)).join(" / ");
}

function concreteStudyTable() {
  const study = CONCRETE_CASES.studyB;
  const rows = [
    ["압쇄", study.crushShares], ["내장재 분리 + 압쇄", study.shares],
    ...Object.entries(study.methodShares).map(([method, shares]) => [structMethodLabel(method), shares]),
  ];
  return `<details><summary>조사 B안 공법별 성상 가정</summary>
    <p class="caption muted">첨부 조사표의 가정값을 공법별 폐콘크리트 물량에 가중해 적용합니다. 원문 통계의 재활용률·전체 폐기물 혼합 비중과 이 표의 폐콘크리트 성상은 분모가 다릅니다.</p>
    <div class="table-wrap"><table class="tbl"><thead><tr><th scope="col">공법</th><th scope="col" class="r">순수</th><th scope="col" class="r">건설폐재류</th><th scope="col" class="r">혼합</th></tr></thead>
    <tbody>${rows.map(([label, shares]) => `<tr><th scope="row">${esc(label)}</th>${shares.map(share => `<td class="r">${num(share * 100)}%</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="caption muted">혼합 열은 전체 폐콘크리트에서 혼합으로 배분한 비율입니다. 혼합분에는 반입물의 가연성 폐기물이 중량 5% 이하인 건설폐재류 혼합 단가를 가정합니다. 별도 반입 견적을 입력한 물량에는 해당 견적이 우선합니다. <a href="https://www.codil.or.kr/filebank/original/RK/OTKCRK220622/OTKCRK220622.pdf" target="_blank" rel="noopener">건설폐기물 재활용 연구 140·150~151쪽</a></p>
  </details>`;
}

function estimateAssumptions(q, p, steelTiming, { crush, selective }) {
  const services = serviceSalvage(q, p);
  const rows = [
    ["미회수 철근", `폐콘크리트와 함께 반출 · ${num(p.fee_concrete)}원/t`],
    ...serviceItems.map(([kind, label]) => {
      const { kg, price, methods } = services[kind];
      return [`${label} 매각`, `${serviceBasis(services[kind])}${kg == null ? "" : ` · 설치 ${num(kg, 1)}kg`} · ${num(price)}원/kg · ${
        concreteCutModes.map(([mode, name]) => `${name} ${serviceYield(methods[mode])}`).join(" / ")}`];
    }),
    ["미회수 기타 금속", `혼합 반출 · ${num(p.fee_mixed_unverified)}원/t`],
    ["폐콘크리트 성상 배분", `${CONCRETE_CASES[concreteCaseFor(q.concreteCase)].label} · 압쇄 ${gradeSharesLabel(crush.concreteGrades)}% · 추천 ${gradeSharesLabel(selective.concreteGrades)}% (순수 / 건설폐재류 / 혼합). 혼합은 가연물 기준을 충족하는 건설폐재류+가연물로 가정합니다. 별도 반입 견적 적용량은 제외합니다.`],
    ["보드·타일 공통 선철거", q.labor === "quantity" ? "보드 60%, 타일 100%" : "논문 차이 품 적용"],
    ["운반비", q.transportCrush == null || q.transportSel == null
      ? `상차비 + ${num(q.haulDistanceKm ?? 30, 1)}km 운반비 (30km 천마산 계약 단가를 거리 비례 환산)` : "양쪽 현장 견적 적용"],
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
    ["창짝·유리", `공통 선철거 · 유리 혼합 반출 ${num(p.fee_mixed_unverified)}원/t · 창짝 분리 ${q.glassPdPerM2 != null
      ? `${num(q.glassPdPerM2, 5)}인·일/㎡ (현장 입력)`
      : `PVC ${num(p.window_pvc_opening_pd_per_m2, 5)} / 알루미늄 ${num(p.window_al_opening_pd_per_m2, 5)}인·일/㎡ (현장 관측 반출 제외, 재질 미확인 시 평균)`}`],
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
  if (cmp.unpricedCuts.length || !(work.persons > 0)) return null;
  const crew = cmp.selective.crews;
  const wagePerPd = work.rows.reduce((sum, row) => sum + row.qty * laborWage(p, row.wage), 0) / work.persons;
  const extendedDaysPerPd = q.workSchedule?.selective?.totalDays != null ? 0 : (1 - q.overlap) / p.crew_size;
  const excavatorCrew = q.equipmentCrewPeriod === "all"
    && cmp.selective.equipmentCrewDays > 0 ? crew.structure : 0;
  const equipmentPerPd = q.selectiveEquipmentQuote == null && q.selectiveEquipmentHours == null
    ? selectiveEquipmentHoursPerDay(p) * (p.selective_equipment_per_h ?? 0) / p.crew_size : 0;
  const costPerPd = equipmentPerPd + wagePerPd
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
  let laborNote = work.persons > 0 ? "절단·인양 견적이 입력되면 추가 공수의 손익분기를 계산합니다." : "현재 추천 조합에서는 추가 분리 공수가 0인·일입니다.";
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
  const breakerRecovery = (variants.get("mech")?.scrap?.extraRecovered ?? 0) - (baseline?.scrap?.extraRecovered ?? 0);
  const breakerRecoveryLabel = Math.abs(breakerRecovery) < 0.1 ? signedMeasure(breakerRecovery * 1000, 1, "kg") : signedMeasure(breakerRecovery, 2, "t");
  const rows = options.map(({ key, label, referenceOnly }) => {
    const result = variants.get(key);
    const reason = structure && key === "topple" && group.key === "slab" ? "수직부재(벽·기둥)에만 적용"
      : structure && key === "blast" && q.blastAllowed === false && q.site !== "tight" && q.site !== "restricted" && Number(q.floors) >= (state.p.sm_blast_min_floors ?? 8) ? "주변 여건상 제외 (발파 미허용)"
      : structure && !structMethodAllowed(q, key, state.p) ? (q.site !== "tight" && q.site !== "restricted" ? "층수 조건상 제외" : "대지 조건상 제외") : "해당 물량 없음";
    const checked = key === selectedKey;
    const status = checked ? "selected" : result ? "" : "unavailable";
    const input = `<input type="radio" name="manual-method" value="${key}" ${checked ? "checked" : ""} ${result ? "" : "disabled"}>`;
    return `<tr class="${status}"><td><label>${input}<span>${esc(label)}${referenceOnly || result?.schedule.unverifiedMethods?.includes(key) ? " · 참고" : ""}</span></label></td>${
      result && baseline
        ? key === baseKey
          ? "<td>기준</td><td>기준</td>"
          : `<td>${won(result.total - baseline.total)}</td><td>${methodRecoveryDifference(result.recovery.rate - baseline.recovery.rate)}</td>`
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
        ${structure && variants.has("mech") ? `<div class="row" role="group" aria-label="브레이커의 철근 분리 범위">${sortScopeButtons()}</div>
          <p class="note">기계·특수 공법은 대형 브레이커 기준입니다. ${state.sortScope === "raw" ? `압쇄 대비 철근 회수량 ${breakerRecoveryLabel}. ` : ""}회수율 가정은 <button type="button" class="btn-link" data-tab="rates">단가</button>에서 수정할 수 있습니다.</p>` : ""}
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

const RESULT_OPTIONS = { manual: "내가 고른 공법", ai: "AI 추천 공법",
  cost: OBJECTIVES.cost, recovery: OBJECTIVES.recovery };

function resultOption(d, key) {
  if (key === "ai") return aiPickOption(d);
  return key === "environmental" ? d.environmental?.option : d.recommendations[key];
}

function comparisonScenarios(d) {
  return Object.entries(RESULT_OPTIONS).map(([key, label]) => ({
    key, label, result: key === "manual" ? d.manualResult : resultOption(d, key)?.result,
  }));
}

// 추천 조합의 비용 판정: 순위 대신 단가 변동 시뮬레이션에서 일괄 압쇄보다 저렴했던 비율로 말한다.
function recommendationVerdict(d) {
  const { best, crush } = d.plans;
  if (best.baseline) return {
    ...costVerdict({ delta: 0, crushTotal: crush.total, baseline: true }),
    label: d.plans.objective === "cost" ? "일괄 압쇄가 최저 비용" : "일괄 압쇄 선택",
  };
  sim ||= simulate(d.q, state.p, variables(rates), { n: 5000, seed: state.seed });
  return costVerdict({
    delta: best.total - crush.total, crushTotal: crush.total, pBetter: sim.pSelective, p10: sim.p10, p90: sim.p90,
  });
}
const verdictBadge = v => `<span class="verdict verdict-${v.key}">${esc(v.label)}</span>`;
function verdictNote(v) {
  if (v.key === "baseline") return "현재 기준에서 일괄 압쇄가 선택됐습니다. 결과와 상세 내역에 같은 압쇄 공정과 견적을 적용합니다.";
  const runs = `단가 변동 ${num(sim.n)}회 중 <b>${num(v.pBetter * 100, 1)}%</b>에서`;
  if (v.key === "better") return `${runs} 일괄 압쇄보다 저렴했습니다.`;
  if (v.key === "tie") return `${runs} 일괄 압쇄보다 저렴했습니다. 비용 차이의 P10~P90(${won(v.p10)} ~ ${won(v.p90)})에 0이 포함돼 사실상 동률로 표시합니다.`;
  return `${runs}만 일괄 압쇄보다 저렴했습니다. 이 단가 범위에서는 일괄 압쇄가 대체로 저렴합니다.`;
}

function signedMeasure(value, digits, unit) {
  const rounded = Number(value.toFixed(digits));
  return `${rounded < 0 ? "−" : rounded > 0 ? "+" : ""}${num(Math.abs(rounded), digits)}${unit}`;
}

function methodRecoveryDifference(rate) {
  const points = rate * 100;
  return Math.abs(points) > 1e-7 && Math.abs(points) < 0.005
    ? `0.01%p 미만 ${points > 0 ? "증가" : "감소"}` : signedMeasure(points, 2, "%p");
}

function workdayLabel(d, value, { digits = 1, difference = false } = {}) {
  if (d.ifcInputBasis?.materialsOnly) return "미산정";
  return difference ? signedMeasure(value, digits, "일") : `${num(value, digits)}일`;
}

function ifcBasisNotice(d) {
  if (!d.ifcInputBasis) return "";
  return `<p class="caption muted ifc-input-basis">${d.ifcInputBasis.materialsOnly
    ? "자재 처리비−매각수익과 재활용 효과를 표시합니다. 전체 공사비·공기는 철골 작업 견적과 공정표가 있어야 산정됩니다."
    : "IFC에 포함된 범위의 물량·지정 공법과 적용 단가로 산정한 추정치입니다."}</p>`;
}

let environmentalCheckCache;
function environmentalAssessment(d) {
  const { reference, option, maxExtraPct } = d.environmental;
  if (!option) return null;
  const key = JSON.stringify([recommendationKey(), maxExtraPct, state.seed]);
  if (environmentalCheckCache?.key !== key) {
    const result = checkEnvironmentalPlan(d.q, state.p, variables(rates), reference, option, maxExtraPct, { seed: state.seed });
    environmentalCheckCache = { key, result };
  }
  return environmentalCheckCache.result;
}

function environmentalStatus(evaluation) {
  if (["no_reference", "unpriced_reference"].includes(evaluation.reason)) return "순비용 최소안의 비용·공기를 확인해야 추가 비용 상한을 적용할 수 있습니다.";
  if (evaluation.reason === "unpriced_candidates") return "탄소를 줄이는 후보의 절단·인양비, 처리비 또는 작업일을 확인해야 합니다.";
  if (evaluation.reason === "over_budget") return "순탄소를 줄이고 회수율을 유지하는 조합의 추가 비용이 현재 상한을 넘습니다.";
  if (evaluation.reason === "no_recovery_preserving") return "순탄소를 줄이면서 순비용 최소안의 회수율을 유지하는 조합을 찾지 못했습니다.";
  return `순비용 최소안보다 순탄소가 ${num(ENVIRONMENTAL_PLAN_MIN_CO2, 2)}tCO₂ 이상 낮은 비교 가능한 조합을 찾지 못했습니다.`;
}

function floorSearchNote(search) {
  if (!search?.segmentCount) return "층이 식별된 구조 부재가 없어 건물 전체의 부재 그룹별 조합으로 비교했습니다.";
  const added = num(search.extraCandidates.length);
  return `IFC의 층·부재 유형 ${num(search.segmentCount)}개에서 건물 전체 공법과 별도로 층별 적용안 ${added}개를 비교했습니다. ${search.exhaustive
    ? "압쇄·절단의 적용 가능한 층별 조합을 모두 확인했습니다."
    : "한 구간을 바꾸는 안과 여러 구간을 함께 바꾸는 안을 포함한 제한 탐색입니다."}`;
}

function floorPlanRows(segments, plan) {
  return segments.filter(segment => segment.group && segment.floor).map(segment => ({
    key: segment.key, label: segment.label, group: segment.group, tons: segment.tons,
    method: plan.structureBySegment?.[segment.key] ?? plan.structureBySegment?.[`${segment.group}:${segment.floor}`]
      ?? plan.structure?.[segment.group] ?? "crush",
  }));
}

function floorPlanDetails(segments, plan, open) {
  const rows = floorPlanRows(segments, plan);
  if (!rows.length) return "";
  return `<details class="floor-recommendation"${open ? " open" : ""}><summary>선택한 조합의 층별 공법 (${num(rows.length)}개 구간)</summary>
    <div class="table-wrap"><table class="tbl"><thead><tr><th scope="col">층 · 구조 부재</th><th scope="col">공법</th><th scope="col" class="r">IFC 콘크리트 (t)</th></tr></thead>
    <tbody>${rows.map(row => `<tr><th scope="row">${esc(row.label)}</th><td>${esc(structMethodLabel(row.method))}</td><td class="r">${num(row.tons, 2)}</td></tr>`).join("")}</tbody></table></div>
  </details>`;
}

function environmentalBasis(d, assessment) {
  const { option, reference, maxExtraPct, maxExtraWon, affordableCount, eligibleCount, nearest,
    maxRecoveryGainPp, requiredRecoveryGainPp, recoveryRetainedPct } = d.environmental;
  const stageC = option && option.result.carbon.emitted - reference.result.carbon.emitted;
  const stageD = option && option.result.carbon.creditTotal - reference.result.carbon.creditTotal;
  return `<details class="result-review environmental-basis"><summary>환경·회수 절충안의 선정 기준과 조건 검증</summary>
    <p>층별 추천은 압쇄·절단을 비교합니다. 기계·특수와 전도는 참고 공법이며, 발파는 현장 조건을 충족할 때 건물 전체 후보로 비교합니다.</p>
    <p>순비용 최소안보다 순탄소가 ${num(ENVIRONMENTAL_PLAN_MIN_CO2, 2)}tCO₂ 이상 줄고, 회수율을 유지하며, 추가 비용 상한을 지키는 후보를 비교합니다. 이 후보들이 달성할 수 있는 최대 회수율 개선 폭의 ${num(ENVIRONMENTAL_PLAN_RECOVERY_RETENTION * 100)}% 이상을 확보한 조합 중 감축 1t당 추가 순비용이 가장 낮은 안을 고릅니다.</p>
    <p>추가 비용 상한은 기준 순비용 규모의 ${num(maxExtraPct, 2)}%${maxExtraWon == null ? "" : ` (${num(maxExtraWon)}원)`}입니다.${option ? ` 탄소·회수율·비용 조건을 충족한 ${num(affordableCount)}개 조합 중 ${num(eligibleCount)}개가 개선 폭 기준을 충족했습니다.` : ""}</p>
    ${option && recoveryRetainedPct != null ? `<p>예산 내 최대 회수율 개선 폭은 ${num(maxRecoveryGainPp, 3)}%p, 적용 기준은 ${num(requiredRecoveryGainPp, 3)}%p입니다. 선정안은 최대 개선 폭의 ${num(recoveryRetainedPct, 1)}%를 확보합니다.</p>` : ""}
    ${option ? `<p>순비용 최소안 대비 해체·처리 단계 배출(C) ${signedMeasure(stageC, 2, "tCO₂")} · 재활용으로 피한 배출(D) ${signedMeasure(stageD, 2, "tCO₂")}.</p>`
      : `<p>${esc(environmentalStatus(d.environmental))}${nearest ? ` 탄소 감축과 회수율 유지를 함께 달성하는 최소 추가 비용은 ${num(nearest.deltas.extraWon)}원입니다.` : ""}</p>`}
    ${assessment ? `<p><strong>조건 표본 ${num(assessment.n)}개 중 ${num(assessment.satisfiedCount)}개 (${num(assessment.share * 100, 1)}%)</strong>에서 선정한 조합이 탄소 감축, 회수율 유지, 추가 비용 상한을 충족했습니다.${assessment.additionalCost ? ` 비교 가능한 표본의 추가 비용 P10~P90은 ${won(assessment.additionalCost.p10)} ~ ${won(assessment.additionalCost.p90)}입니다.` : ""}</p>
    <p class="caption muted">단가·노무 품·회수율을 조사 범위에서 바꾸고 두 안에 같은 조건을 적용했습니다. 표본 비율은 모형의 민감도를 보여줍니다. 재활용 자재가 신재 생산을 대체하는 효과까지 계산하며, 운영 기간의 비용·탄소는 별도입니다.</p>` : ""}
  </details>`;
}

function resultCards(d, selection) {
  const reference = d.recommendations.cost.result;
  const focus = key => `data-act="result-focus" data-v="${key}" aria-pressed="${key === selection}" aria-controls="selected-result"`;
  return `<section class="result-alternatives" aria-labelledby="alternative-heading">
    <h2 id="alternative-heading">우선순위별 대안</h2>
    <div class="result-cards" role="group" aria-label="우선순위별 네 가지 대안">
      ${comparisonScenarios(d).map(({ key, label, result }) => {
        if (!result && key === "ai") return `<button type="button" class="result-card result-card-ai is-empty" data-tab="ai">
          <span class="result-card-title"><span>${esc(label)}</span><span aria-hidden="true">↗</span></span>
          <span class="result-card-plan">아직 받지 않았습니다</span>
          <span class="caption muted">AI 추천 공법 탭에서 유사 사례·체크리스트를 근거로 조합을 고릅니다.</span>
          <span class="btn btn-ai btn-sm">${AI_SPARK}AI 추천 공법 받기</span>
        </button>`;
        if (!result) return `<button type="button" class="result-card" ${focus(key)}>
          <span class="result-card-title"><span>${esc(label)}</span><span aria-hidden="true">↗</span></span><span class="result-card-plan">조건 충족안 없음</span>
        </button>`;
        const planName = key === "manual" ? (d.manualPlan.structureByElement ? "IFC 부재별 공법 배치"
          : d.manualPlan.structureBySegment ? "직접 지정한 층별 공법" : planLabel(d.manualPlan)) : resultOption(d, key).label;
        const abatement = key === "environmental" ? d.environmental.deltas.abatementCostPerTon : null;
        const aiBadge = key === "ai" ? `<span class="ai-badge ${aiRun.pick?.source === "ai" ? "is-ai" : ""}">${aiRun.pick?.source === "ai" ? esc(PROVIDERS[aiRun.pick.provider] ?? "AI") : "규칙 기반"}</span>` : "";
        return `<button type="button" class="result-card${key === "ai" ? " result-card-ai" : ""}" ${focus(key)}>
          <span class="result-card-title"><span>${esc(label)} ${aiBadge}</span><span aria-hidden="true">↗</span></span>
          <span class="result-card-plan">${esc(planName)}</span>
          <span class="result-card-price"><span class="result-card-caption">${d.ifcInputBasis?.materialsOnly ? "자재 순비용" : "예상 순비용"}</span>
            <span class="result-card-cost">${mil(result.total, 2)} <small>백만원</small></span></span>
          <span class="result-card-metrics"><span>공기 <strong>${workdayLabel(d, result.days)}</strong></span><span>회수율 <strong>${pct(result.recovery.rate)}</strong></span></span>
          <span class="result-card-changes">
            <span>${key === "environmental" ? "추가 순비용" : "비용 차이"} <strong>${won(result.total - reference.total)}</strong></span>
            <span>작업일 차이 <strong>${workdayLabel(d, result.days - reference.days, { digits: 2, difference: true })}</strong></span>
            <span>순탄소 차이 <strong>${signedMeasure(result.carbon.net - reference.carbon.net, 2, "tCO₂")}</strong></span>
            <span>회수율 차이 <strong>${signedMeasure((result.recovery.rate - reference.recovery.rate) * 100, 2, "%p")}</strong></span>
            ${abatement == null ? "" : `<span class="result-card-abatement">감축 1t당 비용 <strong>${num(abatement)}원</strong></span>`}
          </span>
        </button>`;
      }).join("")}
    </div>
  </section>`;
}

// 결과 비교 그래프: 대안마다 비용·공기·재활용률·탄소를 막대로 나란히 놓는다.
const SCENARIO_COLOR = { crush: "#9a9ea6", manual: "#e8641e", ai: "#6a4ff0", cost: "#254dcd", recovery: "#2f9e6e", environmental: "#1fa0b4" };
function resultChart(d, selection) {
  const crush = d.plans.crush.result ?? d.plans.crush;
  const rows = [{ key: "crush", label: "일괄 압쇄", result: crush },
    ...comparisonScenarios(d).filter(r => r.result)].map(r => ({ ...r, color: SCENARIO_COLOR[r.key] ?? "#6b6f76" }));
  if (rows.length < 2) return "";
  const metrics = [
    { title: "순비용", unit: "백만원", value: r => r.total / 1e6, text: v => num(v, 0), better: "낮을수록 좋음" },
    { title: "공기", unit: "일", value: r => r.days, text: v => num(v, 1), better: "짧을수록 좋음", hide: d.ifcInputBasis?.materialsOnly },
    { title: "재활용률", unit: "%", value: r => r.recovery.rate * 100, text: v => num(v, 1), better: "높을수록 좋음", max: 100 },
    { title: "탄소 감축량", unit: "tCO₂", value: r => (crush.carbon.net - r.carbon.net), text: v => (v < 0 ? "−" : "") + num(Math.abs(v), 1), better: "일괄 압쇄 대비 · 클수록 좋음", signed: true },
  ].filter(m => !m.hide);
  const panel = m => {
    const values = rows.map(r => m.value(r.result));
    const max = m.max ?? Math.max(...values.map(Math.abs), 1e-9);
    return `<div class="v2-metric"><h3>${m.title} <small>${m.unit} · ${m.better}</small></h3>
      ${rows.map((r, i) => {
        const v = values[i], w = Math.min(100, Math.abs(v) / max * 100);
        const bar = m.signed
          ? `<span class="v2-bar is-signed"><i style="${v >= 0 ? "left:50%" : `right:50%`};width:${w / 2}%;background:${r.color}"></i></span>`
          : `<span class="v2-bar"><i style="width:${w}%;background:${r.color}"></i></span>`;
        return `<div class="v2-bar-row${r.key === selection ? " is-selected" : ""}"><span class="v2-bar-label">${esc(r.label)}</span>${bar}<b>${m.text(v)}</b></div>`;
      }).join("")}</div>`;
  };
  return `<section class="card v2-chart" aria-label="대안별 비교 그래프"><h2>한눈에 비교</h2>
    <div class="v2-legend">${rows.map(r => `<span><i style="background:${r.color}"></i>${esc(r.label)}</span>`).join("")}</div>
    <div class="v2-metrics">${metrics.map(panel).join("")}</div></section>`;
}

function resultBasis(d, selection, verdict, description) {
  const assessment = environmentalAssessment(d);
  const quoteNotes = comparisonScenarios(d).flatMap(({ label, result }) => {
    if (!result) return [];
    const notes = [result.cut.quoteMissing && "절단·인양 견적 미확인", result.cut.daysMissing && "절단·인양 작업일 미확인",
      result.unpricedDisposal.length && "일부 처리비 미반영"].filter(Boolean);
    return notes.length ? [`${label} · ${notes.join(" · ")}`] : [];
  });
  const review = [...new Set([...quoteNotes, ...d.review])];
  return `<section class="card workspace-panel result-basis" aria-labelledby="result-basis-title">
    <h2 id="result-basis-title">계산 조건과 근거</h2>
    <label class="environmental-budget">환경·회수 절충 후보 추가 비용 상한 (%) <input class="input sm" id="environmental-budget" type="number" min="0" max="100" step="any" value="${d.environmental.maxExtraPct}"></label>
    <p class="caption muted">카드의 비용·공기·순탄소·회수율 차이는 순비용 최소안 대비입니다.</p>
    <p class="caption muted"><strong>층별 공법 탐색</strong> · ${esc(floorSearchNote(d.floorSearch))}</p>
    ${description ? `<p class="caption muted">${esc(description)}</p>` : ""}
    ${verdict ? `<p class="caption muted">${verdictBadge(verdict)} ${verdictNote(verdict)} <button class="btn-link" data-tab="evidence">분석 근거 보기 ↗</button></p>` : ""}
    ${environmentalBasis(d, assessment)}
    ${review.length ? `<details class="result-review"><summary>확인할 현장 조건</summary><ul>${review.map(item => `<li>${esc(item)}</li>`).join("")}</ul></details>` : ""}
    <details class="result-review"><summary>가정별 추천 근거 점검</summary>${auditPanel(d, selection)}</details>
  </section>`;
}

let auditCache;
function sortScopeButtons() {
  return Object.entries(SORT_SCOPES).map(([key, label]) =>
    `<button type="button" class="btn btn-sm ${state.sortScope === key ? "btn-secondary" : "btn-outline"}" data-act="sort-scope" data-v="${key}" aria-pressed="${state.sortScope === key}">${esc(label)}</button>`).join("");
}

function auditPanel(d, selection) {
  const { plans, q } = d;
  const key = recommendationKey() && `${recommendationKey()}:${selection}:${state.environmentalBudgetPct}`;
  if (key && auditCache?.key === key) return auditCache.html;
  const best = selection === "environmental" ? d.environmental.option : resultOption(d, selection) ?? plans.best;
  const otherScope = q.sortScope === "raw" ? "matched" : "raw";
  const choice = job => {
    const alternatives = planOptions(job, state.p, plans.objective);
    // 단가·성상 가정을 바꿀 때도 현재 탐색한 동일한 층별 배치를 다시 산정한다.
    const repriced = d.floorSearch?.extraCandidates.map(option => {
      const result = evaluatePlanOption(job, state.p, option);
      return { ...option, result, total: result.total, days: result.days, rate: result.recovery.rate, tons: result.recovery.tons,
        co2: result.carbon.net, delta: result.total - alternatives.crush.total };
    }) ?? [];
    const compared = addFloorOptions(alternatives, repriced, state.p);
    if (selection === "environmental") return environmentalPlan(compared.candidates, state.environmentalBudgetPct).option;
    return compared.best;
  };
  const scopeBest = choice({ ...q, sortScope: otherScope });
  const alternateGrade = q.concreteCase === "same" ? "good" : "same";
  const gradeBest = choice({ ...q, concreteCase: alternateGrade });
  const referenceCount = plans.all.length - plans.candidates.length;
  const comparison = (condition, option) => `<p class="${option?.label !== best?.label ? "audit-warn" : "muted"}">${esc(condition)} · <b>${esc(option?.label ?? "조건 충족안 없음")}</b>${option ? ` · 압쇄 대비 ${won(option.delta)}` : ""}</p>`;
  const html = `<section class="card workspace-panel audit-panel">
    <div class="audit-head"><h2>추천 근거 점검</h2><div class="seg" role="group" aria-label="압쇄·브레이커 선별 범위">${sortScopeButtons()}</div></div>
    <p>현재 입력의 기준 후보 · <b>${esc(best?.label ?? "조건 충족안 없음")}</b></p>
    ${comparison("폐콘크리트 성상 " + CONCRETE_CASES[alternateGrade].label, gradeBest)}
    ${comparison("선별 범위 " + SORT_SCOPES[otherScope], scopeBest)}
    <p class="caption muted">현재 성상 가정은 ${esc(CONCRETE_CASES[q.concreteCase].label)}입니다. 성상 개선 폭은 처리장 계근·반입 자료로 확인할 수 있습니다.</p>
    ${referenceCount ? `<p class="caption muted">전도·기계·특수 또는 공기 근거가 부족한 발파 조합 ${num(referenceCount)}개는 수동 비교와 산점도에서 참고로 확인할 수 있습니다.</p>` : ""}
    <p class="caption muted">철근 분리를 포함하면 브레이커 표준시장단가와 철근 회수율 가정을 적용합니다. 장비만 비교하면 철근 분리·선별 비용과 회수 효과를 뺍니다. 절단·인양은 톤당 절단면적과 크레인 임대 참고값을 적용합니다.</p>
  </section>`;
  auditCache = { key, html };
  return html;
}

// 선택한 조합 결과와 현재 추천 기준의 검토 자료를 함께 보여준다.
function optimizeTab(d) {
  if (!d) return empty();
  if (state.source === "ifc" && (d.comparisonLimit || d.openSteelFrame)) return limitedIfcResultsTab(d);
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  const { plans, q } = d, p = state.p;
  const selection = state.resultFocus ?? plans.objective;
  const heading = `<div class="workspace-heading compare-toolbar"><div><h1>결과 비교</h1></div>
    <button class="btn btn-impact" data-tab="impact" data-impact-focus="${esc(selection)}"><i aria-hidden="true"></i>환경 효과 보기 <span aria-hidden="true">↗</span></button></div>`;
  if (selection === "ai" && !aiPickOption(d)) {
    return `${heading}${ifcBasisNotice(d)}${resultCards(d, selection)}${resultChart(d, selection)}
      <section class="hero" id="selected-result" aria-label="AI 추천 결과">
        <div class="hero-main"><div class="hero-k">AI 추천</div><p><strong>${aiRun.pick ? "입력이 바뀌어 다시 받아야 합니다" : "아직 AI 추천을 받지 않았습니다"}</strong></p></div>
        <p><button class="btn btn-ai" data-tab="ai">${AI_SPARK}AI 추천 공법 받기 ↗</button></p>
      </section>${resultBasis(d, selection, null, "")}`;
  }
  if (selection === "environmental" && !d.environmental.option) {
    return `${heading}${ifcBasisNotice(d)}${resultCards(d, selection)}${resultChart(d, selection)}
      <section class="hero" id="selected-result" aria-label="환경·회수 절충안 결과">
        <div class="hero-main"><div class="hero-k">환경·회수 절충안</div><p><strong>조건 충족안 없음</strong></p></div>
        <p>${esc(environmentalStatus(d.environmental))}</p>
      </section>${resultBasis(d, selection, null, "")}`;
  }
  const { best, crush, all, available } = plans;
  const manual = d.manualResult;
  const isManual = selection === "manual";
  const isEnvironmental = selection === "environmental";
  const selectedOption = resultOption(d, selection) ?? best;
  const detailPlan = isManual ? d.manualPlan : selectedOption.plan;
  const detailResult = isManual ? manual : selectedOption.result;
  const objective = isManual ? OBJECTIVES[plans.objective] : RESULT_OPTIONS[selection];
  const paretoCount = all.filter(o => o.pareto).length;
  const changed = PLAN_GROUPS.filter(g => detailPlan[g.key]).map(g => g.label);
  const byMethod = {};
  const selectedFloors = floorPlanRows(d.floorSegments, detailPlan);
  const selectedStructureLabel = group => {
    const base = detailPlan.structure[group];
    const methods = new Set(selectedFloors.filter(row => row.group === group).map(row => row.method));
    if (d.floorSegments.some(segment => segment.group === group && !segment.floor)) methods.add(base);
    if (methods.size > 1) return "층별 공법";
    return structMethodLabel(methods.values().next().value ?? base);
  };
  const hasAssignedGroup = key => Boolean(d.manualPlan.structureByElement && d.classified.some(el =>
    d.manualPlan.structureByElement[el.expressID] && assignedStructureGroup(el) === key));
  for (const g of STRUCT_GROUPS) {
    if (!plans.activeGroups.includes(g.key) && !(isManual && hasAssignedGroup(g.key))) continue;
    const method = isManual ? manualStructureLabel(d, g.key) : selectedStructureLabel(g.key);
    (byMethod[method] ||= []).push(g.label);
  }
  const structure = Object.entries(byMethod);
  const structureSummary = !structure.length ? "비교에 포함된 구조 부재 그룹이 없습니다." : structure.length === 1
    ? `구조 부재 공법은 모두 ${structure[0][0]}입니다.`
    : `구조 부재 공법은 ${structure.map(([method, groups]) => `${method}(${groups.join("·")})`).join(", ")}입니다.`;
  const sentence = changed.length ? `선행 분리·회수 대상은 ${changed.join(", ")}입니다. ${structureSummary}` : structureSummary;
  const planRow = (name, chosen, recommended) => `<tr><th scope="row">${esc(name)}</th><td>${esc(chosen)}</td><td><span class="chip${chosen !== recommended ? " chip-on is-different" : ""}">${esc(recommended)}</span></td></tr>`;
  const structureRows = STRUCT_GROUPS.map(g => plans.activeGroups.includes(g.key) || hasAssignedGroup(g.key) ? planRow(g.label,
    manualStructureLabel(d, g.key), isManual ? structMethodLabel(selectedOption.plan.structure[g.key]) : selectedStructureLabel(g.key)) : planRow(g.label, "해당 물량 없음", "해당 물량 없음")).join("");
  const floorRows = manualFloorOverrides(d);
  const groupRows = PLAN_GROUPS.map(g => {
    if (!available[g.key]) return planRow(g.label, "해당 물량 없음", "해당 물량 없음");
    return planRow(g.label, d.manualPlan?.[g.key] ? g.on : g.off, selectedOption.plan[g.key] ? g.on : g.off);
  }).join("");
  const ranked = isEnvironmental ? d.environmental.ranked
    : [...plans.candidates].sort((a, b) => compareScoredPlans(a, b, plans.objective));
  const rankReference = isEnvironmental ? d.environmental.reference.result : crush;
  const full = plans.options.find(o => !o.plan.structureBySegment && PLAN_GROUPS.every(g => !available[g.key] || o.plan[g.key]) && STRUCT_GROUPS.every(g => o.plan.structure?.[g.key] === "crush"));
  const top = ranked.slice(0, 5);
  const rankRows = top.map((o, i) => {
    const deltas = isEnvironmental ? environmentalPlanDeltas(d.environmental.reference, o) : null;
    return `<tr${o === selectedOption ? ' class="rank-best"' : ""}><td>${i + 1}</td><td>${esc(o.label)}</td><td class="r mono">${won(o.total - rankReference.total)}</td><td class="r mono">${pct(o.rate, isEnvironmental ? 2 : 1)}</td><td class="r mono">${tco2(rankReference.carbon.net - o.co2, isEnvironmental ? 2 : 1)}t</td>
      ${deltas ? `<td class="r mono">${num(deltas.abatementCostPerTon)}원</td>` : ""}<td class="r mono">${deltas ? workdayLabel(d, deltas.extraDays, { digits: 2, difference: true }) : workdayLabel(d, o.days)}</td></tr>`;
  }).join("")
    + (!isEnvironmental && full && !top.includes(full) ? `<tr class="muted"><td>—</td><td>전면 분별해체</td><td class="r mono">${won(full.delta)}</td><td class="r mono">${pct(full.rate)}</td><td class="r mono">${tco2(crush.carbon.net - full.co2)}t</td><td class="r mono">${workdayLabel(d, full.days)}</td></tr>` : "")
    + (isEnvironmental || top.includes(plans.baseline) ? "" : `<tr class="muted"><td>—</td><td>${esc(plans.baseline.label)} (기준)</td><td class="r mono">0</td><td class="r mono">${pct(crush.recovery.rate)}</td><td class="r mono">0t</td><td class="r mono">${workdayLabel(d, crush.days)}</td></tr>`);
  const metric = (label, value, unit = "", note = "") => `<div><span>${label}</span><b>${value}${unit ? `<small>${unit}</small>` : ""}</b>${note ? `<small class="hero-stat-detail">${note}</small>` : ""}</div>`;
  const reference = d.recommendations.cost.result;
  const ecoDeltas = isEnvironmental ? d.environmental.deltas : null;
  const verdict = isManual || isEnvironmental || selection === "ai" ? null : recommendationVerdict(d);
  const shareOf = q.structureShares;
  const shareNote = shareOf
    ? `구조 부재 비중은 IFC 물량 기준입니다: ${STRUCT_GROUPS.map(g => `${g.label} ${num((shareOf[g.key] ?? 0) * 100)}%`).join(" · ")}${q.structureOther > 0.005 ? ` · 기타 콘크리트(기초·계단 등, 압쇄) ${num(q.structureOther * 100)}%` : ""}.`
    : `구조 부재 비중은 기본 가정입니다: ${STRUCT_GROUPS.map(g => `${g.label} ${num(g.share * 100)}%`).join(" · ")}. IFC를 불러오면 모델 물량으로 나눕니다.`;
  const manualPoint = { delta: manual.total - crush.total, rate: manual.recovery.rate, days: manual.days };
  const costLabel = d.ifcInputBasis?.materialsOnly ? "자재 순비용" : "예상 순비용";
  return `${heading}${ifcBasisNotice(d)}${resultCards(d, selection)}${resultChart(d, selection)}
    <section class="hero" id="selected-result" aria-label="${isManual ? `${RESULT_OPTIONS.manual}의 결과` : esc(objective) + " 추천 결과"}">
      <div class="hero-main">
        <div class="hero-k">${esc(RESULT_OPTIONS[selection])}</div>
        <div class="hero-v" aria-label="${costLabel} ${mil(detailResult.total, 2)} 백만원">${mil(detailResult.total, 2)} <small>백만원</small></div>
        ${selection === "ai" && aiRun.pick?.reason ? `<p class="ai-pick-reason"><b>${esc(selectedOption.label)}</b> · ${esc(aiRun.pick.reason)} <button class="btn-link" data-tab="ai">AI 판단 근거 보기 ↗</button></p>` : ""}
      </div>
      <div class="hero-stats">
        ${metric(isEnvironmental ? "추가 순비용" : "순비용 차이", won(detailResult.total - reference.total), "", isEnvironmental ? "순비용 최소안 대비" : "")}
        ${metric("고품질 회수율", num(detailResult.recovery.rate * 100, isEnvironmental ? 2 : 1), "%", ecoDeltas ? `회수율 차이 ${signedMeasure(ecoDeltas.recoveryGainPp, 2, "%p")}` : "")}
        ${metric("예상 공기", d.ifcInputBasis?.materialsOnly ? "미산정" : num(detailResult.days, 1), d.ifcInputBasis?.materialsOnly ? "" : "일",
          ecoDeltas && !d.ifcInputBasis?.materialsOnly ? `작업일 차이 ${workdayLabel(d, ecoDeltas.extraDays, { digits: 2, difference: true })}` : "")}
      </div>
      <div class="hero-foot">
        ${ecoDeltas ? `<span>순탄소 감축 <b>${num(ecoDeltas.co2Saved, 2)}tCO₂</b> · 감축 1t당 비용 <b>${num(ecoDeltas.abatementCostPerTon)}원</b></span>` : `<span>순탄소 차이 <b>${signedMeasure(detailResult.carbon.net - reference.carbon.net, 2, "tCO₂")}</b></span>`}
        ${isEnvironmental ? '<div class="row"><button class="btn-link" data-tab="insight">탄소값 반영 비교 ↗</button></div>' : ""}
      </div>
    </section>
    <div class="compare-grid grid-2">
      <section class="card workspace-panel compare-plan"><h2>부재별 해체 계획</h2>
        <div class="table-wrap"><table class="tbl"><thead><tr><th scope="col">부재 그룹</th><th scope="col">내 선택</th><th scope="col">추천 공법</th></tr></thead><tbody>
          ${structureRows}${planRow("창호", "선철거 · 창틀 매각", "선철거 · 창틀 매각")}${groupRows}
        </tbody></table></div>
        ${floorRows.length ? `<details><summary>층별로 지정한 공법 (${num(floorRows.length)}건)</summary>
          <ul>${floorRows.map(([label, method]) => `<li>${esc(label)} · ${esc(method)}</li>`).join("")}</ul></details>` : ""}
        ${floorPlanDetails(d.floorSegments, detailPlan, !isManual && Boolean(detailPlan.structureBySegment))}
        <p class="caption muted">${esc(objective)} 추천안과 비교합니다. 파란 표시는 두 조합에서 공법이 다른 부재입니다. ${shareNote}</p>
      </section>
      <section class="card workspace-panel compare-analysis"><h2>최적화 과정</h2>
        <div class="steps4">
          <div><b>${num(all.length)}</b><span>비교한 조합</span></div>
          <div><b>${num(plans.methods.length)}</b><span>가능한 구조 공법</span></div>
          <div><b>${num(paretoCount)}</b><span>파레토 조합</span></div>
          <div class="on"><b>1</b><span>추천 조합</span></div>
        </div>
        ${planScatter(all, selectedOption, manualPoint)}
        <p class="caption muted">왼쪽으로 갈수록 순비용이 낮고, 위로 갈수록 회수율이 높습니다.</p>
      </section>
    </div>
    <section class="card workspace-panel compare-rank"><h2>상위 조합</h2>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>순위</th><th>조합</th><th class="r">${isEnvironmental ? "추가 순비용" : "압쇄 대비"}</th><th class="r">고품질 회수율</th><th class="r">탄소 감축</th>${isEnvironmental ? '<th class="r">감축 1t당 비용</th>' : ""}<th class="r">${isEnvironmental ? "작업일 차이" : "공기"}</th></tr></thead><tbody>${rankRows}</tbody></table></div>
      <p class="caption muted">${isEnvironmental ? "조건을 충족한 조합을 감축 1t당 비용이 낮은 순서로 표시합니다. 차이의 기준은 순비용 최소안입니다." : `순위 기준은 ${esc(objective)}입니다.`} 고품질 회수율 = (매각 금속 + 분리 반출 자재 + 순수 폐콘크리트) ÷ 발생량. 전도·발파 공법 단가, 절단면적·인양 물량, 설비 회수 ${num(p.sel_service_pd_per_t, 2)}인·일/t, 금속 선별 ${num(p.sel_metal_pd_per_t, 3)}인·일/t은 비교용 가정입니다.</p>
    </section>
    ${resultBasis(d, selection, verdict, sentence)}`;
}

const tco2 = (v, d = 1) => `${v < 0 ? "−" : ""}${num(Math.abs(v), d)}`;
// 혼합잔재 처리 계수 범위(단가 표 최소~최대)를 적용한 감축량 범위 문구
// 혼합잔재 톤수가 같아 범위가 한 값이면 표시하지 않는다.
const residueRangeText = (crush, result, p, d = 1) => {
  const range = residueSavedRange(crush, result, p, rates.params.co2_mixed_residue);
  if (!range || range.hi - range.lo < 0.5 * 10 ** -d) return "";
  if (range.lo >= 0) return `감축 ${num(range.lo, d)}~${num(range.hi, d)} tCO₂`;
  if (range.hi <= 0) return `증가 ${num(-range.hi, d)}~${num(-range.lo, d)} tCO₂`;
  return `${tco2(range.lo, d)}~${tco2(range.hi, d)} tCO₂ (음수 = 증가)`;
};
function scenarioPicker(id, label, useManual = false) {
  return `<div class="seg scenario-picker" role="group" aria-label="${label}">
    <input type="radio" id="${id}-manual" name="${id}" value="manual" ${useManual ? "checked" : ""}><label for="${id}-manual">내 선택</label>
    <input type="radio" id="${id}-recommended" name="${id}" value="recommended" ${useManual ? "" : "checked"}><label for="${id}-recommended">추천 조합</label>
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
function impactEquivalences(crush, scenarios, concreteTons, area, annualTreeUptake, p) {
  const kets = CARBON_REFS[0].value;
  const rows = scenarios.map(({ key, result }) => {
    const saved = crush.carbon.net - result.carbon.net;
    const cost = result.total - crush.total;
    const recovered = result.recovery.concrete - crush.recovery.concrete;
    const avoided = crush.carbon.residueTons - result.carbon.residueTons;
    const recoveredShare = concreteTons > 0 ? Math.abs(recovered) / concreteTons * 100 : null;
    const perArea = area > 0 ? Math.abs(saved) * 1000 / area : null;
    const treeNote = annualTreeUptake > 0 && Math.abs(saved) > 0 ? ` · 소나무 ${num(Math.abs(saved) / annualTreeUptake)}그루의 1년 흡수량` : "";
    const rangeText = residueRangeText(crush, result, p);
    const rangeNote = rangeText ? ` · 혼합잔재 계수 범위 적용 시 ${rangeText}` : "";
    const abates = saved >= 1;
    const perTon = abates ? cost / saved : null;
    const costCaption = saved <= 1e-6 ? "일괄 압쇄보다 탄소가 줄지 않는 조합입니다."
      : !abates ? "감축량이 1t 미만이라 1t당 비용은 계산하지 않습니다."
      : perTon < 0 ? "비용과 탄소를 함께 줄이는 조합입니다 (음수 = 절감)."
      : `K-ETS 배출권 2026년 4월 참고값(약 ${num(kets / 10000, 1)}만 원/t)의 ${num(perTon / kets, 1)}배입니다.`;
    return { key, metrics: [
      {
        label: `${perArea == null ? "총" : "연면적당"} 탄소 ${saved < 0 ? "증가" : "감축"}`,
        total: perArea == null ? "" : `총 ${saved < 0 ? "증가" : "감축"} ${num(Math.abs(saved), 1)} tCO₂`,
        value: perArea == null ? num(Math.abs(saved), 1) : num(perArea, 1),
        unit: perArea == null ? "tCO₂" : "kgCO₂/㎡",
        caption: perArea == null ? `일괄 압쇄 대비 예상 순배출 변화${rangeNote}` : `연면적 ${num(area)}㎡ 기준${treeNote}${rangeNote}`,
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
const robustKey = () => JSON.stringify([recommendationKey(), state.seed]);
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
  // 세부 층 배치의 민감도는 결과 카드에서 두 조합을 직접 비교한다.
  const candidates = d.plans.candidates.filter(option => !option.plan.structureBySegment);
  decisionRobustness(d.q, state.p, { ...d.plans, best: d.groupBest, candidates }, variables(rates), {
    draws: ROBUST_DRAWS,
    seed: state.seed,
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

// 감축 비용 곡선: 가로는 누적 감축량, 세로는 감축 1t당 순비용이다.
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


// C. 가상 건물 데이터셋에서 "어떤 건물·조건일 때 어떤 추천이 나오는가"를 의사결정나무로 학습한다.
// 데이터셋은 scripts/make_insight_dataset.mjs 가 현재 단가로 만든 파일이며, 이 탭을 열 때 한 번만 불러온다.
let treeData = { status: "idle", data: null, models: null, error: "" };
const TREE_OPTS = { maxDepth: 3, minLeaf: 30 };
const TREE_TARGETS = [
  { key: "finishLabel", title: "내장 마감재 분리를 추천하는 조건", of: row => row.finish ? "분리" : "분리 안 함" },
  { key: "structMain", title: "구조체 공법이 압쇄에서 바뀌는 조건", of: row => row.structMain, display: structMethodLabel },
];
const TREE_CATS = { site: SITES, labor: { paper: "논문 품", quantity: "자재별 작업량" }, blast: { true: "검토함", false: "검토 안 함" } };
function treeFeatures(data) {
  return [
    { key: "usage", type: "cat", label: "용도" }, { key: "area", label: "연면적", unit: "㎡" }, { key: "floors", label: "지상 층수", unit: "층" },
    { key: "site", type: "cat", label: "대지 조건" }, { key: "labor", type: "cat", label: "분별 품 산정" }, { key: "blast", type: "cat", label: "발파" },
    ...data.variables.map(v => ({ key: `p:${v.key}`, label: v.label.replace(/\s*\(.*\)$/, ""), unit: v.unit })),
  ];
}
function ensureTreeModels() {
  if (treeData.status !== "idle") return;
  treeData.status = "loading";
  json("insight-dataset.json?v=haul-c2-20261209").then(data => {
    const rows = data.rows.map(row => ({ ...row, ...Object.fromEntries(TREE_TARGETS.map(t => [t.key, t.of(row)])) }));
    const features = treeFeatures(data);
    const models = TREE_TARGETS.map(target => ({ target, tree: trainTree(rows, features, target.key, TREE_OPTS),
      score: evaluate(rows, features, target.key, TREE_OPTS) }));
    treeData = { status: "ready", data, rows, features, models, error: "" };
  }).catch(error => { treeData = { status: "error", data: null, models: null, error: error.message }; })
    .finally(() => { if (state.tab === "insight") render(); });
}
const treeCondition = (f, op, v) => f.type === "cat"
  ? `${f.label} ${op} ${TREE_CATS[f.key]?.[String(v)] ?? v}`
  : `${f.label} ${op} ${num(v, Math.abs(v) < 10 ? 2 : 0)}${f.unit ? ` ${f.unit}` : ""}`;
function treeSection(d) {
  if (treeData.status === "error") return `<p class="muted">모의 건물 데이터셋을 불러오지 못했습니다: ${esc(treeData.error)}</p>`;
  if (treeData.status !== "ready") return '<p class="muted">모의 건물 데이터셋을 불러와 학습하는 중입니다…</p>';
  const { data, models, rows } = treeData, { q, plans } = d;
  const here = { usage: state.usage, area: q.area_m2, floors: q.floors, site: q.site, labor: q.labor, blast: q.blastAllowed === true, params: state.p };
  const actual = { finishLabel: plans.best.plan.finish ? "분리" : "분리 안 함",
    structMain: mainStructuralMethod(plans.best.plan, plans.activeGroups) };
  const differences = [
    state.source !== "area" && "IFC 물량",
    plans.objective !== data.objective && "추천 기준",
    q.concreteCase !== data.concreteCase && "폐콘크리트 성상",
    !insightSnapshotMatches(data, state.p) && "변경된 단가",
  ].filter(Boolean);
  const cards = models.map(({ target, tree, score }) => {
    const display = target.display ?? (label => label);
    const ruleRows = rules(tree, treeCondition).slice(0, 6).map(rule => `<li><span class="ins-if">${rule.conds.length ? rule.conds.map(esc).join(" 그리고 ") : "모든 건물"}</span>
      <span class="ins-then">→ <b>${esc(display(rule.label))}</b></span><span class="muted">${num(rule.n)}건 중 ${pct(rule.purity, 0)}</span></li>`).join("");
    const important = tree.importance.filter(f => f.value > 0.02).slice(0, 4);
    const predicted = predict(tree, here);
    const eligible = target.key !== "structMain" || isStructurePredictionEligible(predicted, plans);
    const predictedText = eligible ? display(predicted) : "현재 조건에서 예측 공법 제외";
    return `<section class="card ins-model"><h2>${esc(target.title)}</h2>
      <p class="caption muted">별도 검증 표본 ${num(score.nTest)}건의 계산 모델 일치율 <b>${pct(score.test, 0)}</b> · 가장 흔한 답만 고르면 ${pct(score.baseline, 0)}</p>
      <ol class="ins-rules">${ruleRows}</ol>
      ${important.length ? `<h3>결과를 가르는 변수</h3>${important.map(f => `<div class="ins-imp"><span>${esc(f.label)}</span><div class="eco-track"><i style="width:${f.value * 100}%"></i></div><span class="mono">${pct(f.value, 0)}</span></div>`).join("")}` : '<p class="muted">조건에 따라 결과가 갈리지 않았습니다.</p>'}
      <h3>이 건물</h3>
      <p>나무의 예측 <b>${esc(predictedText)}</b> · 현재 입력의 계산 <b>${esc(display(actual[target.key]))}</b>
      ${eligible && !differences.length ? (predicted === actual[target.key] ? '<span class="ins-ok">일치</span>' : '<span class="ins-diff">다름</span>') : ""}</p>
    </section>`;
  }).join("");
  const share = test => pct(rows.filter(test).length / rows.length, 0);
  const caseRows = (data.cases ?? []).map(c => `<tr><td>${esc(c.name)}<br><small class="muted">${esc(c.wasteUnit)} · ${num(c.area)}㎡ · ${num(c.floors)}층</small></td><td>${esc(c.actual || "–")}</td><td>${esc(c.label)}</td><td class="r mono">${won(c.delta)}</td><td class="r mono">${pct(c.crushRate)} → ${pct(c.rate)}</td></tr>`).join("");
  return `<p class="caption muted">모의 건물 ${num(rows.length)}동의 용도·면적·층수·대지·공수와 범위가 있는 단가를 바꿔 계산한 뒤 의사결정나무로 요약했습니다. ${esc(data.generatedAt)} 기본 단가 · ${esc(OBJECTIVES[data.objective])} · ${esc(CONCRETE_CASES[concreteCaseFor(data.concreteCase)].label)}. 검증 수치는 모의 입력의 계산 결과를 대상으로 합니다.</p>
    <div class="tree-stats">
      ${[["내장 마감재 분리 추천", share(r => r.finish)], ["설비 배관·전선 분리 추천", share(r => r.services)], ["철근·강재·비철 분리 추천", share(r => r.metal)], ["구조체 공법이 압쇄가 아닌 추천", share(r => r.structMain !== "crush")], ["추천안이 압쇄보다 저렴", share(r => r.delta < 0)]]
        .map(([label, value]) => `<div><b>${value}</b><span>${label}</span></div>`).join("")}
    </div>
    <div class="grid-2">${cards}</div>
    ${differences.length ? `<p class="caption muted">현재 입력의 ${esc(differences.join("·"))} 조건이 모의 학습 기준과 다릅니다. 현재 건물의 결과는 계산 값을 확인하세요.</p>` : ""}
    ${caseRows ? `<details class="card"><summary>실제 해체계획서 ${num(data.cases.length)}건에 같은 최적화를 적용하면</summary>
      <div class="table-wrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>사례 (국토안전관리원 공개본)</th><th>계획서의 해체 공법</th><th>사이트 추천 조합</th><th class="r">압쇄 대비</th><th class="r">고품질 회수율</th></tr></thead><tbody>${caseRows}</tbody></table></div>
      <p class="caption muted">면적 모드·기본 단가·발파 미검토 조건의 계산입니다. 계획서의 공법은 구조체 해체 장비 중심의 기록이라 내장재 분리 여부와는 직접 대응하지 않습니다.</p></details>` : ""}`;
}

function insightEnvironmentalSummary(d) {
  const price = state.insightCarbonPrice;
  const { reference, option, kind, deltas, carbonValueWon, adjustedExtraWon, breakEvenPrice, recoveryTons, mixedAvoidedTons } =
    environmentalValue(d.environmental, price);
  const names = { environmental: "환경·회수 절충안", over_budget: "탄소 감축 대안 (추가 예산 초과)" };
  const metric = (label, value, description) => `<article class="ins-find"><span class="ins-k">${label}</span>
    <strong${String(value).length > 12 ? ' class="ins-long"' : ""}>${value}</strong><p>${description}</p></article>`;
  const costText = adjustedExtraWon < -0.5 ? "감축 가치가 추가 비용을 넘습니다."
    : adjustedExtraWon > 0.5 ? "감축 가치를 빼고도 추가 비용이 남습니다." : "감축 가치와 추가 비용이 같습니다.";
  const recoveryChange = recoveryTons == null ? "" : ` · ${signedMeasure(recoveryTons, 2, "t")}`;
  const mixedChange = mixedAvoidedTons > 0.005 ? ` 혼합잔재도 ${num(mixedAvoidedTons, 2)}t 줄어듭니다.`
    : mixedAvoidedTons < -0.005 ? ` 혼합잔재는 ${num(Math.abs(mixedAvoidedTons), 2)}t 늘어납니다.` : "";
  return `<section class="ins-hero" id="insight-environmental" aria-labelledby="insight-environmental-title">
    <div class="ins-hero-k">${esc(state.source === "ifc" ? state.fileName : state.usage)}</div>
    <h2 id="insight-environmental-title">환경 대안에 드는 비용과 얻는 효과</h2>
    ${option ? `<p class="ins-plan-basis"><span>순비용 최소안 <b>${esc(reference.label)}</b></span>
      <span>${names[kind]} <b>${esc(option.label)}</b></span></p>` : `<p class="ins-plan-basis">${esc(environmentalStatus(d.environmental))}</p>`}
    <label class="ins-price" for="insight-carbon-price">평가 탄소 가격 (원/tCO₂)
      <input class="input sm" id="insight-carbon-price" type="number" min="0" step="1" value="${price}">
    </label>
    ${option ? `<div class="ins-finds">
      ${metric("추가 순비용", won(deltas.extraWon), `작업일 ${workdayLabel(d, deltas.extraDays, { digits: 2, difference: true })}`)}
      ${metric("순탄소 감축", `${num(deltas.co2Saved, 2)} tCO₂`, `탄소 감축 가치 ${formatCostDifference(carbonValueWon)}`)}
      ${metric("고품질 회수율 변화", signedMeasure(deltas.recoveryGainPp, 2, "%p"), `${pct(reference.rate)} → ${pct(option.rate)}${recoveryChange}`)}
      ${metric("탄소값 반영 비용 차이", won(adjustedExtraWon), costText)}
    </div>
    <p class="ins-value-verdict">${deltas.extraWon < 0.5 ? "이 대안은 추가 순비용 없이 탄소를 줄입니다." : `탄소값으로 추가 비용을 상쇄하려면 <strong>${num(Math.ceil(breakEvenPrice))}원/tCO₂</strong> 이상이 필요합니다.`}${mixedChange}</p>` : ""}
    <details class="ins-value-basis"><summary>탄소값과 회수 효과의 계산 기준</summary>
      <p>감축량은 해체·처리와 재활용에 따른 순배출 차이(C + D)입니다. 추가 순비용에서 감축량 × 입력한 탄소 가격을 뺀 값을 비교합니다. 배출권 매각이나 실제 지급액은 계약 조건에서 따로 확인합니다.</p>
      <p>자재 매각수익은 순비용에 포함됩니다. 고품질 회수량과 혼합잔재 변화는 물량으로 표시합니다. 기본 탄소값은 2026년 4월 KAU25 월평균을 사용합니다. <a href="https://www.nabo.go.kr/board/file/down.do?fid=33319506#page=58" target="_blank" rel="noopener">국회예산정책처 자료</a></p>
    </details>
  </section>`;
}

function inputPlanInsight(d) {
  if (!d.ifcInputBasis || !d.manualResult) return "";
  const reference = d.recommendations.cost, result = d.manualResult;
  const cost = result.total - reference.total, net = result.carbon.net - reference.co2;
  const recovery = (result.recovery.rate - reference.rate) * 100;
  return `<section class="card workspace-panel"><h2>IFC 입력 공법의 결과</h2>
    <p>순비용 최소안 대비 ${d.ifcInputBasis.materialsOnly ? "자재 순비용" : "순비용"} ${won(cost)} · 순탄소 ${signedMeasure(net, 2, "tCO₂")} · 회수율 ${signedMeasure(recovery, 2, "%p")} · 작업일 ${workdayLabel(d, result.days - reference.days, { digits: 2, difference: true })}</p>
  </section>`;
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
  ensureTreeModels();
  const r = robust.key === robustKey(d) ? robust.result : null;

  const firstSwitch = sweep.length > 1 ? sweep[1].from : null;
  const kets = CARBON_REFS[0].value;

  const optionRows = options.map(row => `<tr><td class="mono">${curve.some(c => c.label === row.label) ? curve.findIndex(c => c.label === row.label) + 1 : ""}</td><td>${esc(row.label)}</td>
    <td class="r mono">${manWon(row.cost)}</td><td class="r mono">${num(row.abated, 1)}</td>
    <td class="r mono ${row.perTon != null && row.perTon < 0 ? "eco-good" : ""}">${row.perTon == null ? `<span class="muted">${row.abated < -1e-6 ? "탄소 증가" : "감축량 없음"}</span>` : wonPerT(row.perTon)}</td></tr>`).join("");
  const maxSweepPrice = 300000;
  const sweepRows = sweep.map(s => `<li><span class="mono">${num(s.from)} ~ ${num(s.to ?? maxSweepPrice)}원/t</span>
    <b>${esc(s.option.label)}</b><span class="muted">탄소 ${num(s.abated, 1)} t 감축 · 압쇄 대비 ${won(s.cost)}</span></li>`).join("");
  const switchText = firstSwitch == null
    ? `검토 범위인 0~${num(maxSweepPrice)}원/t에서 비용 최저 조합이 유지됩니다.`
    : `전체 후보에서 최적 조합이 처음 바뀌는 가격은 <b>${num(firstSwitch)}원/t</b>입니다. KAU25 2026년 4월 평균의 ${num(firstSwitch / kets, 1)}배입니다.`;

  let robustBody;
  const groupCandidateCount = plans.candidates.filter(option => !option.plan.structureBySegment).length;
  if (!r) {
    robustBody = robust.error && robust.error !== "cancelled"
      ? `<p class="muted">분석하지 못했습니다: ${esc(robust.error)}</p>`
      : `<div class="robust-wait"><p>단가 ${num(variables(rates).length)}종을 ${num(ROBUST_DRAWS)}번 표본 추출해 건물 공통 공법 후보 ${num(groupCandidateCount)}개를 다시 계산합니다.</p>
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

  return `${ifcBasisNotice(d)}${inputPlanInsight(d)}${insightEnvironmentalSummary(d)}

    <h2 class="ins-part">A. 해체 탄소 감축 비용 곡선</h2>
    <div class="grid-2 ins-a">
      <section class="card"><h2>탄소 1t을 줄이는 데 드는 돈</h2>
        <p class="caption muted">일괄 압쇄에서 한 가지만 바꾼 효과입니다. 막대 너비는 감축량, 높이는 감축 1t당 비용입니다. 0 아래는 순비용도 절감되는 선택지입니다. 부재 그룹마다 감축 1t당 비용이 가장 낮은 공법을 표시합니다.</p>
        ${abatementChart(curve)}
        <p class="caption muted">↕ 표시는 1t당 금액이 그래프 범위를 넘는 선택지입니다 (감축량이 작아 1t당 값이 커짐). 정확한 값은 표에 있습니다.</p>
      </section>
      <section class="card"><h2>탄소 가격에 따라 바뀌는 최적 조합</h2>
        <p class="caption muted">추천 후보 ${num(plans.candidates.length)}개 중 '순비용 + 탄소 가격 × 순배출량'이 가장 낮은 조합을 찾았습니다.</p>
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

    <h2 class="ins-part">C. 건물 조건에 따라 추천이 갈리는 지점 (의사결정나무)</h2>
    ${treeSection(d)}

    <details class="card ins-method"><summary>분석 방법과 한계</summary>
      <p><b>A.</b> 선택지마다 (조합 순비용 − 일괄 압쇄 순비용) ÷ (압쇄 순배출 − 조합 순배출)을 계산합니다. 탄소 가격 분석은 0 ~ ${num(maxSweepPrice)}원/t 범위에서 1,000원 간격으로 최적 조합을 찾고, 최적안이 바뀌면 두 조합의 평가비용이 같아지는 가격을 구합니다.</p>
      <p><b>B.</b> 범위가 있는 단가 ${num(variables(rates).length)}종을 현재 값을 최빈값으로 하는 삼각분포에서 ${num(ROBUST_DRAWS)}번 뽑고, 매번 건물 공통 공법 후보 ${num(groupCandidateCount)}개를 '${esc(OBJECTIVES[plans.objective])}' 기준으로 다시 계산합니다. 층별 절충안의 민감도는 결과 비교에서 확인합니다.</p>
      <p>한계: 기계·특수 공법(표준시장단가)과 발파(보도·논문 역산)는 근거가 있지만 전도 공법 단가, 절단의 크레인 인양비, 발파 고정비의 바닥면적 가정 등은 아직 가정값이라 숫자 자체보다 <b>결정의 구조</b>(무엇이 단단하고 무엇이 흔들리는지, 무엇을 먼저 조사해야 하는지)를 읽어야 합니다. 팀이 모은 실측 단가로 범위를 좁히면 같은 분석이 그대로 더 정확해집니다. 탄소 참고 가격은 2026년 4월 보도 기준입니다.</p>
    </details>`;
}

function impactCarbonBalance(crush, scenarios, area = 0) {
  const baseline = crush.carbon;
  const metric = (label, value) => `<div><dt>${label}</dt><dd>${signedMeasure(value, 2, " tCO₂")}</dd></div>`;
  const perArea = area > 0 ? `(연면적 1㎡당 ${num(baseline.emitted * 1000 / area, 0)} kg)` : "";
  return `<section class="card workspace-panel impact-carbon-balance" aria-labelledby="impact-carbon-balance-title">
    <h2 id="impact-carbon-balance-title">순탄소 변화의 원인</h2>
    <p>해체·처리 단계 배출은 일괄 압쇄 기준 ${num(baseline.emitted, 1)} tCO₂${perArea}입니다. 분리해체로 확실히 달라지는 것은 매립·소각 폐기물과 회수율이고, 탄소는 공법 선택(특히 구조체 절단)에 따라 감축도 증가도 됩니다.</p>
    <p class="caption muted">일괄 압쇄 대비 · 해체·처리 배출 변화에서 재활용으로 피한 배출 변화를 뺍니다.</p>
    ${scenarios.map(({ key, label, result }) => {
      const { carbon } = result;
      const emitted = carbon.emitted - baseline.emitted;
      const avoided = carbon.creditTotal - baseline.creditTotal;
      const net = carbon.net - baseline.net;
      const method = carbon.method - baseline.method;
      const reason = net >= 0.005 && emitted > 0 && avoided > 0
        ? "재활용으로 더 줄인 배출량보다 해체·처리에서 늘어난 배출량이 큽니다."
        : net <= -0.005 && emitted > 0 && avoided > 0
          ? "해체·처리에서 늘어난 배출량보다 재활용으로 더 줄인 배출량이 큽니다." : "";
      return `<div data-scenario="${key}">
        <dl aria-label="${esc(label)}의 탄소 변화">
          ${metric("해체·처리 배출 (C)", emitted)}
          ${metric("재활용으로 피한 배출 (D)", avoided)}
          ${metric("순배출 변화 (C + D)", net)}
        </dl>
        ${reason || method >= 0.005 ? `<p>${reason}${method >= 0.005 ? ` 구조체 공법에 따른 추가 배출은 ${num(method, 2)}tCO₂입니다.` : ""}</p>` : ""}
      </div>`;
    }).join("")}
  </section>`;
}

/* ---------------- AI 추천 ---------------- */
// 단계 1~4는 사이트 계산(즉시·결정적), 단계 5는 LLM 에이전트(도구 호출). 서버가 없거나 실패하면 규칙 기반 요약.
const rawCaseById = new Map(validationDoc.cases.map(c => [c.id, c]));
const AI_ENDPOINT_KEY = "rc.aiEndpoint";
let aiEndpoint = store.getItem(AI_ENDPOINT_KEY) ?? aiConfig.endpoint ?? "";
let aiRun = { key: "", running: false, steps: [], final: null, ctx: null, pick: null };
let aiServer = { checked: "", ok: null, model: "", providers: null };
const AI_PROVIDER_KEY = "rc.aiProvider";
let aiProvider = PROVIDERS[store.getItem(AI_PROVIDER_KEY)] ? store.getItem(AI_PROVIDER_KEY) : "gemini";
// 이전 Worker(Gemini 전용)는 providers를 돌려주지 않는다.
const providerInfo = key => aiServer.providers?.[key] ?? (key === "gemini" && aiServer.ok ? { ready: true, model: aiServer.model } : { ready: false, model: "" });
let aiEndpointError = "";
const aiSleep = ms => new Promise(resolve => setTimeout(resolve, ms));
// 결과 비교 카드에서 순위 기준(objective)을 바꿔도 AI 추천은 유지되도록 기준은 키에서 뺀다.
const aiKeyOf = d => [state.site, state.blastAllowed, state.asbestosStatus, state.sortScope, state.environmentalBudgetPct, d.q.floors, Math.round(d.q.area_m2 ?? 0), d.plans.options.length, Math.round(d.plans.crush.total), JSON.stringify(state.p)].join("|");
// AI가 고른 조합을 현재 계산 결과에서 찾는다(입력이 바뀌었으면 없음).
function aiPickOption(d) {
  const pick = aiRun.pick;
  if (!pick || !d?.plans || aiRun.key !== aiKeyOf(d)) return null;
  return d.plans.options.find(o => o.label === pick.label) ?? (d.plans.candidates ?? []).find(o => o.label === pick.label) ?? pick.option;
}
const LEVEL_LABEL = { must: "법·안전", caution: "공법·현장", data: "데이터·입력" };
const STATUS_ICON = { ok: "✓", warn: "!", todo: "□" };

function aiContext(d) {
  const q = d.q, target = targetOf(q);
  const cases = allCases().map(c => ({ ...rawCaseById.get(c.id), ...c }));
  const similar = similarCases(target, cases, 3);
  const items = checklist({ q, plans: d.plans, similar, review: d.review });
  const ranked = [...(d.plans.candidates ?? d.plans.options)].sort((a, b) => a.total - b.total);
  const candidates = candidateRows([
    { tag: "순비용 최소", option: d.recommendations.cost },
    { tag: "재활용 최대", option: d.recommendations.recovery },
    { tag: "환경·회수 절충", option: d.environmental?.option },
    { tag: "탄소 최소", option: d.recommendations.carbon },
    ...ranked.slice(0, 5).map(option => ({ tag: "", option })),
  ], d.plans.crush);
  const rulePick = d.environmental?.option ?? d.recommendations.cost;
  return { q, p: state.p, objective: state.objective, target, cases, similar, items, candidates, crush: d.plans.crush,
    pick: rulePick ? { option: rulePick, crush: d.plans.crush } : null, summary: buildingSummary(q, d.review), digest: planDigest(d.plans, 5) };
}

function aiStepBody(step, ctx) {
  if (step.id === "building") {
    const s = ctx.summary;
    const cell = (k, v) => `<div><span>${k}</span><b>${esc(v ?? "미상")}</b></div>`;
    return `<div class="ai-facts">${cell("구조", s.structure)}${cell("층수", s.floors ? s.floors + "층" + (s.basement_floors ? ` (지하 ${s.basement_floors})` : "") : null)}${cell("연면적", s.area_m2 ? num(s.area_m2) + "㎡" : null)}${cell("높이", s.height_m ? s.height_m + "m" : null)}${cell("대지 여건", s.site)}${cell("석면", s.asbestos)}</div>`;
  }
  if (step.id === "cases") {
    if (!ctx.similar.length) return `<p class="muted">비교할 수 있는 사례가 없습니다. 검증·보정 화면에서 사례를 추가하세요.</p>`;
    return `${ctx.similar[0].weak ? `<p class="ai-weak-note"><b>비슷한 사례가 없습니다.</b> 유사도 ${Math.round(SIMILAR_MIN * 100)}% 이상인 사례가 없어, 아래는 가장 가까운 참고 사례입니다. 추천은 물량·단가 계산으로 판단합니다.</p>` : ""}<ol class="ai-cases">${ctx.similar.map(c => `<li${c.weak ? ' class="is-weak"' : ""}>
      <div class="ai-case-head"><b>${esc(c.name)}${c.weak ? ' <span class="ai-weak-tag">참고</span>' : ""}</b><span class="ai-sim"><i style="width:${Math.round(c.similarity * 100)}%"></i></span><span class="mono">${Math.round(c.similarity * 100)}%</span></div>
      <p>${esc(c.approach)}${c.total_days ? ` · 계획 ${num(c.total_days)}작업일` : ""}${c.structure_days ? ` (구조체 ${num(c.structure_days)}일)` : ""}</p>
      ${c.methods?.length || c.asbestos ? `<p class="ai-plan-facts">${c.methods?.length ? `<span>계획 공법 <b>${esc(c.methods.join("·"))}</b></span>` : ""}${c.asbestos ? `<span>석면 <b>${esc(c.asbestos)}</b></span>` : ""}${c.adjacent_min_m ? `<span>인접 이격 <b>${num(c.adjacent_min_m, 1)}m~</b></span>` : ""}${c.waste_plan_t ? `<span>계획 폐기물 <b>${esc(Object.entries(c.waste_plan_t).map(([k, v]) => `${k} ${num(v)}t`).join(", "))}</b></span>` : ""}</p>` : ""}
      ${c.actual ? `<p class="ai-actual"><span>실적</span>${c.actual.direct_manwon ? `직접공사비 ${num(c.actual.direct_manwon)}만원` : ""}${c.actual.waste_increase_pct != null ? ` · 폐기물 설계 대비 ${c.actual.waste_increase_pct >= 0 ? "+" : ""}${c.actual.waste_increase_pct}%` : ""}${c.actual.scope ? ` · ${esc(c.actual.scope)}` : ""}</p>` : ""}
      <p class="caption">${c.reasons.map(r => `<span class="ai-reason${r.close ? " is-close" : ""}">${esc(r.label)} ${esc(r.text)}</span>`).join("")}</p></li>`).join("")}</ol>
      <p class="caption muted">사례 ${num(ctx.cases.length)}건 중 연면적·층수·구조·높이·대지 여건의 가중 거리로 찾았습니다. 사례가 적어 유사도는 참고용이며, ${Math.round(SIMILAR_MIN * 100)}% 미만은 ‘참고’로 표시합니다. 완료 공사 실적은 ${num(ctx.cases.filter(c => c.actual).length)}건입니다.</p>`;
  }
  if (step.id === "methods") {
    const g = ctx.digest;
    return `<p>${num(g.combinations)}개 조합을 계산했습니다 (${esc(g.objective)} 기준).</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>순위</th><th>조합</th><th class="r">압쇄 대비</th><th class="r">회수율</th><th class="r">공기</th></tr></thead><tbody>
      ${g.top.slice(0, 3).map((o, i) => `<tr${i === 0 ? ' class="rank-best"' : ""}><td>${i + 1}</td><td>${esc(o.label)}</td><td class="r mono">${o.vs_crush_manwon >= 0 ? "+" : "−"}${num(Math.abs(o.vs_crush_manwon))}만</td><td class="r mono">${o.recovery_pct}%</td><td class="r mono">${o.days}일</td></tr>`).join("")}
      </tbody></table></div>`;
  }
  if (step.id === "checklist") {
    const shown = ctx.items.slice(0, step.count ?? ctx.items.length);
    return `<ul class="ai-check">${shown.map(it => `<li class="is-${it.status}"><i aria-hidden="true">${STATUS_ICON[it.status]}</i><div><b>${esc(it.title)}</b> <span class="ai-level">${LEVEL_LABEL[it.level]}</span><p>${esc(it.detail)}</p><span class="caption muted">${esc(it.basis)}</span></div></li>`).join("")}</ul>`;
  }
  if (step.id === "agent") {
    const calls = (step.calls ?? []).map(c => `<li class="${c.done ? "is-done" : ""}">${esc(TOOL_LABEL[c.name] ?? c.name)}${Object.keys(c.args).length ? ` <span class="muted">${esc(Object.entries(c.args).map(([k, v]) => `${k}=${v}`).join(", "))}</span>` : ""}${c.summary ? ` → ${esc(c.summary)}` : ""}</li>`).join("");
    return calls ? `<ul class="ai-calls">${calls}</ul>` : `<p class="muted">${step.status === "run" ? "자료를 보내고 답을 기다리는 중…" : ""}</p>`;
  }
  return "";
}

function aiRunHtml() {
  const { steps, final, ctx } = aiRun;
  if (!steps.length) return "";
  return `<ol class="ai-steps">${steps.map((step, i) => `<li class="ai-step is-${step.status}">
      <div class="ai-step-head"><span class="ai-dot">${step.status === "done" ? "✓" : i + 1}</span><b>${esc(step.title)}</b>${step.status === "run" ? '<span class="ai-spin" aria-label="진행 중"></span>' : ""}</div>
      ${step.status !== "wait" ? `<div class="ai-step-body">${aiStepBody(step, ctx)}</div>` : ""}</li>`).join("")}</ol>
    ${final ? `<section class="card ai-final"><div class="ai-final-head"><h2>최종 AI 추천안</h2><span class="ai-badge ${final.source === "ai" ? "is-ai" : ""}">${final.source === "ai" ? `${esc(PROVIDERS[final.provider] ?? "AI")}${final.model ? " · " + esc(final.model) : ""}` : "규칙 기반 요약"}</span></div>
      ${final.note ? `<p class="audit-warn">${esc(final.note)}</p>` : ""}
      ${aiRun.pick ? `<div class="ai-pick"><span>결과 비교에 넣은 조합</span><b>${esc(aiRun.pick.label)}</b>${aiRun.pick.reason ? `<p>${esc(aiRun.pick.reason)}</p>` : ""}<button type="button" class="btn btn-primary btn-sm" data-tab="compare" data-result-focus="ai">결과 비교에서 보기 ↗</button></div>` : ""}
      <div class="ai-md">${final.html}</div>
      <p class="caption muted">숫자는 사이트 계산과 사례 DB에서 나온 값이고, AI는 근거를 모아 설명만 합니다. 법령·허가 판단은 관할 허가권자 확인이 필요합니다.</p></section>` : ""}`;
}
function aiPaint() { const box = $("#ai-run"); if (box) box.innerHTML = aiRunHtml(); }

// 진행률 막대: 단계 목록과 따로 그려서 0.2초마다 숫자와 막대만 바꾼다.
let aiTicker = null;
function aiProgressState() {
  const p = aiRun.progress;
  if (!p) return null;
  const agent = aiRun.steps.find(step => step.id === "agent");
  const calls = agent?.calls ?? [];
  const callsDone = calls.filter(call => call.done).length;
  const pct = Math.max(p.pct ?? 0, aiProgress({
    phase: agent && agent.status !== "done" ? "agent" : "local",
    localDone: aiRun.steps.filter(step => step.id !== "agent" && step.status === "done").length, localTotal: 4,
    callsDone, waitingMs: performance.now() - (p.since ?? performance.now()), done: !aiRun.running,
  }));
  p.pct = pct;
  const running = [...calls].reverse().find(call => !call.done);
  const last = calls.at(-1);
  const label = !aiRun.running ? "분석 완료"
    : agent && agent.status !== "done" ? (running ? `AI가 ${TOOL_LABEL[running.name] ?? running.name} 중`
      : last ? (last.name === "choose_plan" ? "AI가 최종 추천안을 쓰는 중" : `AI가 ‘${TOOL_LABEL[last.name] ?? last.name}’ 결과를 검토하는 중`) : "AI에 건물 자료를 보내는 중")
      : aiRun.steps.at(-1)?.title ?? "준비 중";
  return { pct, label, seconds: ((p.end ?? performance.now()) - p.start) / 1000 };
}
function aiProgressHtml() {
  const s = aiProgressState();
  if (!s) return "";
  return `<div class="ai-progress-head"><b data-ai-progress-label>${esc(s.label)}</b><span><span data-ai-progress-pct>${s.pct}%</span> · <span data-ai-progress-time>${s.seconds.toFixed(0)}초</span></span></div>
    <div class="ai-progress-track" role="progressbar" aria-label="AI 분석 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.pct}"><i style="width:${s.pct}%"></i></div>`;
}
function aiProgressPaint() {
  const box = $("#ai-progress");
  const s = aiProgressState();
  if (!box || !s) return;
  box.classList.toggle("is-done", !aiRun.running);
  if (!box.firstChild) { box.innerHTML = aiProgressHtml(); return; }
  box.querySelector("[data-ai-progress-label]").textContent = s.label;
  box.querySelector("[data-ai-progress-pct]").textContent = `${s.pct}%`;
  box.querySelector("[data-ai-progress-time]").textContent = `${s.seconds.toFixed(0)}초`;
  const track = box.querySelector("[role=progressbar]");
  track.setAttribute("aria-valuenow", String(s.pct));
  track.firstElementChild.style.width = `${s.pct}%`;
  const button = $('[data-act="ai-run"]');
  if (button && aiRun.running) button.textContent = `분석 중 ${s.pct}%`;
}

async function startAi(d) {
  const key = aiKeyOf(d);
  const ctx = aiContext(d);
  aiRun = { key, running: true, steps: [], final: null, ctx, pick: null, progress: { start: performance.now(), since: performance.now(), pct: 0 } };
  clearInterval(aiTicker);
  aiTicker = setInterval(aiProgressPaint, 200);
  const rulePick = reason => ctx.pick && { label: ctx.pick.option.label, option: ctx.pick.option, source: "rule", reason };
  const RULE_REASON = `환경·회수 절충 규칙(순비용 최소안 대비 추가 비용 ${num(state.environmentalBudgetPct)}% 안에서 탄소를 줄이고 회수율을 지키는 조합)으로 고른 후보입니다.`;
  const alive = () => aiRun.key === key && aiRun.ctx === ctx;
  const add = (id, title) => { const step = { id, title, status: "run" }; aiRun.steps.push(step); aiPaint(); return step; };
  const done = step => { step.status = "done"; aiPaint(); };
  render();
  try {
    for (const [id, title] of [["building", "IFC에서 건물 정보 읽기"], ["cases", "해체계획서 사례 DB에서 비슷한 현장 찾기"], ["methods", "부재별 공법 조합 계산"]]) {
      const step = add(id, title);
      await aiSleep(500); if (!alive()) return;
      done(step);
    }
    const check = add("checklist", "주의사항 점검");
    for (let i = 1; i <= ctx.items.length; i++) { check.count = i; aiPaint(); await aiSleep(140); if (!alive()) return; }
    done(check);
    const fallback = () => mdToHtml(fallbackReport(ctx));
    if (!aiEndpoint) {
      aiRun.pick = rulePick(RULE_REASON);
      aiRun.final = { html: fallback(), source: "rule", note: "AI 서버가 연결되지 않아 규칙 기반 요약을 보여줍니다. 아래 'AI 서버 설정'에서 Worker 주소를 넣으면 Gemini나 Claude가 판단합니다." };
    } else {
      const agent = add("agent", "AI가 근거를 모아 종합 판단");
      aiRun.progress.since = performance.now();
      agent.calls = [];
      try {
        const provider = aiProvider, model = providerInfo(provider).model;
        const { text, choice } = await runAgent({ endpoint: aiEndpoint, ctx, provider, onEvent: ev => {
          if (!alive()) return;
          aiRun.progress.since = performance.now();
          if (ev.type === "tool") agent.calls.push({ name: ev.name, args: ev.args, done: false });
          if (ev.type === "tool-done") {
            const call = [...agent.calls].reverse().find(c => c.name === ev.name && !c.done);
            if (call) { call.done = true; call.summary = ev.result?.best?.label ?? (Array.isArray(ev.result) ? `${ev.result.length}건` : ""); }
          }
          aiPaint();
        } });
        if (!alive()) return;
        done(agent);
        const row = choice && ctx.candidates.find(c => c.id === choice.id);
        aiRun.pick = row ? { label: row.label, option: row.option, source: "ai", provider, reason: choice.reason } : rulePick(RULE_REASON);
        aiRun.final = { html: mdToHtml(text), source: "ai", provider, model, note: row ? "" : "AI가 후보를 지정하지 않아 결과 비교에는 규칙 기반 후보를 넣었습니다." };
      } catch (error) {
        if (!alive()) return;
        agent.status = "done";
        aiRun.pick = rulePick(RULE_REASON);
        aiRun.final = { html: fallback(), source: "rule", note: `AI 서버 응답 실패(${error.message}) — 규칙 기반 요약으로 대신합니다.` };
      }
    }
  } finally {
    if (alive()) {
      aiRun.running = false;
      aiRun.progress.end = performance.now();
      clearInterval(aiTicker);
      if (state.tab === "ai") render();
    }
  }
}

async function checkAiServer() {
  if (!aiEndpoint) { aiServer = { checked: "", ok: null, model: "", providers: null }; return; }
  if (aiServer.checked === aiEndpoint) return;
  aiServer = { checked: aiEndpoint, ok: null, model: "", providers: null };
  try {
    const res = await fetch(aiEndpoint, { method: "GET" });
    const data = await res.json();
    aiServer = { checked: aiEndpoint, ok: res.ok && data.ok === true, model: data.model ?? "", providers: data.providers ?? null };
    if (aiServer.ok && !providerInfo(aiProvider).ready) {
      const ready = Object.keys(PROVIDERS).find(key => providerInfo(key).ready);
      if (ready) aiProvider = ready;
    }
  } catch { aiServer = { checked: aiEndpoint, ok: false, model: "", providers: null }; }
  if (state.tab === "ai") render();
  else drawingPaint();
}

function aiTab(d) {
  if (!d) return empty();
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  checkAiServer();
  const stale = aiRun.steps.length && !aiRun.running && aiRun.key !== aiKeyOf(d);
  const current = providerInfo(aiProvider);
  const serverLabel = !aiEndpoint ? "AI 서버 미연결 (규칙 기반 요약)" : aiServer.ok === true
    ? (current.ready ? `${PROVIDERS[aiProvider]} 연결됨${current.model ? " · " + current.model : ""}` : `${PROVIDERS[aiProvider]} 키가 Worker에 없음`)
    : aiServer.ok === false ? "AI 서버에 연결할 수 없음" : "AI 서버 확인 중…";
  const providerSeg = aiEndpoint && aiServer.ok ? `<div class="seg ai-provider" role="group" aria-label="AI 모델">${Object.entries(PROVIDERS).map(([key, label]) => {
    const info = providerInfo(key);
    return `<button type="button" class="btn btn-sm ${aiProvider === key ? "btn-secondary" : "btn-outline"}" data-act="ai-provider" data-v="${key}" aria-pressed="${aiProvider === key}" ${info.ready && !aiRun.running ? "" : "disabled"} title="${info.ready ? esc(info.model) : "Worker에 키가 없습니다"}">${label}</button>`;
  }).join("")}</div>` : "";
  return `<section class="card workspace-panel ai-intro">
      <div class="ai-intro-row">
        <div><h2>IFC → 유사 사례 → 공법 → 체크리스트 → AI 추천안</h2>
          <p class="muted">사례 ${num(allCases().length)}건과 ${num(d.plans.options.length)}개 공법 조합을 근거로 판단합니다.</p>
          <p class="ai-server ${aiServer.ok === true && current.ready ? "is-ok" : ""}"><i aria-hidden="true"></i>${esc(serverLabel)}</p>
          ${providerSeg}</div>
        <button type="button" class="btn btn-ai" data-act="ai-run" ${aiRun.running ? "disabled" : ""}>${AI_SPARK}${aiRun.running ? `분석 중 ${aiProgressState()?.pct ?? 0}%` : aiRun.steps.length ? "다시 분석" : "AI 분석 시작"}</button>
      </div>
      ${stale ? `<p class="audit-warn">입력이 바뀌었습니다. 다시 분석하면 새 조건으로 판단합니다.</p>` : ""}
      <details class="ai-settings"${aiEndpointError || !aiEndpoint ? " open" : ""}><summary>AI 서버 설정</summary>
        <label>Cloudflare Worker 주소 <input id="ai-endpoint" type="url" placeholder="https://reclaim-ai.계정명.workers.dev" value="${esc(aiEndpoint)}"></label>
        <button type="button" class="btn btn-outline btn-sm" data-act="ai-endpoint-save">저장</button>
        ${aiEndpointError ? `<p class="audit-warn">${esc(aiEndpointError)}</p>` : ""}
        <p class="caption muted">API 키는 Worker에만 저장되고 이 사이트에는 들어가지 않습니다. 주소는 이 브라우저에만 저장됩니다. 설정 방법은 저장소의 worker/README.md를 보세요.</p>
      </details>
    </section>
    <div id="ai-progress" class="ai-progress${aiRun.running ? "" : " is-done"}">${aiProgressHtml()}</div>
    <div id="ai-run" aria-live="polite">${aiRunHtml()}</div>`;
}

// 환경 효과 카드: 같은 조합을 가리키는 추천 카드는 하나로 합치고, 받지 않은 AI 추천은 안내 카드로 둔다.
function impactCardScenarios(d, alternatives) {
  const seen = new Map();
  const cards = [];
  for (const entry of alternatives) {
    if (!entry.result) { cards.push(entry); continue; }
    const same = entry.key === "manual" ? null : seen.get(entry.result);
    if (same) { same.also.push(entry.label); continue; }
    const card = { ...entry, also: [] };
    if (entry.key !== "manual") seen.set(entry.result, card);
    cards.push(card);
  }
  return cards;
}

const impactFrameOptions = () => ({ area: state.area > 0 ? state.area : 0, treePerYear: state.p.co2_tree_per_year, carPerYear: state.p.co2_car_per_year, fmt: (v, digits) => num(v, digits) });
const impactCostShare = (crush, result) => crush.total > 0 ? (result.total - crush.total) / crush.total : 0;
const arrowPct = (value, digits = 0, unit = "%") => Math.abs(value) < 0.5 * 10 ** -digits ? `― 0${unit}` : `${value < 0 ? "▼" : "▲"} ${num(Math.abs(value), digits)}${unit}`;

function impactChip(name, text, good) {
  return `<span class="impact-chip${good ? " is-good" : ""}"><span>${name}</span><b>${text}</b></span>`;
}

function impactLeverText(d, key, plan, result, crush) {
  const lever = impactLever(plan, result, d.plans.all);
  const p = state.p;
  if (lever) {
    const m = impactMetrics(crush, lever.option.result);
    const cost = `순비용 ${signedMeasure(impactCostShare(crush, lever.option.result) * 100, 0, "%")}`;
    if (lever.kind === "structure") return { lead: "구조체를 압쇄로 두면", text: `탄소 ${signedMeasure(m.carbon.change, 1, " t")}, ${cost}`, change: m.carbon.change };
    return { lead: "내장 마감재까지 분리하면", text: `혼합폐기물 ${signedMeasure(m.residue.share * 100, 0, "%")}, 탄소 ${signedMeasure(m.carbon.change, 1, " t")}, ${cost}`, change: m.carbon.change, waste: m.residue.share };
  }
  // 금속 재활용 이득이 감축의 대부분이면 압쇄 현장 고철 회수율 가정이 결과를 좌우한다.
  const steelGain = result.carbon.credit.steel - crush.carbon.credit.steel;
  if (key === "manual" || !(steelGain > 0.005) || !(p.rec_scrap_crush < p.rec_scrap_sel)) return null;
  const same = { ...p, rec_scrap_crush: p.rec_scrap_sel };
  const change = costScenario({ ...d.q, plan }, same, "selective").carbon.net - costScenario({ ...d.q, plan: undefined }, same, "crush").carbon.net;
  return { lead: `압쇄 현장도 고철을 ${num(p.rec_scrap_sel * 100, 0)}% 회수하면`, text: `탄소 ${signedMeasure(change, 1, " t")}`, change };
}

function impactCards(d, alternatives, active, frame) {
  const { crush } = d.plans;
  const cards = impactCardScenarios(d, alternatives);
  const bestRate = Math.max(...cards.filter(c => c.result).map(c => c.result.recovery.rate));
  const html = cards.map(({ key, label, result, also = [] }) => {
    if (!result && key === "ai") return `<div class="impact-card impact-card-ai">
      <span class="impact-scenario-label">${esc(label)}</span>
      <span class="impact-card-plan muted">아직 받지 않았습니다</span>
      <p class="impact-verdict">비슷한 해체 사례로 균형 잡힌 조합을 골라 드려요</p>
      <ul><li>해체계획서 사례 중 비슷한 건물 비교</li><li>석면·인접 건물 등 체크리스트 반영</li><li>폐기물·회수율·탄소·비용을 함께 판단</li></ul>
      <button type="button" class="btn btn-ai" data-tab="ai">${AI_SPARK}AI 추천 공법 받기 ↗</button>
    </div>`;
    if (!result) return `<label class="impact-scenario result-card-unavailable">
      <input type="radio" name="impact" id="impact-${key}" value="${key}" disabled>
      <span class="impact-scenario-label">${esc(label)}</span><span class="caption muted">조건 충족안 없음</span>
    </label>`;
    const plan = key === "manual" ? d.manualPlan : resultOption(d, key)?.plan;
    const planName = key === "manual" ? (d.manualPlan.structureByElement ? "IFC 부재별 공법 배치"
      : d.manualPlan.structureBySegment ? "직접 지정한 층별 공법" : planLabel(d.manualPlan)) : resultOption(d, key).label;
    const m = impactMetrics(crush, result);
    const costShare = impactCostShare(crush, result);
    const verdict = verdictLine(m, { costShare, bestRecovery: cards.length > 1 && result.recovery.rate >= bestRate - 1e-9 && m.recovery.diffPp >= 2 });
    const c = carbonFrame(m, frame, impactFrameOptions());
    const lever = plan ? impactLeverText(d, key, plan, result, crush) : null;
    const carbonPct = (m.carbon.shareOfBase ?? 0) * 100;
    const range = residueRangeText(crush, result, state.p, 2);
    return `<label class="impact-scenario impact-card">
      <input type="radio" name="impact" id="impact-${key}" value="${key}" ${key === active ? "checked" : ""}>
      <span class="impact-scenario-label">${esc(label)}${also.length ? `<span class="impact-card-also"> · ${esc(also.join("·"))}와 같은 조합</span>` : ""}</span>
      <span class="impact-card-plan">${esc(planName)}</span>
      <span class="impact-verdict">${esc(verdict)}</span>
      <span class="impact-carbon-box">
        <span>탄소 순배출</span>
        <strong class="${c.direction < 0 ? "is-good" : ""}">${esc(c.value)}</strong>
        <span>${esc(c.sub)}</span>
      </span>
      <span class="impact-chips">
        ${impactChip("혼합폐기물", arrowPct(m.residue.share * 100), m.residue.share <= -0.005)}
        ${impactChip("고품질 회수율", arrowPct(m.recovery.diffPp, 1, "%p"), m.recovery.diffPp >= 0.05)}
        ${impactChip("탄소", arrowPct(carbonPct), m.carbon.change <= -0.005 && carbonPct <= -0.5)}
        ${impactChip("순비용", arrowPct(costShare * 100), costShare <= -0.005)}
      </span>
      ${range ? `<span class="impact-scenario-range">혼합잔재 계수 범위 적용 시 ${range}</span>` : ""}
      ${lever ? `<span class="impact-lever"><b>바꾸면</b> · ${esc(lever.lead)} ${esc(lever.text)}</span>` : ""}
    </label>`;
  }).join("");
  return `<div class="impact-scenarios" role="group" aria-label="환경 효과 조합 선택" style="--impact-cols:${Math.max(1, cards.length)}">${html}</div>`;
}

// 발표용 결론 한 문장: 내가 고른 공법(일괄 압쇄가 아니면), 아니면 지금 선택한 카드 기준.
function impactConclusion(d, alternatives, active, frame) {
  const { crush } = d.plans;
  const manual = alternatives.find(({ key }) => key === "manual");
  const manualIsCrush = manual?.result && Math.abs(manual.result.total - crush.total) < 1 && Math.abs(manual.result.carbon.net - crush.carbon.net) < 0.005;
  const pick = manual?.result && !manualIsCrush ? manual : alternatives.find(({ key, result }) => key === active && result);
  if (!pick?.result) return "";
  const plan = pick.key === "manual" ? d.manualPlan : resultOption(d, pick.key)?.plan;
  const m = impactMetrics(crush, pick.result);
  const wasteDown = m.residue.share <= -0.005, recUp = m.recovery.diffPp >= 0.05;
  const waste = `혼합폐기물을 <b class="is-good">${num(-m.residue.share * 100, 0)}% 줄${recUp ? "이고" : "입니다"}</b>`;
  const rec = `고품질 회수율을 <b class="is-good">${num(m.recovery.diffPp, 1)}%p 높입니다</b>`;
  const first = wasteDown && recUp ? `${waste} ${rec}` : wasteDown ? waste : recUp ? rec : "혼합폐기물과 회수율이 일괄 압쇄와 거의 같습니다";
  const cause = carbonCause(m);
  const why = cause.kind === "tradeoff" || cause.kind === "method" ? "구조체 공법 장비 때문에 " : cause.kind === "credit" && m.carbon.change < 0 ? "금속·자재 재활용 덕분에 " : cause.kind === "residue" && m.carbon.change < 0 ? "잔재 감소로 " : "";
  const c = carbonFrame(m, frame, impactFrameOptions());
  const carbon = c.direction === 0 ? "탄소는 거의 그대로입니다" : `탄소는 ${why}<b${c.direction < 0 ? ' class="is-good"' : ""}>${esc(c.phrase ?? c.value)}</b>입니다`;
  const lever = plan ? impactLeverText(d, pick.key, plan, pick.result, crush) : null;
  const flips = lever && Math.sign(lever.change) !== Math.sign(m.carbon.change) && Math.abs(lever.change) >= 0.005;
  const tail = !lever ? "" : flips ? ` ${esc(lever.lead)} 탄소가 <b class="is-good">${lever.change < 0 ? "감축" : "증가"}</b>으로 돌아섭니다(${esc(lever.text)}).`
    : ` ${esc(lever.lead)} ${esc(lever.text)}입니다.`;
  const subject = pick.key === "manual" ? "내가 고른 공법은" : `${esc(pick.label)} 조합(${esc(resultOption(d, pick.key)?.label ?? "")})은`;
  return `<section class="impact-conclusion" aria-label="결론"><span class="impact-conclusion-tag">결론</span>
    <p>${subject} ${first}. ${carbon}.${tail}</p></section>`;
}

function impactFrameButtons(frame) {
  return `<div class="impact-frame"><span>탄소를 어떻게 볼까요</span>
    <div role="group" aria-label="탄소 표현 단위">${Object.entries(CARBON_FRAMES).map(([id, label]) =>
      `<button type="button" class="impact-frame-btn" data-act="impact-frame" data-v="${id}" aria-pressed="${id === frame}">${label}</button>`).join("")}</div></div>`;
}

function impactTab(d) {
  if (!d) return empty();
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  const { plans } = d, p = state.p;
  const { crush } = plans;
  const cc = crush.carbon;
  const lowCarbon = d.recommendations.carbon;
  const alternatives = comparisonScenarios(d);
  const scenarios = alternatives.filter(({ result }) => result);
  const shownCards = impactCardScenarios(d, alternatives).filter(({ result }) => result);
  const active = shownCards.some(({ key }) => key === state.impactFocus) ? state.impactFocus
    : shownCards.some(({ key }) => key === plans.objective) ? plans.objective : shownCards[0]?.key;
  const visibility = scenarios.map(({ key }) =>
    `.impact-view:has(#impact-${key}:checked) [data-scenario]:not([data-scenario="${key}"]){display:none}`).join("");
  const frame = Object.hasOwn(CARBON_FRAMES, state.impactCarbonFrame) ? state.impactCarbonFrame : "pct";
  const tiles = impactCards(d, alternatives, active, frame);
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
          ${row("혼합잔재 처리 (매립·소각 평균)", cc.residue, bc.residue, -1)}
          ${row(`운반 (C2 · ${num(cc.haulKm, 1)}km)`, cc.haul, bc.haul, -1)}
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
    <div class="workspace-heading impact-heading"><div><h1>환경 효과</h1><p class="lead">${esc(plans.baseline.label)}와 비교해 버려지는 폐기물, 다시 쓰는 자원, 탄소, 비용이 어떻게 달라지는지 봅니다.</p></div>${impactFrameButtons(frame)}</div>
    ${ifcBasisNotice(d)}
    ${impactConclusion(d, alternatives, active, frame)}
    ${tiles}
    <p class="caption muted impact-legend">▲▼는 일괄 압쇄 대비 변화이고, 파랑은 환경·비용에 유리한 방향입니다. 탄소 %는 일괄 압쇄 해체·처리 배출 ${num(crush.carbon.emitted, 1)} tCO₂ 대비, 순비용 %는 일괄 압쇄 순비용 대비입니다.</p>
    ${impactCarbonBalance(crush, scenarios, d.q.area_m2)}
    ${impactEquivalences(crush, scenarios, streamTons(d.q, p).t.concrete, d.q.area_m2, p.co2_tree_per_year, p)}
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
    <p class="caption muted">산정 항목은 대표 굴착기 연료(가동 시간 × ${num(p.co2_excavator_lph, 1)} L/h × ${num(p.co2_diesel_kg_per_l, 1)} kgCO₂/L), 구조체 공법 차이, 혼합잔재 처리(적용 계수 ${num(p.co2_mixed_residue * 1000, 1)} kgCO₂/t, ADEME 혼합 건설폐기물 폐기 단계 평균), 운반(C2: 처리비를 내고 반출하는 톤수 × ${num(crush.carbon.haulKm, 1)}km × ${num(p.co2_haul_kg_per_tkm, 3)} kgCO₂e/t·km)입니다. 운반거리는 ${crush.carbon.haulBasis === "input" ? "직접 입력한 값" : crush.carbon.haulBasis === "site" ? "현장 위치(행정동)에서 가까운 중간처리업체 3곳까지의 평균 도로거리" : `현장 위치를 고르지 않아 전국 기본값(행정동별 가까운 처리시설 3곳 평균의 인구 가중 중앙값, 범위 ${num(rates.params.haul_km_default.min, 1)}~${num(rates.params.haul_km_default.max, 1)}km)`}입니다. 매각 자재의 운반과 매립 메탄은 제외합니다. 혼합잔재 계수는 잔재 속 플라스틱 비율과 소각 비율에 따라 크게 달라지므로 ${num(rates.params.co2_mixed_residue.min * 1000, 1)}(전량 매립·장비 연료만)~${num(rates.params.co2_mixed_residue.max * 1000, 0)} kgCO₂/t 범위를 적용한 감축량을 함께 표시합니다. 재활용에 따른 1차 생산 대체 효과는 EN 15978의 모듈 D로 따로 표시합니다. 연면적당 감축량은 감축량(C + D) ÷ 연면적, 감축 1t당 비용은 일괄 압쇄 대비 순비용 차이 ÷ 감축량입니다. 참고 환산은 소나무의 연간 CO₂ 흡수량 ${num(p.co2_tree_per_year * 1000, 1)}kg/그루와 트럭 적재량 ${IMPACT_TRUCK_LOAD_TONS}t/대 기준입니다. 출처와 가정은 단가의 ‘탄소 (환경 효과)’에서 확인할 수 있습니다.</p>
    </details></div>`;
}

function paperLaborComparison(q, p) {
  const project = { ...q, labor: "paper", plan: { ...q.plan, finish: true } };
  const cases = [["표 3·4의 합계 차이", 0.025], ["천장·타일 범위를 맞춘 가정", 0.325]];
  return `<details class="card"><summary>논문 표 3·4 인력 품 비교</summary>
    <p class="caption muted">추천의 다른 공종은 유지하고 내장 마감재 분리를 켜서, 두 해석을 각각 일괄 압쇄와 비교합니다. 목공 추가 품은 두 경우 모두 공사면적 ㎡당 0.090인·일입니다.</p>
    <div class="table-wrap"><table class="tbl"><thead><tr><th scope="col">논문 품 적용</th><th scope="col" class="r">보통인부 (인·일/㎡)</th><th scope="col" class="r">내장재 추가 공수 (인·일)</th><th scope="col" class="r">순비용 차이</th><th scope="col" class="r">작업일 차이</th></tr></thead><tbody>${cases.map(([label, rate]) => {
      const parameters = { ...p, sel_extra_carpenter: 0.09, sel_extra_laborer: rate };
      const result = compare(project, parameters);
      return `<tr><th scope="row">${label}</th><td class="r">${num(rate, 3)}</td><td class="r">${num(selExtra(project, parameters).persons, 2)}</td><td class="r">${formatCostDifference(result.delta, true)}</td><td class="r">${num(result.deltaDays, 1)}일</td></tr>`;
    }).join("")}</tbody></table></div>
    <p class="caption muted">원문의 보통인부 합계는 1.015→1.040입니다. 표 4에 생략된 천장 모르타르 0.120과 바닥 타일 차이 0.180을 보태면 0.325가 됩니다. 이 값은 비교용 가정이며 저자 확인을 받지 않았습니다. <a href="https://doi.org/10.14190/JRCR.2023.11.3.251" target="_blank" rel="noopener">박지선 외(2023) 표 3·4</a></p>
  </details>`;
}

function extraLaborBasis(q, p, work) {
  const parts = [];
  if (q.plan?.finish) {
    if (work.method === "quantity") {
      const floorPd = work.woodFloor + work.pvcFloor;
      parts.push(`내장재 공통 범위 ${num(work.gross - floorPd, 2)} − 일반해체 ${num(work.baseline, 2)}인·일 (최소 0)`);
      if (floorPd > 0) parts.push(`분별안만 선철거하는 바닥재 ${num(floorPd, 2)}인·일`);
    } else {
      parts.push(`연면적 × (목공 ${num(p.sel_extra_carpenter, 3)} + 보통인부 ${num(p.sel_extra_laborer, 3)}인·일/㎡)`
        + (work.commonWindow > 0 ? ` − 공통 창호 ${num(work.commonWindow, 2)}인·일` : ""));
    }
  }
  if (q.plan?.services) parts.push(q.serviceSeparationPd == null
    ? `설비 회수 ${num(p.sel_service_pd_per_t, 2)}인·일/t (가정)` : `설비 회수 ${num(q.serviceSeparationPd, 2)}인·일 (현장 입력)`);
  if (q.plan?.metal) parts.push(q.metalSeparationPd == null
    ? `금속 선별 ${num(p.sel_metal_pd_per_t, 3)}인·일/t (가정)` : `금속 선별 ${num(q.metalSeparationPd, 2)}인·일 (현장 입력)`);
  return parts.length ? `(${parts.join(" + ")}) ÷ 작업조 ${num(p.crew_size)}명` : "추가 분리 작업 없음";
}

function evidenceTab(d) {
  if (!d) return empty();
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  if (d.ifcInputBasis?.materialsOnly) {
    const rows = [[d.plans.baseline.label, d.cmp.crush], ["내가 고른 기법", d.manualResult]];
    return `<section class="card workspace-panel"><h2>자재비 산정 근거</h2>${ifcBasisNotice(d)}
      <div class="table-wrap"><table class="tbl"><thead><tr><th>조합</th><th class="r">처리비</th><th class="r">매각수익</th><th class="r">자재 순비용</th></tr></thead><tbody>
        ${rows.map(([label, result]) => `<tr><th scope="row">${esc(label)}</th><td class="r">${num(result.disposal)}원</td><td class="r">${num(result.revenue)}원</td><td class="r">${num(result.total)}원</td></tr>`).join("")}
      </tbody></table></div><button class="btn btn-outline" data-act="scope-settings">공정·견적 입력</button></section>`;
  }
  const { q, cmp } = d, { crush, selective, delta, unpricedCuts } = cmp, p = state.p;
  const baselineChosen = d.plans.best.baseline;
  const cutBreakEven = concreteCutBreakEven(q, cmp);
  const vars = variables(rates);
  const better = delta < 0 ? "추천 조합" : "일괄 압쇄";
  const verdict = recommendationVerdict(d);
  const issues = [...new Set([...crush.issues, ...selective.issues])];
  const equality = Math.trunc(delta) === 0;
  const { hasUnpricedDisposal } = cmp;
  const steel = steelDismantling(q);
  const steelTiming = q.steelWork ? steelScheduleBasis(cmp) : null;
  const boardBreakEven = baselineChosen ? null : breakEvenBoardShare(q, p);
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
  const resinSwitch = baselineChosen ? null : breakEven(q, p, "net_resin", -1000000, 5000000);
  const mixLabel = { mineral: "건설폐재류", glass: "유리·타일", board: "보드", unknown: "미확인", none: "해당 없음" };
  const torn = baselineChosen ? [] : tornado(q, p, vars).filter(t => t.span > 1).slice(0, 10);

  const be = (baselineChosen ? [] : vars).map((v) => {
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
      <p>${baselineChosen ? "추천 조합은 일괄 압쇄입니다." : equality ? "두 방식의 순비용이 같습니다." : `<strong>${better}</strong>의 순비용이 ${formatCostDifference(Math.abs(delta))} 낮습니다.`} ${verdictBadge(verdict)}</p>
      <p class="caption">${verdictNote(verdict)}</p>
      <p class="caption muted">해체 범위 ${esc(d.comparisonScope)} · 공기 기준 압쇄 ${scheduleBasisLabel(crush.schedule)}${baselineChosen ? "" : ` / 추천 조합 ${scheduleBasisLabel(selective.schedule)}`}</p>
      ${q.cutPlanningStatus ? `<div class="row"><span>콘크리트 절단·인양 · ${esc(q.cutPlanningStatus)}${d.cutCandidates.length ? ` · IFC 검토 후보 ${num(d.cutCandidates.length)}개` : ""}</span><button class="btn btn-outline" data-act="cut-settings">절단 후보·견적 입력</button></div>` : ""}
      ${d.review.length ? `<details><summary>전체 공법 판단에 필요한 확인 항목 (${d.review.length}건)</summary><ul>${d.review.map(note => "<li>" + esc(note) + "</li>").join("")}</ul><button class="btn" data-act="scope-settings">모델·현장 조건 열기</button></details>` : ""}
      ${q.knownAsbestos ? `<p class="caption muted">계획서에 석면 함유 자재가 기록돼 있습니다. ${esc(q.knownAsbestos.source ?? "")}${q.finishAreaExclusions ? ` · 일반 마감재 추정에서 천장·벽 ${num(q.finishAreaExclusions.board,2)}㎡와 해당 바닥면 ${num(q.finishAreaExclusions.floor,2)}㎡를 제외했습니다.` : ""}</p>` : ""}
      ${(crush.total < 0 || selective.total < 0) && (d.planReference || steel.excluded || hasUnpricedDisposal) ? '<p class="caption muted">음수 순비용은 고철 등 매각수익이 현재 포함된 비용보다 크다는 뜻입니다. 별도 공사비를 반영하면 전체 순비용은 달라집니다.</p>' : ""}
      ${d.planReference ? `<p class="caption muted">포함 항목 기준 · 바닥 슬래브 해체 공기·장비비 미포함 · 석면 해체비 별도 (지붕 슬레이트 ${num(d.planReference.asbestosArea.roof)}㎡ · 천장 약 ${num(d.planReference.asbestosArea.ceiling)}㎡, 계획서 p.${d.planReference.asbestosPage})</p>
      <p class="caption muted">계획서 폐기물량 참고 (p.${d.planReference.wastePage}) · ${Object.entries(d.planReference.wasteTons).map(([key, tons]) => `${STREAM_LABEL[key]} ${num(tons)}t`).join(" · ")} · ${esc(d.planReference.wasteScope)}로 처리비 미반영. 처리비는 IFC 물량 기준입니다.</p>` : ""}
      <p class="caption muted">공수 기준 ${q.labor === "quantity" ? "자재별 작업량" : "논문의 면적당 차이 품"} · 폐콘크리트 성상 압쇄 ${gradeSharesLabel(crush.concreteGrades)}% · 추천 조합 ${gradeSharesLabel(selective.concreteGrades)}% · 비교용 성상 가정${q.transportCrush == null || q.transportSel == null ? " · 운반비 톤당 계약단가" : ""}</p>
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

      ${baselineChosen ? "" : `<p class="caption muted">비용 비교는 탐색 범위와 삼각분포를 사용합니다. ${simulationScope}.</p>`}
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
    ${comparisonThresholds(q, p, cmp, planExtra(q, p, q.plan))}
    ${paperLaborComparison(q, p)}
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
        <p class="caption muted">일괄 압쇄에 내장재 선분리를 추가하고 성상 가정만 바꿔 비용 구성의 차이를 비교합니다.</p>
        <ul>${Object.keys(CONCRETE_CASES).map(key => {
          const alternative = compare({ ...q, concreteCase: key, plan: { ...d.plans.baseline.plan, finish: true } }, p);
          const { selective: option, crush: base } = alternative;
          return `<li>${esc(CONCRETE_CASES[key].label)} · 압쇄 ${gradeSharesLabel(base.concreteGrades)}% · 분별 ${gradeSharesLabel(option.concreteGrades)}%${key === q.concreteCase ? " (현재 적용)" : ""} · 순비용 차이 ${formatCostDifference(alternative.delta, true)}
          <br><span class="muted">인건비 ${won(option.labor - base.labor)} · 장비비 ${won(option.equipment - base.equipment)} · 간접비 ${won(option.indirect - base.indirect)} · 처리비 ${won(option.disposal - base.disposal)} · 매각수익 변화 ${won(option.revenue - base.revenue)}</span></li>`;
        }).join("")}</ul>
      </details>
      ${concreteStudyTable()}
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th>적용 기준</th></tr></thead><tbody>
        ${estimateAssumptions(q, p, steelTiming, cmp).map(([item,basis]) => `<tr><td>${esc(item)}</td><td>${esc(basis)}</td></tr>`).join("")}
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
           ["structure", "구조체 해체", crush.schedule.research || selective.schedule.research ? "조사식 적용 시 연면적에 비례하는 작업일. 압쇄·발파의 변동 원단위를 각각 사용" : crush.cut.area > 0 || selective.cut.area > 0 ? "확인 공정표 또는 추정 구조체 일수와 실제 추가 작업일" : crush.schedule.cutting || selective.schedule.cutting ? "남은 압쇄 작업일 + 콘크리트 절단·인양 작업일" : q.equipment === "mixed" ? "두 장비의 가동시간 합계에서 확인된 동시 가동시간을 차감" : `면적식 ${num(crush.schedule.areaDays, 1)}일${q.structureFactor ? ` × 보정계수 ${num(q.structureFactor, 3)}` : ""}, 장비 생산성 기준 ${num(crush.schedule.volumeDays, 1)}일 중 큰 값`],
           ["finish", "마무리 (정리·비계 해체)", `${num(p.sched_finish_base, 1)} + 연면적 ÷ 1,000 × ${num(p.sched_finish_per_1000m2, 1)}`]]
          .map(([k, label, f]) => `<tr><td>${label}</td><td class="muted">${f}</td><td class="r">${k === "structure" ? "–" : num(crush.crews[k])}</td><td class="r">${num(crush.schedule[k], 1)}</td><td class="r">${k === "structure" ? "–" : num(crush.crews[k] * crush.schedule[k])}</td><td class="r">${num(selective.schedule[k], 1)}</td><td class="r">${k === "structure" ? "–" : num(selective.crews[k] * selective.schedule[k])}</td></tr>`).join("")}
        ${crush.schedule.research || selective.schedule.research ? `<tr><td>준비·기타 고정 공기</td><td class="muted">조사 고정일 중 가설·내부·마무리를 제외한 일수</td><td class="r">–</td><td class="r">${num(crush.schedule.preparation ?? 0, 1)}</td><td class="r">–</td><td class="r">${num(selective.schedule.preparation ?? 0, 1)}</td><td class="r">–</td></tr>` : ""}
        <tr><td>분리 추가 작업 (추천 조합)</td><td class="muted">${extraLaborBasis(q, p, work)}</td><td class="r">${num(p.crew_size)}</td><td class="r">–</td><td class="r">–</td><td class="r">${num(selective.schedule.selective, 1)}</td><td class="r">${num(selective.schedule.selective * p.crew_size, 1)}</td></tr>
        <tr><td>상시 작업유도·감시</td><td class="muted">전체 작업일</td><td class="r">${num(crush.crews.standing)}</td><td class="r">${num(crush.days, 1)}</td><td class="r">${num(crush.crews.standing * crush.days)}</td><td class="r">${num(selective.days, 1)}</td><td class="r">${num(selective.crews.standing * selective.days)}</td></tr>
        <tr><td>굴착기 연동 살수·신호</td><td class="muted">${crewOnWholeJob ? "전체 작업일" : "대당 평균 가동일"} · 굴착기 ${num(crush.crews.excavators)}대 × ${num(p.crew_per_excavator)}명/대</td><td class="r">${num(crush.crews.structure)}</td><td class="r">${num(crush.equipmentCrewDays, 1)}</td><td class="r">${num(crush.crews.structure * crush.equipmentCrewDays)}</td><td class="r">${num(selective.equipmentCrewDays, 1)}</td><td class="r">${num(selective.crews.structure * selective.equipmentCrewDays)}</td></tr>
      </tbody><tfoot><tr><td>공기 (작업일) · 총공수 (인·일)</td><td></td><td></td><td class="r">${num(crush.days, 1)}</td><td class="r">${num(persons(crush))}</td><td class="r">${num(selective.days, 1)}</td><td class="r">${num(persons(selective))}</td></tr></tfoot></table></div>
      ${(baselineChosen ? [[crush, "압쇄"]] : [[crush, "압쇄"], [selective, "추천 조합"]]).map(([result,label]) => result.schedule.sources?.total !== "estimate"
        ? `<p class="caption muted">${label} 전체 작업일 ${num(result.days,2)}일 · ${scheduleBasisLabel(result.schedule)}${Math.abs(result.schedule.phaseDifference ?? 0) > 0.01 ? " · 공종별 산정 일수 합계 " + num(result.schedule.phaseDays,2) + "일" : ""}</p>` : "").join("")}
      <p>구조체 공기 · 압쇄 ${num(crush.schedule.structure, 1)}일${baselineChosen ? "" : ` / 추천 조합 ${num(selective.schedule.structure, 1)}일`}. 굴착기 가동 · 압쇄 ${num(crush.excavatorHours, 1)}시간${baselineChosen ? "" : ` / 추천 조합 ${num(selective.excavatorHours, 1)}시간`}.</p>
      ${crush.schedule.cutting || selective.schedule.cutting ? `<p class="caption muted">기본 공정에 추가 반영한 절단·인양 일수 · 압쇄 ${num(crush.cut.daysApplied, 1)}일 / 분별 ${num(selective.cut.daysApplied, 1)}일. 도급 인력은 견적에 포함됩니다.</p>` : ""}
      <p class="caption muted">배치 인원은 천마산 p.38, 정선 p.65, 노량진 p.104의 계획을 참고했습니다. 구조체 기간에만 굴착기 연동 인원을 배치하고 관리자를 직접노무에서 제외하는 것은 팀 가정입니다. 천마산은 살수와 작업유도를 각각 전체 21일로 계획했습니다. 모델의 현장 조건에서 전체 작업일 배치도 비교할 수 있습니다.</p>
      <p class="caption muted" style="margin-top:8px">장비 방식은 ${EQUIPMENT[equipmentMode(q)]}입니다. 분별 추가 작업 ${num(selective.schedule.selective,1)}일과 병행률 ${num(q.overlap * 100,1)}%를 적용한 연장 추정은 ${num(selective.schedule.extension,1)}일입니다. 반영된 총 공기 차이는 ${num(cmp.deltaDays,1)}일입니다. IFC 창틀·유리 선철거 공수는 두 공법의 내부 철거에 포함됩니다.</p>
    </section>
    ${baselineChosen ? "" : `<div class="grid-2">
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
    <section class="card"><h2>민감도 (토네이도)</h2>${tornadoChart(torn, delta)}</section>`}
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
  const q = d?.q ?? { ...projectInputs(state), fixedComparison: true };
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
const reportManual = d => Boolean(d.manualResult && (d.ifcInputBasis ? state.reportUsesManual : $("#report-manual")?.checked));
const exportResult = (d, mode = "selective") => mode === "selective" && d.ifcInputBasis && reportManual(d) ? d.manualResult : d.cmp[mode];

function summary(d) {
  const { crush } = d.cmp;
  const selective = exportResult(d);
  const comparison = { crush, selective };
  const delta = selective.total - crush.total, deltaDays = selective.days - crush.days;
  const manual = d.ifcInputBasis && reportManual(d);
  const selectedLabel = manual ? "내가 고른 기법" : "추천 조합";
  const steelTiming = d.q.steelWork ? steelScheduleBasis(comparison) : null;
  const verdict = manual ? null : recommendationVerdict(d);
  const workdays = value => d.ifcInputBasis?.materialsOnly ? null : +value.toFixed(1);
  const ecoDeltas = d.environmental.deltas;
  const assessment = environmentalAssessment(d);
  return { revit_sheet_style: "readable-v1",
    comparison_scope: d.comparisonScope,
    comparison_review: d.review,
    included_cost_result: manual ? null : d.includedCostResult,
    ...(d.ifcInputBasis ? { ifc_method_input: {
      selected: manual ? "manual" : "recommended", materials_only: d.ifcInputBasis.materialsOnly,
      baseline_label: d.plans.baseline.label, selected_label: selectedLabel, selected_plan: manual ? d.manualPlan : d.plans.best.plan,
      unit_cost_source: "applied_rates", working_days: workdays(selective.days), recovery_rate: selective.recovery.rate,
      net_carbon_t: selective.carbon.net, recovery_t: selective.recovery.tons,
    } } : {}),
    schedule_basis: {
      label: (d.ifcInputBasis ? d.plans.baseline.label : "압쇄") + " " + scheduleBasisLabel(crush.schedule) + " / " + (d.ifcInputBasis ? selectedLabel : "추천") + " " + scheduleBasisLabel(selective.schedule),
      crush: crush.schedule.sources, selective: selective.schedule.sources,
    },
    area_basis: state.areaBasis ?? "field",
    ...(uploadedIfc() && state.reference ? { linked_plan: {
      source: state.reference.plan.source ?? null,
      scope: state.reference.scope,
      demolition_area_m2: planAreaFor(state.reference.plan, state.reference.scope, state.reference.scope) ?? null,
    } } : {}),
    asbestos: { status: d.q.asbestosStatus, plan: d.q.knownAsbestos, estimated_finish_exclusions_m2: d.q.finishAreaExclusions },
    revit_writeback: {
      total_elements: d.classified.length,
      numeric_id_elements: d.classified.filter(element => /^[1-9][0-9]*$/.test(String(element.tag ?? ""))).length,
    },
    source: state.source === "ifc" ? state.fileName : "area", area_m2: state.area, usage: state.usage, site: state.site, labor_method: d.q.labor,
    window_mode: d.q.windowMode ?? null, window_assumption: d.q.windowMode === "both" ? WINDOW_ASSUMPTION : null, window_glass_pd_per_m2: windowOpeningRate(d.q, state.p), frame_tons: { aluminum: d.q.alFrameTons ?? null, pvc: d.q.pvcFrameTons ?? null }, input_quantities: streamTons(d.q, state.p).t, rebar_estimated_t: streamTons(d.q, state.p).rebar, project_inputs: { ...projectInputs(state), equipment: d.q.equipment, labor: d.q.labor, finishBaseline: d.q.finishBaseline }, estimation_assumptions: Object.fromEntries(estimateAssumptions(d.q, state.p, steelTiming, comparison)), finish_areas_m2: d.q.finishAreas, applied_rates: state.p,
    service_salvage: selective.services,
    transport_input: { crush: d.q.transportCrush ?? null, selective: d.q.transportSel ?? null },
    transport_applied: { crush: crush.transport, selective: selective.transport },
    transport_quote_won: { crush: crush.transportQuote ?? null, selective: selective.transportQuote ?? null },
    concrete_cut: Object.fromEntries(concreteCutModes.map(([mode]) => [mode, comparison[mode].cut])),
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
    crush_days: workdays(crush.days), selective_days: workdays(selective.days), delta_days: workdays(deltaDays),
    environmental_alternative: {
      max_extra_pct: d.environmental.maxExtraPct, max_extra_won: d.environmental.maxExtraWon,
      recovery_retention_floor_pct: ENVIRONMENTAL_PLAN_RECOVERY_RETENTION * 100,
      max_recovery_gain_pp: d.environmental.maxRecoveryGainPp, required_recovery_gain_pp: d.environmental.requiredRecoveryGainPp,
      recovery_retained_pct: d.environmental.recoveryRetainedPct,
      reference_plan: d.environmental.reference?.plan ?? null, plan: d.environmental.option?.plan ?? null,
      comparison: ecoDeltas && d.ifcInputBasis?.materialsOnly ? { ...ecoDeltas, extraDays: null } : ecoDeltas, status: d.environmental.reason ?? "eligible",
      floor_methods: d.environmental.option ? floorPlanRows(d.floorSegments, d.environmental.option.plan) : [],
      floor_search: d.floorSearch ? { segment_count: d.floorSearch.segmentCount, evaluated: d.floorSearch.evaluatedCount,
        exhaustive: d.floorSearch.exhaustive, possible: Number.isFinite(d.floorSearch.configurationCount) ? d.floorSearch.configurationCount : null } : null,
      scenario_check: assessment && d.ifcInputBasis?.materialsOnly ? { ...assessment, additionalDays: null } : assessment,
    },
    recommendation_is_baseline: manual ? false : d.plans.best.baseline,
    p_selective_cheaper: verdict?.pBetter == null ? null : +verdict.pBetter.toFixed(4), cost_verdict: verdict?.key ?? null, simulation_finish_baseline_fixed: d.q.finishBaseline ?? null, seed: state.seed, estimate: true,
    input_issues: [...new Set([...crush.issues, ...selective.issues])],
    ...(state.planExample ? { plan_example: { source: state.plan.source, scope: state.plan.demolition?.scope, cost_note: state.planExample.costNote, asbestos_cost_excluded: state.plan.hazards?.asbestos === true } } : {}),
    concrete_intake_t: { crush: crush.concreteIntake, selective: selective.concreteIntake }, embedded_rebar_t: { crush: crush.embeddedRebar, selective: selective.embeddedRebar },
    concrete_grade_link: null,
    concrete_grade_shares: {
      crush: crush.concreteGrades.map(grade => grade.share),
      selective: selective.concreteGrades.map(grade => grade.share),
    },
    ...(d.planReference ? { plan_waste_reference: { ...d.planReference, disposalApplied: false, slabScheduleAndEquipmentIncluded: false, asbestosCostIncluded: false } } : {}),
    finish_takeoff: d.q.finishTakeoff ?? null,
    finish_mixed_reallocated_t: d.q.finishMixedReallocated ?? null,
    finish_routes: { crush: crush.finishRoutes, selective: selective.finishRoutes },
    structure_calibration_factor: d.q.structureFactor ?? null, unpriced_disposal: { crush: crush.unpricedDisposal, selective: selective.unpricedDisposal }, recommended: manual ? null : d.recommended, basis: d.basis };
}

function exportElementRows(d, mode = "selective") {
  const result = exportResult(d, mode);
  const rows = elementResults(d.classified, state.p, result.mixed.fee, d.q, result.mode, result);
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
const exportPlanKey = (d, row) => reportManual(d) ? row.manualKey : row.planKey;
const planChip = key => key ? `<span class="plan-chip"><i style="background:${MAP_COLOR[key]}"></i>${esc(MAP_LABEL[key])}</span>` : "–";

function planMethodsSummary(d) {
  const plan = reportManual(d) ? d.manualPlan : d.plans.best.plan;
  const totals = methodTotals(d.classified, plan);
  return {
    scenario: reportManual(d) ? "내 선택" : "추천 조합",
    sheet_layout: "separate-floor-sheets-v1",
    methods: MAP_KEYS.filter(({ key }) => totals.has(key)).map(({ key, label, color }) => ({
      key, label, color, count: totals.get(key).count, tons: +totals.get(key).tons.toFixed(3),
    })),
    // RC-04 오른쪽 칸(사이트 PDF (A1)과 같은 분석 결론 · 부재 그룹별 적용 공법 표)
    conclusion: (({ label, baseline, metrics, line, methods }) => ({ label, baseline, metrics, line, methods }))(conclusionData(d, reportManual(d))),
  };
}

// 해체 3D 시뮬레이션 영상: 공법 지도의 '해체 과정 재생' 전체를 화면 밖 1280×720 화면에서 그려 .avi로 받는다.
let videoJob = null;

function videoStatus(text) {
  if (videoJob) videoJob.text = text;
  const el = $("#video-status");
  if (el) el.textContent = text;
}

async function recordDemolitionVideo(d) {
  const model = state.model;
  const methods = methodById(d.classified, mapPlanOf(d));
  const timeline = guidedDemolitionTimeline(d.classified, methods, model.meshes, model.storeys ?? []);
  const [{ createViewer }, { recordPlaybackVideo, VIDEO }] = await Promise.all([
    import("./viewer3d.js?v=team-sync-20261212"), import("./demolition-video.js?v=speed-20261210")]);
  const box = Object.assign(document.createElement("div"), { style: `position:fixed;left:-20000px;top:0;width:${VIDEO.width}px;height:${VIDEO.height}px` });
  document.body.append(box);
  const viewer = createViewer(box, model, mapColorOf(methods), null,
    { width: VIDEO.width, height: VIDEO.height, animate: false, demolition: true, keepHidden: true, pixelRatio: 1 });
  const title = (state.fileName || "IFC 모델").replace(/\.ifc$/i, "");
  try {
    const { blob } = await recordPlaybackVideo({
      viewer, stages: timeline.stages, stageById: timeline.stageById, methods,
      colorOf: playback => mapColorOf(methods, playback),
      legend: MAP_KEYS.filter(({ key }) => [...methods.values()].includes(key) && !mapState.hidden.has(key)).map(({ label, color }) => ({ label, color })),
      title, scenario: mapScenarioLabel(d), canvas: document.createElement("canvas"),
      onStatus: videoStatus, isCancelled: () => Boolean(videoJob?.cancelled),
    });
    return { blob, name: `${title.replace(/[<>:"/\\|?*]/g, "_")}_해체시뮬레이션.avi` };
  } finally {
    viewer.dispose();
    box.remove();
  }
}

// 결론 보고서(인쇄 · PDF)와 A1 상세 보고서 RC-04가 같은 숫자와 부재별 공법 표를 쓴다.
function conclusionMethods(d, manual) {
  const plan = manual ? d.manualPlan : d.plans.best.plan;
  return [
    ...STRUCT_GROUPS.map(({ key, label }) => [label, manual ? manualStructureLabel(d, key) : structMethodLabel(plan.structure[key])]),
    ...(manual ? manualFloorOverrides(d) : floorPlanRows(d.floorSegments, plan)
      .filter(row => plan.structureBySegment?.[row.key]).map(row => [row.label, structMethodLabel(row.method)])),
    ...PLAN_GROUPS.map(({ key, label, on, off }) => [label, plan[key] ? on : off]),
  ];
}

function conclusionData(d, manual) {
  const result = manual ? d.manualResult : d.cmp.selective;
  const { crush } = d.cmp;
  const materials = d.ifcInputBasis?.materialsOnly;
  const recovery = (result.recovery.rate - crush.recovery.rate) * 100;
  return {
    label: manual ? "내 선택" : "추천 조합",
    baseline: d.plans.baseline.label,
    metrics: [
      [materials ? "자재 순비용 차이" : "예상 순비용 차이", won(result.total - crush.total)],
      ["고품질 회수율 변화", `${recovery >= 0 ? "+" : "−"}${num(Math.abs(recovery), 1)}%p`],
      ["예상 탄소 감축량", `${tco2(crush.carbon.net - result.carbon.net)} tCO₂`],
    ],
    line: `${materials ? "자재 순비용" : "예상 순비용"} ${mil(result.total, 2)}백만원 · 고품질 회수율 ${pct(result.recovery.rate)} · 공기 ${workdayLabel(d, result.days)}`,
    methods: conclusionMethods(d, manual),
  };
}

// pyRevit 설치 파일: 사이트와 같은 버전의 스크립트·매개변수 파일을 받는다.
// 버전은 assets/data/revit-files.json(스크립트 파일 지문)에서 읽는다. revit/ 파일이 바뀌면 자동으로 새 버전이 된다.
let REVIT_FILES_TAG = "latest";
let REVIT_FILES_DATE = "";
const REVIT_BUTTON_DIR = "ReClaim.extension/ReClaim.tab/해체분석.panel/비교시트.pushbutton";
const REVIT_FILES = [
  { src: "write_results.py", name: "script.py", zip: `${REVIT_BUTTON_DIR}/script.py`, title: "가져오기 스크립트",
    role: "Revit 부재에 결과를 기록하고 RC-01~ 시트(공법 3D·층별 평면도)를 만듭니다.",
    where: "비교시트.pushbutton 폴더의 script.py를 이 파일로 바꿉니다." },
  { src: "ReClaim_SharedParams.txt", name: "ReClaim_SharedParams.txt", zip: `${REVIT_BUTTON_DIR}/ReClaim_SharedParams.txt`, title: "공유 매개변수",
    role: "RC_PlanMethod, 중량, 처리비 같은 부재 매개변수 정의입니다.",
    where: "script.py와 같은 폴더에 둡니다. 스크립트가 자동으로 연결합니다." },
  { src: "ReClaim_IFC_UserPsets.txt", name: "ReClaim_IFC_UserPsets.txt", zip: "ReClaim_IFC_UserPsets.txt", title: "IFC 사용자 정의 속성 세트",
    role: ".rvt를 IFC로 다시 내보낼 때 해체 공법 속성이 사라지지 않게 합니다.",
    where: "Revit 파일 > 내보내기 > IFC > 설정 수정 > 특성 세트 > ‘사용자 정의 특성 세트 내보내기’에서 이 파일을 고릅니다." },
];
const revitReadme = () => `\ufeffReClaim pyRevit 설치 파일 (${REVIT_FILES_DATE} · ${REVIT_FILES_TAG})

1. ReClaim.extension 폴더를 pyRevit 확장 폴더에 넣습니다.
   - 이미 ReClaim.extension을 쓰고 있다면 같은 위치에 덮어씁니다.
   - 처음이면 pyRevit 설정 > Custom Extension Directories에 이 폴더가 있는 위치를 추가합니다.
2. pyRevit 탭에서 Reload를 누르면 ReClaim 탭 > 해체분석 > 비교시트 버튼이 보입니다.
3. 사이트 내보내기에서 'Revit용 결과 다운로드'로 받은 .reclaim.json을 비교시트 버튼으로 엽니다.
4. .rvt를 IFC로 다시 내보낼 때는 ReClaim_IFC_UserPsets.txt를
   IFC 설정 수정 > 특성 세트 > '사용자 정의 특성 세트 내보내기'에 지정합니다.

사이트가 업데이트되면 이 파일들도 다시 받아 바꿔 주세요.
`;

const revitVersionText = () => `항상 사이트에 올라간 최신 파일을 받습니다${REVIT_FILES_DATE ? ` (${REVIT_FILES_DATE} 갱신 · ${REVIT_FILES_TAG})` : ""}.`;

async function loadRevitFiles() {
  try {
    const res = await fetch("assets/data/revit-files.json", { cache: "no-cache" });
    if (!res.ok) return;
    const info = await res.json();
    if (typeof info.version === "string") REVIT_FILES_TAG = info.version;
    if (typeof info.updated === "string") REVIT_FILES_DATE = info.updated;
  } catch { /* 버전을 못 읽어도 다운로드는 된다 */ }
}

function revitKitSection() {
  return `<section class="card workspace-panel revit-kit"><div class="revit-kit-head"><div><h2>pyRevit 설치 파일</h2>
      <p class="caption muted">Revit에서 결과를 기록하고 시트를 만들 때 쓰는 파일입니다. ${revitVersionText()}</p></div>
      <button class="btn btn-primary" data-act="revit-kit">전체 받기 (ZIP) ↓</button></div>
    <div class="revit-kit-files">${REVIT_FILES.map(f => `<article class="revit-kit-file">
      <div><b>${f.title}</b><span class="mono">${f.name}</span></div>
      <p>${f.role}</p><p class="caption muted">${f.where}</p>
      <a class="btn btn-outline" href="revit/${f.src}?v=${REVIT_FILES_TAG}" download="${f.name}">받기 ↓</a>
    </article>`).join("")}</div>
    <p class="caption muted">ZIP에는 pyRevit 확장 폴더 구조(<span class="mono">ReClaim.extension › ReClaim.tab › 해체분석.panel › 비교시트.pushbutton</span>)와 설치 안내(README.txt)가 들어 있습니다.</p>
  </section>`;
}

// 머리글 'pyRevit 설치 파일' 메뉴: 처음 들어온 화면에서도 바로 받을 수 있게 한다.
function revitKitMenu() {
  return `<h3>pyRevit 설치 파일</h3>
    <p>Revit에서 해체 결과를 기록하고 RC 시트를 만들 때 필요한 파일입니다. ${revitVersionText()}</p>
    <button type="button" class="kit-zip" data-act="revit-kit">전체 받기 (ZIP) ↓</button>
    <ul>${REVIT_FILES.map(f => `<li><div><b>${f.title}</b><span>${f.name}</span></div>
      <a href="revit/${f.src}?v=${REVIT_FILES_TAG}" download="${f.name}">받기</a></li>`).join("")}</ul>
    <p>ZIP을 풀어 <b>ReClaim.extension</b> 폴더를 pyRevit 확장 폴더에 덮어쓰고 Reload 하세요. 자세한 순서는 ZIP 안 README.txt와 내보내기 화면에 있습니다.</p>`;
}

async function downloadRevitKit() {
  const files = await Promise.all(REVIT_FILES.map(async f => {
    const res = await fetch(`revit/${f.src}?v=${REVIT_FILES_TAG}`, { cache: "no-cache" });
    if (!res.ok) throw new Error(`${f.name}을(를) 받지 못했습니다 (${res.status}).`);
    return { name: f.zip, data: new Uint8Array(await res.arrayBuffer()) };
  }));
  const { makeZip } = await import("./zip.js?v=revit-kit-20261210");
  const zip = makeZip([...files, { name: "README.txt", data: revitReadme() }]);
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([zip], { type: "application/zip" })), download: "ReClaim_pyRevit.zip" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportTab(d) {
  if (!d) return empty() + revitKitSection();
  if (d.comparisonLimit) return planLimitNotice(d);
  if (d.openSteelFrame) return openSteelNotice(d);
  const res = state.source === "ifc" ? exportElementRows(d) : [];
  const count = d.classified.filter(element => /^[1-9][0-9]*$/.test(String(element.tag ?? ""))).length;
  const preview = res.filter(r => r.category !== "adjustment").sort((a, b) => b.revenue - a.revenue).slice(0, 12);
  preview.push(...res.filter(r => r.category === "adjustment"));
  const exportVerdict = recommendationVerdict(d);
  const sheet = (kind) => {
    const c = conclusionData(d, kind === "manual");
    const metric = ([label, value]) => `<div><small>${label}</small><strong>${value}</strong></div>`;
    return `<article class="export-sheet" data-scenario="${kind}">
      <div class="export-sheet-heading"><b>ReClaim</b><span>해체 공법 분석</span></div>
      <p class="caption muted">${esc(state.source === "ifc" ? state.fileName : state.usage)} · ${esc(d.comparisonScope)}</p>
      <h2>부재별 해체 계획<br>분석 결론</h2>
      <div class="export-metrics">${c.metrics.map(metric).join("")}</div>
      <div class="export-conclusion"><h3>${c.label} · ${esc(c.baseline)} 대비</h3>
        <p>${c.line}</p>
        ${kind === "recommended" ? `<p>${verdictBadge(exportVerdict)} ${verdictNote(exportVerdict)}</p>` : ""}
        ${d.review.length ? `<p class="caption muted">현장 자료 확인이 필요한 예상 결과입니다. 세부 사항은 분석 자료에서 확인할 수 있습니다.</p>` : ""}
      </div>
      <p class="caption muted">건물·부재 개요 · 부재별 공법 계획 · 결과 비교</p>
    </article>`;
  };
  return `${scenarioVisibility("export-workbench", "report")}
    <div class="workspace-heading"><div><h1>내보내기</h1><p class="lead">분석 결론을 보고서로 인쇄하거나 결과를 JSON으로 저장합니다.</p></div></div>
    ${ifcBasisNotice(d)}
    <div class="export-workbench">
      <section class="card workspace-panel export-preview"><h2>결론 미리보기</h2>
        ${sheet("recommended")}
        ${d.manualResult ? sheet("manual") : ""}
      </section>
      <section class="card workspace-panel export-settings"><h2>출력 설정</h2>
        <div class="export-options no-print">
          <h3>보고서에 사용할 조합</h3>
          ${d.manualResult ? scenarioPicker("report", "보고서 조합", d.ifcInputBasis && state.reportUsesManual) : "<p>추천 조합</p>"}
          <p class="caption muted">인쇄 창에서 ‘PDF로 저장’을 선택하면 보고서를 PDF로 저장할 수 있습니다.</p>
          <button class="btn btn-outline" data-scenario="recommended" data-act="print">보고서 인쇄 · PDF</button>
          <button class="btn btn-report" data-act="print-detail">PDF (A1) <small>표지 · 부재별 결과 · 공법 3D · 층별 평면도</small></button>
          <div class="plan-doc-box">
            <button class="btn btn-report btn-plan-doc" data-act="plan-doc-print">해체계획서 출력 · PDF <small>표준서식 14개 항목 + A1 도면 별첨</small></button>
            <button class="btn btn-outline btn-sm" data-act="plan-doc">해체계획서 고쳐 쓰기 (새 창)</button>
            <p class="caption muted">노란 칸(지번·시공사·매설물 등)은 ‘고쳐 쓰기’에서 직접 채운 뒤 출력하세요.</p>
          </div>
        </div>
        <div class="export-downloads no-print">
          <h3>결과 파일</h3>
          <button class="btn btn-primary" data-act="json">요약 JSON 다운로드 ↓</button>
          <p class="caption muted">${d.ifcInputBasis ? "요약 JSON, Revit용 파일과 CSV에는 위에서 고른 조합의 공법과 계산 결과가 들어갑니다."
            : state.source === "ifc" ? `요약 JSON은 추천 조합 기준이고, Revit용 파일과 CSV의 적용 공법은 ${d.manualResult ? "위에서 고른 보고서 조합" : "추천 조합"} 기준입니다.` : "JSON은 추천 조합 기준으로 저장됩니다."}</p>
          ${state.source === "ifc" ? `<button class="btn btn-outline" data-act="revit">Revit용 결과 다운로드</button>
          <button class="btn btn-outline" data-act="csv">부재별 결과 CSV <small>(Revit·엑셀용)</small></button>
          ${state.model?.meshes?.length ? `<button class="btn btn-outline" data-act="seq-csv">Navisworks TimeLiner CSV ↓ <small>(단계별 공정표)</small></button>
          <button class="btn btn-outline" data-act="seq-csv-el">Navisworks TimeLiner CSV ↓ <small>(부재별 · 하나씩 사라지는 영상)</small></button>
          <p class="caption muted">TimeLiner에는 <b>TimeLiner CSV</b>를 불러오세요. 부재별 결과 CSV에는 날짜가 없어 공정표로 쓸 수 없습니다. 착공일·작업 유형 이름과 불러오는 방법은 아래 <a href="#seq-section">해체 순서 공정표</a>에 있습니다.</p>` : ""}
          ${state.model?.meshes?.length ? `<button class="btn btn-outline btn-video" data-act="video"${videoJob ? " disabled" : ""}>해체 3D 시뮬레이션 영상 (.avi) ↓</button>
          <p class="caption muted" id="video-status" role="status">${videoJob ? esc(videoJob.text) : `공법 지도의 ‘해체 과정 재생’ 전체(약 1분)를 1280×720 영상으로 만듭니다. 만드는 동안 이 탭을 열어 두세요.`}</p>` : ""}` : ""}
        </div>
      </section>
    </div>
    <details class="card workspace-panel"><summary>요약 JSON 보기</summary><pre class="mono" style="margin-top:12px;white-space:pre-wrap">${esc(JSON.stringify(summary(d), null, 2))}</pre></details>
    ${revitKitSection()}
    ${state.source === "ifc" ? `<section class="card workspace-panel"><h2>Revit에 결과 넣기</h2>
      <p>숫자형 Revit ID가 담긴 부재 ${num(count)}개 / ${num(d.classified.length)}개. ${count === 0 ? "원본 Revit 모델의 부재 ID를 포함한 IFC를 사용해야 부재 속성을 기록할 수 있습니다." : "실제 기록 가부는 Revit에서 원본 부재와 대조합니다."}</p>
      <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
        <li><strong>Revit용 결과 다운로드</strong>로 부재별 결과, 순비용 요약, 공법별 비용 구성 그래프가 담긴 파일을 받습니다.</li>
        <li>위 <b>pyRevit 설치 파일</b>에서 받은 스크립트와 공유 매개변수 파일을 <span class="mono">비교시트.pushbutton</span> 폴더에 같이 둡니다. 사이트가 바뀌면 이 파일들도 다시 받으세요.</li>
        <li>Revit에서 원본 모델을 열고 pyRevit으로 가져오기 스크립트를 실행한 뒤 <span class="mono">.reclaim.json</span> 파일을 고릅니다. 부재마다 적용 공법(<span class="mono">RC_PlanMethod</span>), 성상, 중량, 처리비와 매각수익이 기록됩니다.</li>
        <li>PDF (A1)에도 Revit과 같은 <b>RC-01~03</b>, <b>RC-04</b>(공법 3D·범례), <b>RC-05~</b>(층별 공법 평면도)가 모두 들어갑니다. 기존 <b>RC-01~03</b> 시트를 유지하고, <b>RC-04</b>에는 공법별 색상을 적용한 3D 뷰와 범례를 배치합니다. 모델에 있는 레벨은 <b>평면도_1F</b>, <b>평면도_2F</b>, <b>평면도_RF</b>, <b>평면도_GL</b>처럼 각각 별도 시트에 배치합니다.</li>
        <li>.rvt로 저장합니다.</li>
      </ol></section>
      ${methodMapSection(d)}
      ${sequenceSection(d)}
      <section class="card workspace-panel"><h2>부재별 결과 미리보기 <span class="caption muted">(${num(d.classified.length)}개 중 최대 12개)</span></h2>
      <p class="caption muted">${d.ifcInputBasis ? "적용 공법, 처리비와 매각수익은 선택한 보고서 조합 기준입니다."
        : `<b>적용 공법</b>은 위 지도와 같은 ${d.manualResult ? "보고서 조합(추천 조합 / 내 선택)" : "추천 조합"} 기준이고, 처리비·매각수익은 전면 분별 기준입니다.`} CSV에는 수동 물량 변경과 처리비·매각수익 정산 차이를 조정 행으로 기록합니다. 톤 합계를 낼 때는 ‘제외’ 행을 빼세요.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Revit ID</th><th>부재</th><th>층</th><th>성상</th><th>적용 공법</th><th>${d.ifcInputBasis ? "자재 처리 방식" : "전면 분별 시 처리"}</th><th class="r">톤</th><th class="r">처리비 (원)</th><th class="r">매각수익 (원)</th></tr></thead><tbody>
      ${preview.map((r) => `<tr><td class="mono">${esc(r.tag || r.globalId)}</td><td>${CATEGORY_LABEL[r.category] ?? "합계 조정"}</td><td>${r.floor}</td><td>${STREAM_LABEL[r.stream] ?? "–"}</td><td><span class="plan-rec">${planChip(r.planKey)}</span>${d.manualResult ? `<span class="plan-man">${planChip(r.manualKey)}</span>` : ""}</td><td>${r.method}</td><td class="r">${num(r.tons, 3)}</td><td class="r">${num(r.disposal)}</td><td class="r">${num(r.revenue)}</td></tr>`).join("")}
      </tbody></table></div></section>` : ""}
    <div class="disclaimer"><div>프로젝트 기본값을 적용한 비교 결과입니다. 현장 견적과 반출 기록이 있으면 해당 값을 입력해 다시 계산할 수 있습니다.</div></div>`;
}

/* ---------------- 부재별 공법 지도 (내보내기) ---------------- */
const mapPlanOf = d => reportManual(d) ? d.manualPlan : d.plans.best.plan;
const mapScenarioLabel = d => reportManual(d) ? "내 선택" : "추천 조합";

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

/* ---------------- 해체 순서 (3D 재생·영상, Navisworks 4D) ---------------- */
function exportSequence(d) {
  const plan = mapPlanOf(d);
  const result = reportManual(d) ? d.manualResult : d.cmp.selective;
  return demolitionSequence({
    classified: d.classified, methodOf: el => elementMethod(el, plan), storeys: state.model?.storeys,
    totalDays: d.ifcInputBasis?.materialsOnly ? NaN : result?.days, start: parseDate(mapState.seqStart) ?? new Date(),
  });
}

// 내보내기 행(globalId) → 해체 단계·단계 안 순서
function sequenceByGlobalId(d) {
  const seq = exportSequence(d);
  return new Map(d.classified.filter(el => seq.byId.has(el.expressID)).map(el => [el.globalId, seq.byId.get(el.expressID)]));
}

function sequenceTable(d) {
  const seq = exportSequence(d);
  if (!seq.tasks.length) return '<p class="caption muted">해체 순서를 만들 부재가 없습니다.</p>';
  return `<p class="caption muted">${mapScenarioLabel(d)} 기준 공기 ${seq.assumedDays ? `<b>${seq.totalDays}일(가정)</b> — 이 결과에는 공기가 없어 30일로 두었습니다` : `${num(seq.totalDays)}일`}을 단계별로 나눈 개략 공정입니다. 선행 분리 단계는 공기의 25% 안에서 부재 수 비율로, 구조체 단계는 톤 비율로 나눴고 일요일은 뺐습니다. 실제 공정표가 있으면 Navisworks에서 날짜를 고쳐 쓰세요.</p>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>작업 이름 (= RC_Stage)</th><th>시작</th><th>종료</th><th class="r">작업일</th><th class="r">부재</th><th class="r">톤</th></tr></thead><tbody>
    ${seq.tasks.map(t => `<tr><td>${esc(t.name)}</td><td class="mono">${t.start}</td><td class="mono">${t.end}</td><td class="r">${num(t.days)}</td><td class="r">${num(t.ids.length)}</td><td class="r">${num(t.tons, 1)}</td></tr>`).join("")}
    </tbody></table></div>`;
}

function sequenceSection(d) {
  if (state.source !== "ifc" || !state.model?.meshes?.length) return "";
  return `<section class="card workspace-panel" id="seq-section"><h2>해체 순서 공정표 · Navisworks 4D</h2>
    <div class="seq-settings no-print"><label>착공일 <input type="date" id="seq-start" value="${esc(mapState.seqStart)}"></label>
      <label>작업 유형 이름 <select id="seq-type">${TIMELINER_TYPES.map(v => `<option value="${esc(v)}"${v === mapState.seqType ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
      <button class="btn btn-outline" data-act="seq-csv">TimeLiner CSV (단계별) ↓</button>
      <button class="btn btn-outline" data-act="seq-csv-el">TimeLiner CSV (부재별) ↓</button></div>
    <p class="caption muted">작업 유형 이름은 Navisworks 구성(Configure) 탭의 유형 이름과 같아야 합니다. 기본값은 한국어판의 <b>철거</b>입니다(2027 한국어판에서 확인). 영문판 Navisworks라면 Demolish를 고르세요. 이름이 다르면 불러온 작업의 유형이 빈칸이 됩니다.</p>
    <div id="seq-table">${sequenceTable(d)}</div>
    <h3>Navisworks에서 해체 영상 만들기</h3>
    <p><b>필드 선택기 매핑</b> (TimeLiner › 데이터 소스 › 추가 › CSV 가져오기, ‘1행에 머리글 포함’ 체크)</p>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>TimeLiner 항목</th><th>CSV 열</th></tr></thead><tbody>
      <tr><td>작업 이름 (필수)</td><td class="mono">Task Name</td></tr>
      <tr><td>표시 ID · 동기화 ID (둘 다 지정)</td><td class="mono">Display ID</td></tr>
      <tr><td>작업 유형</td><td class="mono">Task Type</td></tr>
      <tr><td>계획된 시작 날짜 · 계획된 끝 날짜</td><td class="mono">Planned Start · Planned End</td></tr>
      <tr><td>날짜 형식 (‘특정 날짜/시간 형식 사용’)</td><td class="mono">단계별 yyyy-MM-dd · 부재별 yyyy-MM-dd HH:mm</td></tr>
    </tbody></table></div>
    <p>동기화 ID를 비워 두면 ‘CSV 설정이 잘못되었습니다’ 경고가 뜹니다. 불러온 뒤 데이터 소스를 오른쪽 클릭해 <b>작업 계층 다시 구성</b>을 누르면 작업이 생깁니다. 그다음 부재를 연결합니다.</p>
    <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
      <li><b>단계별 CSV (Revit을 거치는 경우)</b>: 위 <b>Revit용 결과 다운로드</b> 파일을 최신 가져오기 스크립트·공유 매개변수로 Revit에 넣으면 부재마다 해체 단계(<span class="mono">RC_Stage</span>)와 단계 안 순서(<span class="mono">RC_Order</span>)가 기록됩니다. Revit에서 NWC로 내보내 Navisworks에서 연 뒤, 작업 탭의 <b>규칙을 사용하여 자동 첨부</b>에서 ‘열 이름의 작업을 같은 속성값을 가진 항목에 연결’ 규칙을 속성 범주 <b>요소(Element)</b> · 속성 <span class="mono">RC_Stage</span>로 적용합니다.</li>
      <li><b>부재별 CSV (IFC를 바로 여는 경우)</b>: 이 사이트에 올린 IFC를 Navisworks에서 그대로 엽니다. <span class="mono">Display ID</span>가 부재의 IFC GlobalId라서, 자동 첨부 창에서 <b>새로 만들기</b> › ‘범주/특성별 작업에 항목 연결’을 고르고 열은 <b>표시 ID</b>, 범주는 <span class="mono">Element</span>, 속성은 <span class="mono">GlobalId</span>(Revit NWC라면 IfcGUID)로 지정합니다. GlobalId는 대소문자를 구분하므로 대/소문자는 <b>일치</b>로 바꾸세요(기본값은 무시). 적용한 뒤 작업 탭의 ‘연결됨’ 열이 ‘명시적 선택’이면 연결된 것입니다. 범주 이름이 다르면 부재 하나를 골라 속성 창에서 확인하세요.</li>
      <li>구성(Configure) 탭에서 작업 유형의 끝 모양을 <b>숨기기</b>로 두면 철거된 부재가 사라집니다(한국어판 ‘철거’는 기본값이 숨기기). 위 ‘작업 유형 이름’이 이 탭의 이름과 같아야 합니다.</li>
      <li>시뮬레이션 탭에서 재생해 확인한 뒤 애니메이션 내보내기(원본: TimeLiner 시뮬레이션)로 AVI 영상을 저장합니다.</li>
    </ol>
    <p class="caption muted">TimeLiner는 Navisworks Manage·Simulate에만 있고 무료 Freedom에는 없습니다. Navisworks와 Revit은 Windows 전용이며, 메뉴 이름은 버전과 언어 설정에 따라 조금 다를 수 있습니다. Revit 없이 바로 보려면 위 공법 지도의 <b>해체 순서 재생</b>·<b>영상으로 저장</b>을 쓰세요.</p>
  </section>`;
}


function methodMapSection(d) {
  if (state.source !== "ifc" || !state.model?.meshes?.length) return "";
  const plan = mapPlanOf(d);
  const { floors, plan: planSvg } = methodMapPlan(d, plan);
  const detailLevels = mapLevels(d.classified, state.model.storeys);
  return `<section class="card workspace-panel method-map" id="method-map">
    <div class="method-map-head"><h2>부재별 해체 공법 지도</h2>
      <p class="caption muted"><b data-map-scenario>${mapScenarioLabel(d)}</b> 기준으로 부재마다 적용되는 공법을 색으로 표시합니다. 범례를 누르면 그 공법을 숨기거나 다시 보입니다.</p></div>
    <div class="map-legend" id="map-legend">${methodMapLegend(d, plan)}</div>
    <div class="method-map-views">
      <figure class="method-map-3d" id="map-playback"><figcaption>건물 전체 <small>전체 해체 진행</small></figcaption>
        <div class="viewer method-viewer" id="method-viewer"><div class="pick" id="method-pick">부재를 누르면 적용 공법이 나옵니다.</div>
          ${playerControls("건물 전체 재생 시간", "예상 해체 순서")}</div>
        <div class="map-playback-demos no-print" role="group" aria-label="공법 동작 미리보기">
          <span>공법 동작 미리보기</span>
          ${["crush", "cut", "mech", "opening"].map(key => `<button type="button" class="btn btn-sm btn-outline" data-playback-demo="${key}" disabled><i aria-hidden="true" style="background:${DEMOLITION_COLORS[key]}"></i>${MAP_LABEL[key]}</button>`).join("")}
        </div>
        <p class="caption muted">건물 전체의 예상 해체 순서입니다. 같은 공법이 반복되는 층은 묶어 보여줍니다.</p></figure>
      <figure class="method-map-3d" id="map-floor-playback"><figcaption>층별 상세 <small id="map-detail-title"></small></figcaption>
        <label class="map-detail-floor no-print">상세 층 <select id="map-detail-floor" ${detailLevels.length ? "" : "disabled"}>
          ${detailLevels.map(level => `<option value="${esc(level.key)}">${esc(level.label)}</option>`).join("")}
        </select></label>
        <div class="viewer method-viewer" id="method-detail-viewer">${playerControls("이 층의 재생 시간", "층별 해체 재생")}</div></figure>
    </div>
    <details class="map-floor-drawing"><summary>층별 평면도</summary>
      <div class="map-floors no-print" id="map-floors">${floors}</div>
      <div class="map-plan" id="map-plan">${planSvg}</div></details>
  </section>`;
}

// 유튜브식 재생 막대: 3D 화면 아래쪽에 겹친다. 재생 중에는 얇은 진행선으로 접혀 화면을 가리지 않는다.
const PLAYER_ICONS = `<svg data-icon="play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>
  <svg data-icon="pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/></svg>
  <svg data-icon="replay" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V1.5L7 6l5 4.5V7a5.5 5.5 0 1 1-5.5 5.5h-2A7.5 7.5 0 1 0 12 5z"/></svg>`;
function playerControls(rangeLabel, groupLabel) {
  return `<div class="map-player no-print" role="group" aria-label="${groupLabel}">
    <div class="mp-track"><div class="mp-segs" data-playback-segments></div><span class="mp-knob" aria-hidden="true"></span>
      <input class="mp-range" type="range" min="0" max="1" value="0" step="1" aria-label="${rangeLabel}" data-playback-position disabled></div>
    <div class="mp-labels" role="group" aria-label="층별 타임라인" data-playback-chapters></div>
    <div class="mp-row">
      <button type="button" class="mp-btn" data-playback-play data-state="play" aria-label="재생" title="재생" disabled>${PLAYER_ICONS}</button>
      <button type="button" class="mp-btn" data-playback-reset aria-label="처음으로" title="처음으로" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h2.5v15H5zM20 4.5v15L9 12z"/></svg></button>
      <span class="mp-time" data-playback-time>0.0 / 0.0초</span>
      <p class="mp-caption" data-playback-caption role="status">3D 모델 불러오는 중</p>
      <div class="mp-speed"><button type="button" class="mp-rate" data-playback-rate-toggle aria-haspopup="menu" aria-expanded="false" title="재생 속도" aria-label="재생 속도">1×</button>
        <div class="mp-rate-menu" role="menu" aria-label="재생 속도" hidden>${PLAYBACK_RATES.map(rate => `<button type="button" role="menuitemradio" aria-checked="false" data-playback-rate="${rate}">${rate}×</button>`).join("")}</div></div>
    </div></div>`;
}

function mapPlaybackState(id, playback) {
  if (!playback) return "waiting";
  if (playback.preview?.id === id) return "working";
  const stage = playback.stageById.get(id);
  if (stage === undefined || stage > playback.frame) return "waiting";
  if (stage < playback.frame) return "removed";
  const shot = playback.shotOrder.get(id);
  if (shot !== undefined && shot < playback.shotAt) return "removed";
  const repeated = playback.repeatOrder.get(id);
  if (repeated === undefined || repeated === playback.repeatAt) return "working";
  return repeated < playback.repeatAt ? "removed" : "waiting";
}

function mapColorOf(methods, playback = null) {
  return id => {
    const key = methods.get(id);
    if (playback?.preview) return playback.preview.id === id ? DEMOLITION_COLORS[playback.preview.method] : null;
    if (!key || mapState.hidden.has(key)) return null;
    const phase = mapPlaybackState(id, playback);
    if (phase === "removed") return null;
    if (phase === "working") return DEMOLITION_COLORS[key] ?? MAP_COLOR[key];
    if (key === "together") return [MAP_COLOR.together, 0.28];
    if (key === "opening") return [MAP_COLOR.opening, 0.7];
    return MAP_COLOR[key];
  };
}

function mountFloorPlayback(createViewer, model, methods, byId, timeline) {
  const select = $("#map-detail-floor"), title = $("#map-detail-title"), controls = $("#map-floor-playback");
  const byFloor = new Map();
  for (const el of byId.values()) if (Number.isInteger(el.storeyIndex) && el.storeyIndex > 0 && timeline.stageById.has(el.expressID)) {
    if (!byFloor.has(el.storeyIndex)) byFloor.set(el.storeyIndex, new Set());
    byFloor.get(el.storeyIndex).add(el.expressID);
  }
  const detailViewer = createViewer($("#method-detail-viewer"), model, () => null, null,
    { keepHidden: true, demolition: true, grid: false });
  let disposeFloor;

  function chooseFloor() {
    disposeFloor?.();
    const level = Number(select.value), ids = byFloor.get(level) ?? new Set();
    const floorTimeline = floorDemolitionTimeline(timeline, ids, methods, model.meshes, (id, method) => {
      const el = byId.get(id);
      return `${CATEGORY_LABEL[el?.category] ?? "부재"} · ${MAP_LABEL[method] ?? "해체"}`;
    });
    title.textContent = ids.size ? `${select.selectedOptions[0]?.textContent} · 층 전체 시점` : "이 층에 재생할 부재가 없습니다.";
    detailViewer.focusFloor(level, ids);
    let motion = null;
    disposeFloor = mountDemolitionPlayback(controls, floorTimeline, {
      playLabel: "이 층 해체 재생",
      demos: new Map(),
      onFrame({ frame, stage, stageById }) {
        const current = stage?.focus;
        const method = methods.get(current);
        motion = method ? id => id === current && (method === "together" ? "crush" : method) : null;
        detailViewer.recolor(id => {
          const index = stageById.get(id);
          if (index === undefined || index < frame) return null;
          const key = methods.get(id);
          if (id === current) return DEMOLITION_COLORS[key] ?? MAP_COLOR[key];
          const category = byId.get(id)?.category;
          if (category === "roof" || category === "slab") return [MAP_COLOR[key], 0.27];
          return MAP_COLOR[key];
        });
      },
      onProgress(progress, reduceMotion) {
        detailViewer.demolitionFrame(motion, reduceMotion ? 0 : progress);
      },
    });
  }

  if (byFloor.has(timeline.representative)) select.value = String(timeline.representative);
  select.onchange = chooseFloor;
  chooseFloor();
  return () => { disposeFloor?.(); select.onchange = null; detailViewer.dispose(); };
}

function paintMethodPlayback(methods) {
  const playback = mapState.playback;
  const color = mapColorOf(methods, playback);
  const focus = playback?.preview?.id ?? playback?.stage?.shots?.[playback.shotAt] ?? playback?.stage?.focus;
  const method = playback?.preview?.method ?? methods.get(focus);
  mapState.motion = focus !== undefined && method ? id => id === focus && (method === "together" ? "crush" : method) : null;
  mapViewer?.recolor(color);
  mapViewer?.demolitionFrame(mapState.motion, mapState.progress);
  for (const element of $("#map-plan").querySelectorAll("[data-map-element]")) {
    const id = Number(element.dataset.mapElement);
    const phase = mapPlaybackState(id, playback);
    element.classList.toggle("is-demolished", phase === "removed");
    element.classList.toggle("is-demolishing", phase === "working");
    if (phase === "working") {
      const method = playback?.preview?.id === id ? playback.preview.method : methods.get(id);
      element.style.setProperty("--demolition-color", DEMOLITION_COLORS[method] ?? MAP_COLOR[method]);
    }
  }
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
  paintMethodPlayback(methodById(d.classified, plan));
}

async function mountMethodMap(d) {
  mapState.stopPlayback?.();
  mapState.stopPlayback = mapState.playback = null;
  mapState.stopFloorPlayback?.();
  mapState.stopFloorPlayback = null;
  mapState.motion = null;
  mapState.progress = 0;
  mapViewer?.dispose(); mapViewer = null;
  mapState.d = d;
  const box = $("#method-viewer");
  if (!box || !d || !state.model) return;
  const model = state.model;
  const controls = $("#map-playback");
  const methods = methodById(d.classified, mapPlanOf(d));
  const byId = new Map(d.classified.map(e => [e.expressID, e]));
  try {
    const { createViewer } = await import("./viewer3d.js?v=team-sync-20261212");
    if (!box.isConnected) return;
    const pick = box.querySelector("#method-pick");
    mapViewer = createViewer(box, model, mapColorOf(methods), id => {
      const e = byId.get(id);
      const key = methods.get(id);
      pick.innerHTML = e ? `<strong style="color:${MAP_COLOR[key]}">● ${esc(MAP_LABEL[key] ?? "–")}</strong> · ${esc(CATEGORY_LABEL[e.category] ?? e.category)} ${esc(e.name)} · ${e.floor}층 · ${num(e.tons, 3)} t` : "부재를 누르면 적용 공법이 나옵니다.";
    }, { keepHidden: true, demolition: true });
    const timeline = guidedDemolitionTimeline(d.classified, methods, model.meshes, model.storeys ?? []);
    try {
      mapState.stopFloorPlayback = mountFloorPlayback(createViewer, model, methods, byId, timeline);
    } catch {
      $("#map-detail-floor").disabled = true;
      $("#map-detail-title").textContent = "상세 3D 화면을 표시하지 못했습니다.";
      $("#map-floor-playback [data-playback-caption]").textContent = "상세 3D 모델이 필요해 재생할 수 없습니다.";
    }
    const top = d.classified.filter(el => timeline.stageById.has(el.expressID))
      .sort((a, b) => (b.storeyIndex ?? 0) - (a.storeyIndex ?? 0));
    const structure = top.find(el => el.category === "wall" && ["crush", "cut", "mech"].includes(methods.get(el.expressID)))
      ?? top.find(el => ["crush", "cut", "mech"].includes(methods.get(el.expressID)));
    const opening = top.find(el => methods.get(el.expressID) === "opening" && el.category === "window")
      ?? top.find(el => methods.get(el.expressID) === "opening");
    const demos = new Map();
    if (structure) for (const method of ["crush", "cut", "mech"]) {
      const label = method === "mech" ? `${MAP_LABEL[method]} (대형 브레이커)` : MAP_LABEL[method];
      demos.set(method, { id: structure.expressID, method, label });
    }
    if (opening) demos.set("opening", { id: opening.expressID, method: "opening", label: MAP_LABEL.opening });
    mapState.stopPlayback = mountDemolitionPlayback(controls, timeline, {
      demos,
      onFrame(playback) {
        playback.repeatAt = 0;
        playback.repeatOrder = new Map(playback.stage?.repeat?.flatMap((row, index) => row.ids.map(id => [id, index])));
        playback.shotAt = 0;
        playback.shotOrder = new Map(playback.stage?.shots?.map((id, index) => [id, index]));
        mapState.playback = playback;
        mapState.progress = 0;
        paintMethodPlayback(methods);
        mapViewer?.focusDemolition(playback.preview?.id, playback.preview?.method);
      },
      onProgress(progress, reduceMotion) {
        const playback = mapState.playback;
        const shots = playback.stage?.shots?.length ?? 0;
        const shot = shots ? Math.min(shots - 1, Math.floor(progress * shots)) : 0;
        mapState.progress = reduceMotion ? 0 : shots ? progress * shots - shot : progress;
        const repeated = playback.stage?.repeat;
        const index = repeated ? Math.min(repeated.length - 1, Math.floor(progress * repeated.length)) : 0;
        if (index !== playback.repeatAt || shot !== playback.shotAt) {
          playback.repeatAt = index;
          playback.shotAt = shot;
          paintMethodPlayback(methods);
        }
        mapViewer?.demolitionFrame(mapState.motion, mapState.progress);
      },
    });
  } catch {
    if (box.isConnected) {
      box.querySelector("#method-pick").textContent = "3D 모델을 표시하지 못했습니다. 아래 평면도와 표는 사용할 수 있습니다.";
      controls.querySelector("[data-playback-caption]").textContent = "3D 모델이 필요해 재생할 수 없습니다.";
    }
  }
}

async function revitCostChart(d) {
  const scenarios = [
    { ...d.cmp.crush, name: d.plans.baseline.label },
    { ...exportResult(d), name: d.ifcInputBasis ? mapScenarioLabel(d) : "전면 분별" },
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

// A1 상세 보고서 시트(RC-01~): Revit과 같은 구성. 숨긴 #print-report에 그려 표 크기를 맞춘다.
async function renderReportSheets(d, { absolute = false } = {}) {
  const byGlobalId = new Map(d.classified.map((e) => [e.globalId, e]));
  const named = (rows, showPlan = false) => rows.filter((r) => r.category !== "adjustment").map((r) => ({
    ...r,
    method: showPlan && d.ifcInputBasis ? MAP_LABEL[exportPlanKey(d, r)] ?? r.method : r.method,
    categoryLabel: CATEGORY_LABEL[r.category] ?? r.category,
    typeName: byGlobalId.get(r.globalId)?.name ?? "",
    streamLabel: STREAM_LABEL[r.stream] ?? r.stream,
  }));
  const elements = state.source === "ifc" ? named(exportElementRows(d), true) : [];
  const crushElements = state.source === "ifc" ? named(exportElementRows(d, "crush")) : [];
  const [chartPng, modelPng, planMethods] = await Promise.all([
    revitCostChart(d).catch(() => null),
    modelSnapshot(d).catch(() => null),
    planMethodSheets(d).catch(() => null),
  ]);
  const report = $("#print-report") ?? document.body.appendChild(Object.assign(document.createElement("div"), { id: "print-report" }));
  const logo = "assets/img/title-logo.jpg";
  report.innerHTML = reportHtml({
    summary: summary(d), elements, crushElements, unattributed: state.source === "ifc" ? unattributedCosts(d) : null, chartPng, modelPng, planMethods,
    costs: Object.fromEntries(["selective", "crush"].map((key) => {
      const { disposal, revenue } = exportResult(d, key);
      return [key, { disposal, revenue }];
    })),
    logo: absolute ? new URL(logo, location.href).href : logo, url: location.origin + location.pathname, stamp: kstStamp(),
  });
  await Promise.all([...report.querySelectorAll("img")].map((img) => img.decode().catch(() => {})));
  report.classList.add("rp-measure");
  fitSchedules(report);
  report.classList.remove("rp-measure");
  return report;
}

// 보고서 인쇄: Revit RC-01~03과 같은 구성의 시트를 만들어 인쇄 창을 연다.
async function printReport(d) {
  const report = await renderReportSheets(d);
  document.body.classList.add("rp-printing");
  const done = () => { document.body.classList.remove("rp-printing"); report.innerHTML = ""; };
  window.addEventListener("afterprint", done, { once: true });
  window.print();
}

// 해체계획서 초안 (국토안전관리원 표준서식 항목 순서). 팝업 차단을 피하려고 창을 먼저 연 뒤 채운다.
const FINISH_STREAMS = ["wood", "resin", "glass", "tile", "board", "panel"];
async function openDemolitionPlan(d, { print = false } = {}) {
  const win = window.open("", "_blank");
  if (!win) return alert("팝업이 차단되어 해체계획서 창을 열 수 없습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.");
  win.document.write('<p style="font-family:sans-serif;padding:24px">해체계획서 초안을 만드는 중입니다…</p>');
  try {
    const manual = reportManual(d);
    const plan = mapPlanOf(d);
    const result = exportResult(d), crush = d.cmp.crush;
    const t = targetOf(d.q);
    const segMethods = Object.values(plan.structureBySegment ?? {});
    const elMethods = plan.structureByElement ? d.classified.map(el => elementMethod(el, plan)).filter(m => m && STRUCT_METHODS.some(x => x.key === m)) : [];
    const active = STRUCT_GROUPS.filter(g => !d.plans.activeGroups || d.plans.activeGroups.includes(g.key));
    const structure = Object.fromEntries(active.map(g => [g.key, plan.structure?.[g.key] ?? "crush"]));
    const allMethods = new Set([...Object.values(structure), ...segMethods, ...elMethods]);
    const groups = [
      ...active.map(g => {
        const mixed = d.structureSegments?.some(r => r.group === g.key && plan.structureBySegment?.[r.key] && plan.structureBySegment[r.key] !== structure[g.key]);
        const key = structure[g.key];
        return { label: g.label, method: mixed ? "층별 공법 (별첨 평면도)" : structMethodLabel(key), detail: STRUCT_METHODS.find(m => m.key === key)?.detail ?? "" };
      }),
      ...PLAN_GROUPS.map(g => ({ label: g.label, method: plan[g.key] ? "선행 분리 · 회수" : "구조체와 함께 압쇄", detail: plan[g.key] ? "구조체 해체 전 인력·소형 장비로 분리해 성상별 반출" : "분리하지 않고 혼합 반출" })),
    ];
    const tons = streamTons(d.q, state.p).t;
    const pure = (result.concreteGrades?.[0]?.share ?? 0) * 100;
    const route = k => k === "concrete" ? `중간처리업체 위탁 (순수 폐콘크리트 ${Math.round(pure)}% → 순환골재)`
      : ["metal", "copper", "aluminum"].includes(k) ? "고철·비철 매각"
      : FINISH_STREAMS.includes(k) ? (plan.finish ? "선행 분리 후 성상별 위탁·재활용" : "혼합 건설폐기물로 위탁")
      : "건설폐기물 처리업체 위탁";
    const waste = STREAMS.filter(k => tons[k] > 0.05).map(k => ({ label: STREAM_LABEL[k] ?? k, tons: tons[k], route: route(k) }));
    const wasteTons = waste.reduce((s, r) => s + r.tons, 0);
    const days = Number.isFinite(result.days) && result.days > 0 ? result.days : 30;
    let sequence, sequenceDates = false;
    const seq = state.source === "ifc" ? exportSequence(d) : null;
    if (seq?.tasks.length) {
      sequence = [{ name: "가시설 설치 · 배관 차단", startDay: 0, days: 1 }, ...seq.tasks.map(x => ({ name: x.label, startDay: x.startDay + 1, days: x.days, start: x.start, end: x.end })), { name: "부지 정리 · 가시설 해체", startDay: seq.totalDays + 1, days: 1 }];
      sequenceDates = true;
    } else sequence = fallbackSequence({ floors: t.floors ?? state.floors, plan, totalDays: days });
    const total = sequence.reduce((m, x) => Math.max(m, x.startDay + x.days), 0);
    const structureDays = sequence.filter(x => /구조/.test(x.name)).reduce((s, x) => s + x.days, 0) || days * 0.6;
    const items = checklist({ q: d.q, plans: d.plans, similar: [], review: d.review ?? [] });
    let drawings = null;
    try {
      const report = await renderReportSheets(d, { absolute: true });
      drawings = {
        html: report.innerHTML,
        css: new URL($('link[href*="report.css"]')?.getAttribute("href") ?? "assets/css/report.css", location.href).href,
        list: [...report.querySelectorAll(".rp-sheet")].map(el => ({
          number: el.querySelector(".rp-number")?.textContent.trim() ?? "", heading: el.querySelector(".rp-heading")?.textContent.trim() ?? "",
          portrait: el.classList.contains("rp-portrait") })),
      };
      report.innerHTML = "";
    } catch (err) { console.error(err); }
    const deltaWon = result.total - crush.total;
    const label = manual ? planLabel(plan) : planLabel(d.plans.best.plan);
    const rec = r => (r.recovery?.rate ?? 0) * 100;
    const fileTitle = state.source === "ifc" ? String(state.fileName || "").replace(/\.[^.]+$/, "") : "";
    const html = planDocument({
      title: fileTitle || `${state.usage} 건축물`, date: isoDate(new Date()),
      location: [state.siteSido, state.siteSgg].filter(Boolean).join(" "),
      source: state.source === "ifc" ? "BIM(IFC) 모델" : "연면적 원단위",
      building: { area: t.area_m2 ?? state.area, height: t.height_m, floors: t.floors ?? state.floors, basement: d.q.basementFloors ?? 0,
        structureLabel: { rc: "철근콘크리트조", steel: "철골조", masonry: "조적조", other: "기타·혼합" }[t.structure] ?? "철근콘크리트조",
        usage: state.usage, concreteM3: d.q.concrete_m3 },
      site: t.site, scaffold: state.scaffold !== "no", mounted: t.equipment === "mounted", asbestos: d.q.asbestosStatus,
      plan: { structure, finish: !!plan.finish, services: !!plan.services, metal: !!plan.metal, groups,
        methodText: [...allMethods].map(structMethodLabel).join("·") + "공법" + (plan.finish || plan.services || plan.metal ? " (비구조 선행 분리)" : ""),
        basis: manual ? "사용자가 직접 고른 조합" : `${d.plans.options?.length ?? ""}개 조합 중 '${OBJECTIVES[d.plans.objective] ?? "추천"}' 기준 1위 (${label})`,
        delta: `비용 ${deltaWon >= 0 ? "+" : "−"}${num(Math.abs(deltaWon) / 1e4)}만 원 · 회수율 ${num(rec(crush), 1)}% → ${num(rec(result), 1)}% · 공기 ${num(crush.days, 1)} → ${num(result.days, 1)}일` },
      methodLabel: structMethodLabel,
      equipment: equipmentRows({ methods: allMethods, mounted: t.equipment === "mounted", wasteTons, structureDays }),
      waste, recoveryPct: rec(result), purePct: pure, finishTons: FINISH_STREAMS.reduce((s, k) => s + (tons[k] || 0), 0),
      days: total, costManwon: result.total / 1e4, sequence, sequenceDates,
      must: items.filter(i => i.level === "must" && i.status !== "ok").map(i => i.title),
      checks: items.filter(i => i.status !== "ok" && i.level !== "data").slice(0, 8),
      opinion: `${manual ? "사용자가 고른" : `BIM 모델로 ${d.plans.options?.length ?? "여러"}개 해체 공법 조합을 비교해 선정한`} '${label}' 조합을 적용한다. 일괄 압쇄 대비 비용 ${deltaWon >= 0 ? "+" : "−"}${num(Math.abs(deltaWon) / 1e4)}만 원, 고품질 회수율 ${num(rec(crush), 1)}% → ${num(rec(result), 1)}%, 탄소 순배출 ${num(crush.carbon?.net, 1)} → ${num(result.carbon?.net, 1)} tCO₂로 산정되었다. 단가 일부는 가정값이므로 업체 견적으로 확정한다.`,
      drawings,
    });
    win.document.open(); win.document.write(print ? html.replace("</body>", `<script>window.addEventListener("load", () => setTimeout(() => window.print(), 600));<\/script></body>`) : html); win.document.close();
  } catch (err) {
    console.error(err);
    win.document.body.innerHTML = `<p style="font-family:sans-serif;padding:24px">해체계획서를 만들지 못했습니다: ${esc(err.message)}</p>`;
  }
}

// RC-04(공법 색 3D·범례)와 RC-05~(층별 공법 평면도) 자료. Revit용 결과와 같은 조합(mapPlanOf) 기준.
async function planMethodSheets(d) {
  if (state.source !== "ifc" || !state.model?.meshes?.length) return null;
  const plan = mapPlanOf(d);
  const methods = methodById(d.classified, plan);
  if (!methods.size) return null;
  const legend = rows => MAP_KEYS.filter(({ key }) => rows.has(key)).map(({ key, label, color }) => ({ key, label, color, ...rows.get(key) }));
  const tally = list => {
    const rows = new Map();
    for (const el of list) {
      const key = methods.get(el.expressID);
      if (!key) continue;
      const row = rows.get(key) ?? { count: 0, tons: 0 };
      row.count++; row.tons += Number.isFinite(el.tons) ? el.tons : 0;
      rows.set(key, row);
    }
    return rows;
  };
  const bounds = planBounds(state.model.meshes, new Set(methods.keys()));
  const floors = mapLevels(d.classified, state.model.storeys).map(level => ({
    name: level.label,
    svg: floorPlanSvg({ meshes: state.model.meshes, classified: d.classified, floorKey: level.key, methods, bounds, dimensions: true, outline: true,
      title: el => `${CATEGORY_LABEL[el.category] ?? el.category} ${el.name ?? ""}`.trim() })?.svg ?? "",
    methods: legend(tally(d.classified.filter(el => String(el.storeyIndex) === level.key))),
  })).filter(floor => floor.methods.length);
  const color = id => {
    const key = methods.get(id);
    if (!key) return null;
    if (key === "together") return [MAP_COLOR.together, 0.28];
    if (key === "opening") return [MAP_COLOR.opening, 0.7];
    return MAP_COLOR[key];
  };
  const box = Object.assign(document.createElement("div"), { style: "position:fixed;left:-10000px;top:0;width:1600px;height:1000px" });
  document.body.append(box);
  let modelPng = null;
  try {
    const { createViewer } = await import("./viewer3d.js?v=team-sync-20261212");
    const view = createViewer(box, state.model, color, null, { width: 1600, height: 1000, animate: false, grid: false });
    try { modelPng = view.snapshot(); } finally { view.dispose(); }
  } finally { box.remove(); }
  return { scenario: reportManual(d) ? "내 선택" : "추천 조합", methods: legend(tally(d.classified)), modelPng, floors: floorSheets(floors),
    conclusion: conclusionData(d, reportManual(d)) };
}

// 보고서용 3D 그림: 분별 대상은 초록, 압쇄 대상은 회색으로 화면 밖에서 한 번 그린다.
async function modelSnapshot(d) {
  if (!state.model) return null;
  const byId = new Map(d.classified.map((e) => [e.expressID, e]));
  const color = d.ifcInputBasis ? mapColorOf(methodById(d.classified, mapPlanOf(d)))
    : (id) => { const e = byId.get(id); if (!e || e.stream === "excluded") return null; return SEPARATED.has(e.stream) ? METHOD_COLOR.분별 : METHOD_COLOR.압쇄; };
  const box = Object.assign(document.createElement("div"), { style: "position:fixed;left:-10000px;top:0;width:1600px;height:1000px" });
  document.body.append(box);
  const { createViewer } = await import("./viewer3d.js?v=team-sync-20261212");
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
  const methods = conclusionMethods(d, manual);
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
  model: ["건물 넣기", "IFC·도면 PDF를 넣거나 연면적으로 시작하세요."],
  rates: ["단가", "노임, 품, 처리비, 매각가, 회수율입니다. 모든 값에 출처와 기준 연도를 표시합니다."],
  methods: ["부재마다 공법을 고르세요", "고를 때마다 비용·공기·재활용이 다시 계산됩니다."],
  compare: ["결과 비교", "일괄 압쇄와 내 선택을 기준으로 추천 조합을 비교합니다."],
  ai: ["AI 추천 공법", "비슷한 해체 사례를 찾아 AI가 공법을 추천합니다."],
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
  const stepIndex = STEPS.findIndex(step => step.tabs.includes(state.tab));
  $("#tabs").innerHTML = STEPS.map((step, i) => {
    const here = i === stepIndex, done = !here && (i < stepIndex || (i === 0 && d));
    return `<button data-tab="${step.tab}" class="v2-step${here ? " is-current" : ""}${done ? " is-done" : ""}" ${here ? 'aria-current="step"' : ""} ${i > 0 && !d ? "disabled" : ""}><b aria-hidden="true">${done ? "✓" : i + 1}</b>${step.label}</button>`;
  }).join("");
  $("#analysis-tabs").innerHTML = ANALYSIS_TABS.map(([k, label]) => `<button data-tab="${k}" ${current(k)}>${label}</button>`).join("");
  $("#analysis-menu").classList.toggle("is-current", ANALYSIS_TABS.some(([k]) => k === state.tab));
  const project = $("#project-label");
  project.hidden = !state.source;
  project.textContent = state.source === "ifc" ? state.fileName : state.usage;
  project.title = project.textContent;
  const wasOpen = $("#site-details")?.open;
  const settlementOpen = $("#finish-settlement")?.open;
  const scenarioTab = d && state.model?.scenario && state.tab === "methods"
    ? ifcScenarioView(state.model, d.classified, { fileName: state.fileName, floor: state.scenarioFloor, method: state.scenarioMethod,
      assignments: d.manualPlan?.structureByElement, editable: Boolean(d.manualPlan) }) : null;
  const body = scenarioTab ?? { validation: validationTab, model: modelTab, rates: ratesTab, methods: methodsTab, compare: optimizeTab, ai: aiTab, impact: impactTab, insight: insightTab, evidence: evidenceTab, export: exportTab }[state.tab](d);
  const [title, intro] = HEAD[state.tab];
  const displayTitle = null;
  const hasBodyHeading = scenarioTab || (["compare", "impact", "export"].includes(state.tab) && /<h1[\s>]/.test(body));
  const heading = displayTitle
    ? `<div class="workspace-heading"><div><p class="workspace-label">${title}</p><h1 class="workspace-display">${displayTitle}</h1></div><p>${intro}</p></div>`
    : `<div class="workspace-heading"><div><h1>${title}</h1><p>${intro}</p></div></div>`;
  const content = $("#content");
  content.dataset.screen = state.tab;
  const startScreen = state.tab === "model" && !d;
  content.innerHTML = subnavHtml(state.tab) + (hasBodyHeading || startScreen ? "" : heading) + body
    + (state.tab === "compare" && d?.cmp && !d.comparisonLimit && !d.openSteelFrame ? resultActions(d) : "");
  if (settlementOpen && $("#finish-settlement")) $("#finish-settlement").open = true;
  if (wasOpen && $("#site-details")) $("#site-details").open = true;
  if (d) mountViewer(d);
  else { viewer?.dispose(); viewer = null; }
  mountMethodMap(d);
}

document.addEventListener("click", async (e) => {
  const menu = $("#analysis-menu");
  if (menu.open && !menu.contains(e.target)) menu.open = false;
  const kitMenu = $("#revit-kit-menu");
  if (kitMenu?.open && !kitMenu.contains(e.target)) kitMenu.open = false;
  const t = e.target.closest("[data-tab],[data-act],[data-color]");
  if (!t) return;
  if (t.dataset.tab) {
    state.tab = t.dataset.tab;
    if (state.tab === "compare" && Object.hasOwn(RESULT_OPTIONS, t.dataset.resultFocus ?? "")) {
      state.resultFocus = t.dataset.resultFocus;
      state.impactFocus = t.dataset.resultFocus;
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
  if (t.dataset.act === "seq-csv") {
    if (!mapState.d) return;
    const name = (state.fileName || "reclaim").replace(/\.ifc$/i, "").replace(/[<>:"/\\|?*]/g, "_");
    return download(name + "_timeliner.csv", "\ufeff" + timelinerCsv(exportSequence(mapState.d), { taskType: mapState.seqType }), "text/csv");
  }
  if (t.dataset.act === "seq-csv-el") {
    if (!mapState.d) return;
    const name = (state.fileName || "reclaim").replace(/\.ifc$/i, "").replace(/[<>:"/\\|?*]/g, "_");
    const info = new Map(mapState.d.classified.map(el => [el.expressID, { globalId: el.globalId, category: el.category }]));
    return download(name + "_timeliner_elements.csv", "\ufeff" + timelinerElementCsv(exportSequence(mapState.d), info, { taskType: mapState.seqType }), "text/csv");
  }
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
    applyReferenceSchedule();
    sim = null; save(); return render();
  }
  if (act === "sample") return loadIfc(await (await fetch("assets/data/sample.ifc")).arrayBuffer(), "sample.ifc (예시 5층 공동주택)");
  if (act === "plan-sample") return loadPlan(await json("plans/example.json"), "계획서 예시");
  if (act === "area" || act === "seodaesin") {
    ++loadVersion;
    const kept = { area: state.area, floors: state.floors, usage: state.usage };
    Object.assign(state, Object.fromEntries(caseFields.map(key => [key, undefined])), defaultSiteInputs, {
      source: "area", plan: null, planExample: null, model: null, uploadedPlanScope: null, reference: null, areaBasis: "field", areaConfirmed: true, elements: [], overrides: {}, fileKey: null, manualPlan: null, manualGroup: "slab", manualFloor: "", resultFocus: "manual", impactFocus: "cost", objective: "cost",
      planNotes: [], linkedPlanError: "", needsMountedProduction: false, area: 2400, floors: 5, usage: "공동주택", labor: "quantity",
      supplement: false, seed: 1, caseId: "", useCalibration: false, calibrationType: "plan",
      error: "", formError: "", busy: "", p: personalRates,
    });
    if (act === "area") Object.assign(state, kept); // 첫 화면에 입력한 연면적·층수·용도를 그대로 쓴다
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
  if (act === "impact-frame") {
    if (!Object.hasOwn(CARBON_FRAMES, t.dataset.v)) return;
    state.impactCarbonFrame = t.dataset.v;
    render();
    $(`[data-act="impact-frame"][data-v="${t.dataset.v}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (act === "result-focus") {
    const key = t.dataset.v;
    if (!Object.hasOwn(RESULT_OPTIONS, key)) return;
    state.resultFocus = key;
    state.impactFocus = key;
    if (Object.hasOwn(OBJECTIVES, key) && key !== state.objective) {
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
  if (act === "drawing-page") {
    const n = Number(t.dataset.v), job = drawingJob;
    if (!job || job.status !== "pick") return;
    if (job.selected.has(n)) job.selected.delete(n); else if (job.selected.size < MAX_DRAWING_PAGES) job.selected.add(n);
    return drawingPaint();
  }
  if (act === "drawing-read") return readDrawingJob(t.dataset.v === "claude" ? "claude" : "gemini");
  if (act === "drawing-back") { if (drawingJob) { drawingJob.status = drawingJob.doc ? "pick" : "error"; drawingPaint(); } return; }
  if (act === "drawing-clear") { drawingJob?.doc?.destroy?.(); drawingJob = null; return drawingPaint(); }
  if (act === "drawing-json") {
    if (drawingJob?.result) download(drawingJob.fileName.replace(/\.pdf$/i, "") + "_AI판독.json", JSON.stringify(drawingJob.result.plan, null, 1), "application/json");
    return;
  }
  if (act === "drawing-use") {
    const job = drawingJob;
    if (!job?.result) return;
    return loadPlan(job.result.plan, `${job.fileName} (AI 판독)`);
  }
  if (act === "ai-provider") {
    if (!PROVIDERS[t.dataset.v] || !providerInfo(t.dataset.v).ready || aiRun.running) return;
    aiProvider = t.dataset.v; store.setItem(AI_PROVIDER_KEY, aiProvider); return render();
  }
  if (act === "ai-run") { if (d?.plans && !aiRun.running) startAi(d); return; }
  if (act === "ai-endpoint-save") {
    const value = ($("#ai-endpoint")?.value ?? "").trim().replace(/\/+$/, "");
    if (value && !/^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(value)) { aiEndpointError = "https:// 로 시작하는 Worker 주소를 넣어 주세요."; return render(); }
    aiEndpointError = "";
    aiEndpoint = value;
    if (value) store.setItem(AI_ENDPOINT_KEY, value); else store.removeItem(AI_ENDPOINT_KEY);
    aiServer = { checked: "", ok: null, model: "", providers: null };
    return render();
  }
  if (act === "reset") { state.p = { ...defaults }; sim = null; save(); return render(); }
  if (["csv", "json", "revit"].includes(act) && !d?.cmp) return;
  if (act === "video" && d && state.model) {
    if (videoJob) return;
    videoJob = { text: "영상 준비 중…" };
    t.disabled = true;
    videoStatus("영상 준비 중…");
    try {
      const { blob, name } = await recordDemolitionVideo(d);
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      videoJob = null;
      videoStatus(`완료 · ${name} (${(blob.size / 1048576).toFixed(0)} MB)`);
    } catch (error) {
      videoJob = null;
      videoStatus(`영상을 만들지 못했습니다: ${error.message}`);
    } finally {
      const button = $('[data-act="video"]');
      if (button) button.disabled = false;
    }
    return;
  }
  if (act === "revit-kit") {
    t.disabled = true;
    try { await downloadRevitKit(); } catch (error) { alert(error.message); } finally { t.disabled = false; }
    return;
  }
  if (act === "revit" && state.source === "ifc") {
    const projectSummary = summary(d);
    const name = (state.fileName || "reclaim").replace(/\.ifc$/i, "").replace(/[<>:"/\\|?*]/g, "_");
    const crushRows = exportElementRows(d, "crush");
    const stages = sequenceByGlobalId(d);
    const elements = exportElementRows(d).map((r, index) => {
      const crush = r.category === "adjustment" ? null : crushRows[index];
      return {
        GlobalId: r.globalId,
        ElementId: String(r.tag ?? ""),
        Category: r.category,
        RC_Waste: r.stream,
        RC_Method: r.method,
        ...(r.category !== "adjustment" && exportPlanKey(d, r) ? { RC_PlanMethod: MAP_LABEL[exportPlanKey(d, r)] } : {}),
        ...(r.category !== "adjustment" && stages.has(r.globalId) ? { RC_Stage: stages.get(r.globalId).name, RC_Order: stages.get(r.globalId).order + 1 } : {}),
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
        disposal: Math.round(exportResult(d, key).disposal),
        revenue: Math.round(exportResult(d, key).revenue),
      }])),
    }, null, 2), "application/json");
  }
  if (act === "csv") {
    const rows = exportElementRows(d);
    const lines = toCsv(rows).trimEnd().split("\n");
    const stages = sequenceByGlobalId(d);
    const csv = [lines[0] + ",RC_PlanMethod,RC_Stage,RC_Order", ...lines.slice(1).map((line, i) => {
      const stage = rows[i].category === "adjustment" ? null : stages.get(rows[i].globalId);
      return line + "," + (MAP_LABEL[exportPlanKey(d, rows[i])] ?? "") + "," + (stage?.name ?? "") + "," + (stage ? stage.order + 1 : "");
    })].join("\n") + "\n";
    return download("reclaim_elements.csv", "\ufeff" + csv, "text/csv");
  }
  if (act === "json") return download("reclaim_summary.json", JSON.stringify(summary(d), null, 2), "application/json");
  if (act === "print-detail" && d?.cmp) return printReport(d);
  if (act === "plan-doc" && d?.cmp) return openDemolitionPlan(d);
  if (act === "plan-doc-print" && d?.cmp) return openDemolitionPlan(d, { print: true });
  if (act === "print" && d?.cmp) return printConclusion(d, false);
});

document.addEventListener("keydown", e => {
  const kitMenu = $("#revit-kit-menu");
  if (e.key === "Escape" && kitMenu?.open) {
    kitMenu.open = false;
    kitMenu.querySelector("summary").focus();
  }
  const menu = $("#analysis-menu");
  if (e.key === "Escape" && menu.open) {
    menu.open = false;
    menu.querySelector("summary").focus();
  }
});

document.addEventListener("change", async (e) => {
  const t = e.target;
  if (t.id === "seq-type") {
    if (TIMELINER_TYPES.includes(t.value)) mapState.seqType = t.value;
    return;
  }
  if (t.id === "seq-start") {
    if (!parseDate(t.value)) return;
    mapState.seqStart = t.value;
    if (mapState.d && $("#seq-table")) $("#seq-table").innerHTML = sequenceTable(mapState.d);
    return;
  }
  if (state.model?.scenario && t.dataset?.assignedElement) {
    const id = Number(t.dataset.assignedElement);
    const d = derive();
    if (SCENARIO_METHODS.includes(t.value) && d?.manualPlan?.structureByElement && Object.hasOwn(d.manualPlan.structureByElement, id)
        && d.classified.some(el => el.expressID === id)) {
      state.manualPlan = { ...d.manualPlan, structureByElement: { ...d.manualPlan.structureByElement, [id]: t.value } };
      render();
      ($(`[data-assigned-element="${id}"]`) ?? $("#scenario-method"))?.focus({ preventScroll: true });
    }
    return;
  }
  if (state.model?.scenario && (t.id === "scenario-floor" || t.id === "scenario-method")) {
    state[t.id === "scenario-floor" ? "scenarioFloor" : "scenarioMethod"] = t.value;
    render();
    $(`#${t.id}`)?.focus({ preventScroll: true });
    return;
  }
  if (t.id === "insight-carbon-price") {
    const price = t.value === "" ? defaultCarbonPrice : Number(t.value);
    if (Number.isSafeInteger(price) && price >= 0) state.insightCarbonPrice = price;
    return render();
  }
  if (t.id === "environmental-budget") {
    const pct = t.value === "" ? ENVIRONMENTAL_PLAN_DEFAULT_MAX_EXTRA_PCT : Number(t.value);
    if (Number.isFinite(pct) && pct >= 0 && pct <= 100) state.environmentalBudgetPct = pct;
    return render();
  }
  if (t.name === "report") {
    if (state.model?.scenario) {
      state.reportUsesManual = t.value === "manual";
      return render();
    }
    mountMethodMap(mapState.d);
    updateMethodMap();
    return;
  }
  if (t.name === "impact") {
    if (Object.hasOwn(RESULT_OPTIONS, t.value)) state.impactFocus = t.value;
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
      const { planConditions } = await import("./plan.js?v=ifc-assigned-input-20261207");
      if (version !== loadVersion || !uploadedIfc()) return;
      const conditions = planConditions(plan, { sites: SITES, equipments: EQUIPMENT });
      const reference = referenceFor(plan, null, conditions);
      const previousSchedule = workReference();
      const { scope, basementCapOwner, ...conditionsToApply } = conditions.values;
      Object.assign(state, conditionsToApply, {
        usage: planUsage(plan.building, state.usage), reference, planNotes: conditions.notes,
        needsMountedProduction: conditions.needsMountedProduction, linkedPlanError: "",
      });
      if (basementCapOwner != null && basementCapOwner !== state.basementCapOwner) {
        state.basementCapOwner = basementCapOwner;
        state.cutScopeChecked = false;
      }
      if (scope && scope !== "unknown" && state.scope !== scope) {
        state.scope = scope;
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
      state.asbestosStatus = planAsbestosStatus(plan);
      if (plan.building.height_m > 0) state.height = undefined;
      for (const [mode, , suffix] of concreteCutModes) for (const field of Object.keys(workScheduleFields)) {
        const value = previousSchedule?.[mode]?.[field];
        const key = workKey(field, suffix);
        if (value != null && state[key] === value) state[key] = undefined;
      }
      applyReferenceSchedule(true);
      state.error = "";
    } catch (error) {
      if (version !== loadVersion) return;
      state.error = "계획서 연결 실패 · " + error.message;
    }
    sim = null; return render();
  }
  if (t.id === "drawingfile" && t.files[0]) { const file = t.files[0]; t.value = ""; return startDrawing(file); }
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
  else if (t.dataset.site && haulData) {
    const level = t.dataset.site, value = t.value || undefined;
    if (level === "sido") setSite(value ? { sido: value } : null, "manual");
    else if (level === "sgg") setSite(value ? sggDistance(haulData, state.siteSido, value) : { sido: state.siteSido }, "manual");
    else setSite(value ? findDong(haulData, value) : sggDistance(haulData, state.siteSido, state.siteSgg), "manual");
    if (state.siteHaulKm == null) state.siteSource = undefined;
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
  else if (t.dataset.set === "concreteCase") state.concreteCase = concreteCaseFor(t.value);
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
    const planFloors = state.scope === reference?.scope ? reference.plan.building?.floors_above : null;
    state.floors = state.scope === "below" ? 0 : Number.isInteger(planFloors) && planFloors >= 0
      ? planFloors : state.model.aboveFloors ?? state.model.floors;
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
  if (f && /\.pdf$/i.test(f.name)) return startDrawing(f);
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

const kitPop = $("#revit-kit-pop");
if (kitPop) kitPop.innerHTML = revitKitMenu();
render();
loadRevitFiles().then(() => {
  if (kitPop) kitPop.innerHTML = revitKitMenu();
  if (state.tab === "export") render();
});
