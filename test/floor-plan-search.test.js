import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { searchFloorPlans } from "../assets/js/floor-plan-search.js";
import { evaluatePlanOption, paramValues, planOptions, streamTons, structMethodDcost } from "../assets/js/scenario.js";

const p = paramValues(JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url))));
const model = {
  t: { concrete: 100, metal: 1, wood: 1 }, concrete_m3: 40, rebarFromConcrete: true,
  area_m2: 300, floors: 2, site: "normal", blastAllowed: false,
  structureShares: { wall: 0.3, slab: 0.3, frame: 0.3 },
  workSchedule: { crush: {}, selective: {} }, overlap: 0,
};
const segment = (kind, floor, share) => ({
  key: `${kind}:${floor || "unassigned"}`, group: ["column", "beam"].includes(kind) ? "frame" : kind,
  floor, share, label: `${floor}층 ${kind}`, tons: share * 100,
});
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

test("작은 IFC의 구조·비구조 조합을 모두 비교하고 한 층의 기둥과 보는 다른 공법을 적용한다", () => {
  const plans = planOptions(model, p, "cost");
  const segments = [segment("wall", "1", 0.4), segment("slab", "2", 0.4),
    segment("column", "2", 0.15), segment("beam", "2", 0.05)];
  const search = searchFloorPlans(model, p, plans, segments);
  const masks = 2 ** plans.keys.length;
  assert.equal(search.exhaustive, true);
  assert.equal(search.configurationCount, 16 * masks);
  assert.equal(search.evaluatedCount, 8 * masks);
  assert.deepEqual(search.candidates.slice(0, plans.candidates.length), plans.candidates);
  const mixed = search.extraCandidates.find(({ plan }) => plan.metal && !plan.finish
    && Object.keys(plan.structureBySegment).length === 2 && plan.structureBySegment["column:2"] === "cut"
    && plan.structureBySegment["slab:2"] === "cut");
  assert.ok(mixed);
  assert.ok(!Object.hasOwn(mixed.plan.structureBySegment, "beam:2"));
  const concrete = streamTons(model, p).t.concrete;
  near(mixed.result.structure.tons.frame, 0.225 * concrete);
  near(mixed.result.structure.tons.slab, 0.3 * concrete);
  near(mixed.result.structure.cost, 0.525 * concrete * structMethodDcost(p, "cut", "slab", model));
  assert.deepEqual(evaluatePlanOption({ ...model, structureSegments: search.pricingSegments }, p, mixed), mixed.result);
  assert.equal(model.structureSegments, undefined);
});

test("미지정 층과 기타 부재는 층별 변경 대상에서 제외하되 그룹의 물량은 보존한다", () => {
  const plans = planOptions(model, p, "cost");
  const segments = [segment("wall", "1", 0.2), segment("wall", "", 0.15),
    segment("slab", "", 0.15), segment("other", "", 0.3)];
  const search = searchFloorPlans(model, p, plans, segments);
  assert.equal(search.segmentCount, 1);
  assert.equal(search.exhaustive, true);
  assert.ok(search.pricingSegments.every(row => row.group !== "other"));
  near(search.pricingSegments.filter(row => row.group === "wall").reduce((sum, row) => sum + row.share, 0), 0.3);
  assert.equal(search.pricingSegments.find(row => row.group === "frame").key, "frame:unassigned");
  for (const candidate of search.extraCandidates) assert.deepEqual(candidate.plan.structureBySegment, { "wall:1": "cut" });
  assert.ok(!searchFloorPlans(model, p, plans).extraCandidates.length);
});

test("층이 많은 모델은 제한 안에서 한 구간·여러 구간 선택을 함께 비교하고 같은 입력의 결과가 일정하다", () => {
  const levels = Array.from({ length: 8 }, (_, i) => String(i + 1));
  const segments = levels.flatMap(floor => ["wall", "slab", "column", "beam"].map(kind => segment(kind, floor, 0.025)));
  const plans = planOptions(model, p, "cost");
  const maxEvaluations = 160;
  const search = searchFloorPlans(model, p, plans, segments, { maxEvaluations });
  assert.equal(search.exhaustive, false);
  assert.ok(search.configurationCount > maxEvaluations);
  assert.ok(search.evaluatedCount <= maxEvaluations);
  assert.ok(search.extraCandidates.some(({ plan }) => Object.keys(plan.structureBySegment).length === 1));
  assert.ok(search.extraCandidates.some(({ plan }) => Object.keys(plan.structureBySegment).length > 1));
  assert.ok(search.extraCandidates.every(({ plan }) => Object.values(plan.structureBySegment).every(method => method === "cut")));
  const repeat = searchFloorPlans(model, p, plans, segments, { maxEvaluations });
  assert.deepEqual(search.extraCandidates.map(o => o.plan), repeat.extraCandidates.map(o => o.plan));
});
