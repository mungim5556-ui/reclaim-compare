import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ifcScopeElements } from "../assets/js/ifc.js";
import { reportHtml, scheduleBasisLabel, steelScheduleBasis } from "../assets/js/report.js";
import { compare, costScenario, methodScheduleResearch, NO_PLAN, paramValues, quantitiesFromArea, schedule, workScheduleIssues } from "../assets/js/scenario.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const p = paramValues(rates);
const q = {
  area_m2: 965.04, floors: 4, site: "tight", equipment: "mounted", labor: "quantity",
  concrete_m3: 500, t: { concrete: 1200 }, finishAreas: { board: 1500, tile: 0 },
  finishBaseline: { board: 0.6, tile: 1 }, windowMode: "both", windowArea: 0,
};

test("조사 공기는 고정기간에 연면적·장비조에 따른 변동기간을 더한다", () => {
  const one = methodScheduleResearch(1000, p);
  assert.equal(one.production, 50);
  assert.equal(one.volumePerM2, 0.58);
  assert.deepEqual(one.methods, {
    crush: { fixedDays: 22, variableDaysPer1000m2: 11.6, totalDays: 33.6 },
    topple: { fixedDays: 14, variableDaysPer1000m2: 11.6, totalDays: 25.6 },
    blast: { fixedDays: 40, variableDaysPer1000m2: 6.7, totalDays: 46.7 },
  });
  assert.equal(Math.round(one.crossoverM2), 3673);
  assert.equal(one.blastFasterAboveCrossover, true);
  const atCrossover = methodScheduleResearch(one.crossoverM2, p).methods;
  assert.ok(Math.abs(atCrossover.crush.totalDays - atCrossover.blast.totalDays) < 1e-10);

  const two = methodScheduleResearch(1000, p, { crews: 2, rebarCut: true });
  assert.equal(two.production, 45);
  assert.equal(two.methods.crush.totalDays, 22 + 580 / (45 * 2));
  assert.equal(two.methods.topple.totalDays, 14 + 580 / (45 * 2));
  assert.equal(two.methods.blast.totalDays, 40 + 6.7 / 2);
  const atTwoCrewCrossover = methodScheduleResearch(two.crossoverM2, p, { crews: 2, rebarCut: true }).methods;
  assert.ok(Math.abs(atTwoCrewCrossover.crush.totalDays - atTwoCrewCrossover.blast.totalDays) < 1e-10);
});

test("조사 공기 교차점은 양의 연면적에서만 표시한다", () => {
  const defaults = methodScheduleResearch(1000, p);
  const sameSlope = { ...p, research_blast_days_per_1000m2: defaults.methods.crush.variableDaysPer1000m2 };
  assert.equal(methodScheduleResearch(1000, sameSlope).crossoverM2, null);
  assert.equal(methodScheduleResearch(1000, { ...p, research_blast_fixed_days: 10 }).crossoverM2, null);
  const reverse = methodScheduleResearch(1000, { ...p, research_blast_fixed_days: 10, research_blast_days_per_1000m2: 20 });
  assert.ok(reverse.crossoverM2 > 0);
  assert.equal(reverse.blastFasterAboveCrossover, false);
  assert.equal(methodScheduleResearch(1000, p, { crews: 0 }), null);
  assert.equal(methodScheduleResearch(1000, { ...p, crush_m3_per_day: 0 }), null);
  assert.equal(methodScheduleResearch(0, p), null);
});

test("면적 RC 계획의 조사 공기·비용 공기·간접비가 같은 일수를 사용한다", () => {
  const input = { ...quantitiesFromArea(2400, "공동주택", rates), floors: 5, scope: "above", structure: "rc" };
  const { crush, selective } = compare(input, p);
  const days = methodScheduleResearch(2400, p).methods.crush.totalDays;
  assert.equal(crush.schedule.sources.total, "research");
  assert.match(scheduleBasisLabel(crush.schedule), /공기 조사식 · 압쇄/);
  assert.ok(Math.abs(days - 49.84) < 1e-9);
  assert.equal(crush.schedule.total, crush.days);
  assert.ok(Math.abs(crush.days - days) < 1e-9);
  assert.ok(Math.abs(crush.schedule.phaseDays - days) < 1e-9);
  assert.equal(crush.indirect, crush.days * p.indirect_per_day);
  assert.equal(crush.rows.find(row => row.item === "상시 작업유도·감시").qty, crush.days * p.crew_standing);
  assert.ok(Math.abs(selective.days - days - selective.schedule.extension) < 1e-9);
});

test("발파는 전체 적용 및 기존 후보 조건에서만 사례 공기를 사용한다", () => {
  const input = { ...quantitiesFromArea(12000, "공동주택", rates), floors: 9, height: 30, site: "normal",
    scope: "above", structure: "rc", blastAllowed: true, plan: { ...NO_PLAN, structure: { wall: "blast", slab: "blast", frame: "blast" } } };
  const result = costScenario(input, { ...p, sm_blast_fixed_days: 999 }, "selective");
  assert.equal(result.schedule.research.method, "blast");
  assert.equal(result.schedule.research.fixedDays, 40);
  assert.ok(Math.abs(result.days - (40 + 12 * 6.7)) < 1e-9);
  assert.equal(result.indirect, result.days * p.indirect_per_day);
  assert.equal(schedule(input, p, "crush").sources.total, "estimate");
  for (const changed of [{ floors: 7 }, { blastAllowed: false }, { basis: "IFC" }, { scope: "partial" }]) {
    const timing = schedule({ ...input, ...changed }, p, "selective");
    assert.notEqual(timing.research?.method, "blast");
    assert.deepEqual(timing.unverifiedMethods, ["blast"]);
  }
  const directed = costScenario({ ...input, workSchedule: { selective: { totalDays: 33, structureDays: 19 } } }, p, "selective");
  assert.equal(directed.days, 33);
  assert.equal(directed.schedule.structure, 19);
  assert.deepEqual(directed.schedule.unverifiedMethods, []);
});

test("전도 참고값은 혼합 계획에 적용하지 않고 현장 공정과 병렬 효율을 구분한다", () => {
  const input = { ...quantitiesFromArea(4000, "공동주택", rates), floors: 3, scope: "above", structure: "rc",
    site: "wide", parallelGain: 0.5, plan: { ...NO_PLAN, structure: { wall: "topple", slab: "crush", frame: "crush" } } };
  const { crush, selective } = compare(input, p);
  const research = methodScheduleResearch(4000, p, { crews: 2, parallelGain: 0.5 });
  assert.equal(crush.schedule.research.effectiveCrews, 1.5);
  assert.ok(Math.abs(crush.days - research.methods.crush.totalDays) < 1e-9);
  assert.deepEqual(selective.schedule.unverifiedMethods, ["topple"]);
  assert.equal(selective.days, crush.days);
  for (const changed of [{ basis: "IFC" }, { basementIncluded: true }, { equipment: "mounted" }, { steelWork: true },
    { scope: "partial" }, { structureFactor: 1.05 }, { workSchedule: { crush: { structureDays: 15 } } }]) {
    assert.equal(schedule({ ...input, ...changed }, p, "crush").research, null);
  }
});

test("철골 기간의 공법별 공정표 출처와 포함 확인 상태를 보고서에도 공유한다", () => {
  const steel = { ...q, steelWork: true };
  const defaultTiming = steelScheduleBasis(compare(steel, p));
  assert.equal(defaultTiming.duration_by_mode.crush.duration_excluded, true);
  assert.equal(defaultTiming.duration_by_mode.selective.duration_excluded, true);

  const withCrush = { ...steel, workSchedule: { crush: { totalDays: 22 } } };
  const referenced = steelScheduleBasis(compare(withCrush, p));
  assert.equal(referenced.duration_by_mode.crush.source, "input");
  assert.equal(referenced.duration_by_mode.selective.source, "crush-reference");
  assert.equal(referenced.duration_by_mode.selective.duration_excluded, null);

  const partlyEntered = { ...steel, workSchedule: { crush: { structureDays: 11 } } };
  const structureTiming = steelScheduleBasis(compare(partlyEntered, p));
  assert.match(structureTiming.duration_by_mode.crush.label, /입력 구조체 작업일 적용/);
  assert.equal(structureTiming.duration_by_mode.crush.duration_excluded, null);

  const entered = { ...withCrush, workSchedule: { ...withCrush.workSchedule, selective: { totalDays: 25 } } };
  const result = compare(entered, p);
  assert.equal(result.crush.days, 22);
  assert.equal(result.selective.days, 25);
  const both = steelScheduleBasis(result);
  assert.equal(both.duration_excluded, null);
  assert.equal(both.duration_by_mode.selective.source, "input");
  const html = reportHtml({ summary: { steel_dismantling: both }, elements: [] });
  assert.ok(html.includes(both.duration_label));
  assert.doesNotMatch(html, /철골 공기 미반영/);
});

test("계획서 전체·구조체 일수는 작업일에 적용하며 굴착기 가동시간과 따로 처리한다", () => {
  const defaults = compare(q, p);
  const input = { ...q, workSchedule: { crush: { totalDays: 15, structureDays: 11 } } };
  const result = compare(input, p);
  assert.equal(result.crush.days, 15);
  assert.equal(result.crush.schedule.structure, 11);
  assert.equal(result.crush.schedule.sources.structure, "input");
  assert.equal(result.crush.schedule.modelTotal, defaults.crush.days);
  assert.equal(result.crush.excavatorHours, defaults.crush.excavatorHours);
  assert.equal(result.crush.indirect, 15 * p.indirect_per_day);
  assert.equal(result.selective.schedule.sources.total, "crush-reference");
  assert.ok(Math.abs(result.deltaDays - defaults.deltaDays) < 1e-6);
  assert.deepEqual(workScheduleIssues(input), []);
});

test("공법별 작업일·실제 가동시간·구조체 장비 패키지와 별도 공종을 독립 적용한다", () => {
  const input = { ...q, scope: "below", basementFloors: 4, workSchedule: {
    crush: { totalDays: 12, structureDays: 10, excavatorHours: 32, equipmentQuote: 0, extraWorksCost: 500000 },
    selective: { totalDays: 16, structureDays: 11, setupDays: 0, excavatorHours: 48, equipmentQuote: 1000000, extraWorksCost: 0 },
  } };
  const result = compare(input, p);
  assert.equal(result.deltaDays, 4);
  assert.equal(result.selective.schedule.setup, 0);
  assert.ok(Math.abs(result.crush.excavatorHours - 32) < 1e-6);
  assert.ok(Math.abs(result.selective.equipmentCrewDays - 48 / p.hours_per_day) < 1e-6);
  assert.equal(result.crush.equipment, 500000);
  assert.ok(result.selective.equipment > 1000000);
  assert.ok(!result.selective.rows.some(row => row.item.startsWith("이동식 크레인")));
  assert.deepEqual(workScheduleIssues(input), []);
});

test("일정 합계에서 공종 병행을 허용하고 개별 입력이 전체 작업일을 넘으면 확인한다", () => {
  const input = { ...q, workSchedule: { crush: { totalDays: 11, setupDays: 4, interiorDays: 5, structureDays: 8 } } };
  const result = compare(input, p);
  assert.deepEqual(workScheduleIssues(input), []);
  assert.equal(result.crush.days, 11);
  assert.ok(result.crush.schedule.phaseDifference > 0);
  assert.match(workScheduleIssues({ ...input, workSchedule: { crush: { totalDays: 5, structureDays: 8 } } })[0], /초과/);
});

test("지상·지하 범위는 경계 슬래브를 한쪽에만 집계한다", () => {
  const floor = { category: "slab" };
  const cap = { category: "roof", basementCap: true };
  const footing = { category: "footing" };
  const basementWall = { category: "wall", basement: true };
  const elements = [floor, cap, footing, basementWall];
  assert.deepEqual(ifcScopeElements(elements, "above"), [floor]);
  assert.deepEqual(ifcScopeElements(elements, "below"), [cap, footing, basementWall]);
  const aboveOwner = { basementCapOwner: "above" };
  assert.deepEqual(ifcScopeElements(elements, "above", aboveOwner), [floor, cap]);
  assert.deepEqual(ifcScopeElements(elements, "below", aboveOwner), [footing, basementWall]);
  const noFoundation = { includeBasementCap: false, includeFoundation: false };
  assert.deepEqual(ifcScopeElements(elements, "above", noFoundation), [floor, cap]);
  assert.deepEqual(ifcScopeElements(elements, "below", noFoundation), [basementWall]);
  assert.deepEqual(ifcScopeElements(elements, "below", { ...noFoundation, basementCapOwner: "below" }), [cap, basementWall]);
  assert.equal(ifcScopeElements(elements, "full"), elements);
  assert.equal(ifcScopeElements(elements, "partial"), elements);
});
