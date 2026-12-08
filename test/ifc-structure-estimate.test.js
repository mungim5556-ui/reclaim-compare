import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { costScenario, NO_PLAN, paramValues, planOptions, streamTons } from "../assets/js/scenario.js";
import { groupShares, structureLevels } from "../assets/js/structure-levels.js";

const p = paramValues(JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url))));
const part = (category, tons, storeyIndex) => ({ category, storeyIndex, parts: [{ stream: "concrete", tons }] });
const { segments } = structureLevels([
  part("wall", 40, 1), part("wall", 20, 2), part("roof", 30, 2), part("footing", 10),
], [{ name: "1층" }, { name: "2층" }]);
const { other, ...structureShares } = groupShares(segments, 100);
const q = {
  t: { concrete: 100 }, concrete_m3: 42, rebarFromConcrete: true,
  area_m2: 300, floors: 2, site: "normal", structureShares,
};
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);

test("IFC 구조 부재 비중에 기타 콘크리트와 물량 없는 그룹을 배분하지 않는다", () => {
  assert.deepEqual(q.structureShares, { wall: 0.6, slab: 0.3, frame: 0 });
  near(other, 0.1);
  const expanded = groupShares(segments, 200);
  assert.deepEqual({ wall: expanded.wall, slab: expanded.slab, frame: expanded.frame }, { wall: 0.3, slab: 0.15, frame: 0 });
  near(expanded.other, 0.55);
  assert.deepEqual(groupShares([], 100), { wall: 0, slab: 0, frame: 0, other: 1 });
  assert.deepEqual(groupShares([{ group: null, tons: 100, share: 1 }], 100), { wall: 0, slab: 0, frame: 0, other: 1 });

  const structure = { wall: "mech", slab: "cut" };
  const base = costScenario({ ...q, plan: { ...NO_PLAN, structure } }, p, "selective");
  const concrete = streamTons(q, p).t.concrete;
  near(base.structure.tons.wall, concrete * 0.6);
  near(base.structure.tons.slab, concrete * 0.3);
  near(concrete - base.structure.tons.wall - base.structure.tons.slab, concrete * 0.1);

  const floorPlan = { ...NO_PLAN, structure, structureBySegment: { "wall:1": "crush" } };
  const floor = costScenario({ ...q, structureSegments: segments, plan: floorPlan }, p, "selective");
  near(floor.structure.tons.wall, concrete * 0.2);
  near(floor.structure.tons.slab, concrete * 0.3);
});

test("IFC 물량이 없는 부재에는 공법을 추천하거나 준비비를 부과하지 않는다", () => {
  const rates = { ...p, sm_cut_fixed: 1_000_000, sm_cut_fixed_days: 4 };
  const none = costScenario({ ...q, plan: NO_PLAN }, rates, "selective");
  const phantom = costScenario({ ...q, plan: { ...NO_PLAN, structure: { frame: "cut" } } }, rates, "selective");
  assert.equal(phantom.total, none.total);
  assert.equal(phantom.days, none.days);
  assert.deepEqual(phantom.structure.tons, {});

  const plans = planOptions({ ...q, floors: 15, blastAllowed: true }, p);
  assert.ok(plans.all.every(o => o.plan.structure.frame === "crush"));
  assert.deepEqual(plans.structSingle.frame, {});
  const blasts = plans.all.filter(o => o.plan.structure.wall === "blast");
  assert.ok(blasts.length > 0);
  assert.ok(blasts.every(o => o.plan.structure.slab === "blast"));
});
