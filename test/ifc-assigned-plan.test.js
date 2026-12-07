import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assignedElementMethod, assignedStructureGroup, priceAssignedPlan } from "../assets/js/ifc-assigned-plan.js";
import { areaJob } from "../assets/js/insight-data.js";
import { elementMethod } from "../assets/js/method-map.js";
import { costScenario, NO_PLAN, paramValues } from "../assets/js/scenario.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const p = paramValues(rates);
const job = areaJob(rates, { usage: "공동주택", area: 420, floors: 2, site: "normal", labor: "quantity" });
const member = (expressID, category, storeyIndex, tons, stream = "concrete") => ({
  expressID, category, storeyIndex, stream, parts: [{ stream, tons }],
});

test("동일 층의 개별 부재 공법을 먼저 적용하고 나머지 물량은 층과 부재 그룹 공법을 사용한다", () => {
  const classified = [
    member(10, "wall", 1, 20), member(11, "wall", 1, 10), member(12, "wall", 1, 30),
    member(13, "wall", 2, 10), member(14, "beam", 2, 15), member(15, "slab", 1, 15),
    member(16, "footing", 1, 5), member(17, "plate", 2, 5, "metal"),
  ];
  const q = { ...job, t: { ...job.t, concrete: 130 }, concrete_m3: 130 / 2.4 };
  const plan = { ...NO_PLAN, structure: { wall: "cut", slab: "crush", frame: "crush" },
    structureBySegment: { "wall:1": "mech", "beam:2": "cut" },
    structureByElement: { 10: "crush", 11: "cut", 14: "mech", 17: "cut" },
  };
  const result = priceAssignedPlan(q, p, classified, plan);
  const expected = costScenario({ ...q,
    plan: { ...NO_PLAN, structureBySegment: { a: "cut", b: "mech", c: "mech" } },
    structureSegments: [{ key: "a", group: "wall", share: 20 / 130 }, { key: "b", group: "wall", share: 30 / 130 },
      { key: "c", group: "frame", share: 15 / 130 }],
  }, p, "selective");

  assert.equal(result.plan, plan);
  assert.deepEqual(result.assignedStructure, { pricedElements: 4, unpricedElements: 1 });
  assert.ok(Math.abs(result.total - expected.total) < 1e-7);
  assert.ok(Math.abs(result.days - expected.days) < 1e-9);
  assert.ok(Math.abs(result.carbon.net - expected.carbon.net) < 1e-9);
  assert.ok(Math.abs(result.recovery.tons - expected.recovery.tons) < 1e-9);
  assert.equal(elementMethod(classified[0], plan), "crush");
  assert.equal(elementMethod(classified[1], plan), "cut");
  assert.equal(elementMethod(classified[2], plan), "mech");
  assert.equal(elementMethod(classified[7], plan), "cut");
});

test("지원하지 않는 부재와 공법의 지정값을 계산과 지도에 적용하지 않는다", () => {
  const wall = member(20, "wall", 1, 10);
  const window = member(21, "window", 1, 10, "glass");
  const retained = { ...member(22, "beam", 1, 10), removeInPlan: false };
  const plan = { ...NO_PLAN, structure: { wall: "crush", slab: "crush", frame: "crush" },
    structureByElement: { 20: "unsupported", 21: "cut", 22: "cut" },
  };
  const result = priceAssignedPlan(job, p, [wall, window, retained], plan);

  assert.equal(assignedStructureGroup(wall), "wall");
  assert.equal(assignedElementMethod(wall, plan), null);
  assert.equal(assignedElementMethod(window, plan), null);
  assert.equal(assignedElementMethod(retained, plan), null);
  assert.equal(elementMethod(wall, plan), "crush");
  assert.equal(elementMethod(window, plan), "opening");
  assert.deepEqual(result.assignedStructure, { pricedElements: 0, unpricedElements: 0 });
  assert.equal(result.mode, "crush");
  assert.equal(result.total, costScenario(job, p, "crush").total);
});
