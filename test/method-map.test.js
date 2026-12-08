import assert from "node:assert/strict";
import test from "node:test";
import { elementMethod, methodTotals, mapLevels, floorPlanSvg, planBounds, meshPlanPath } from "../assets/js/method-map.js";

const concrete = (category, storeyIndex, extra = {}) => ({ expressID: Math.random(), category, storeyIndex, tons: 10, parts: [{ stream: "concrete", tons: 10 }], ...extra });
const plan = { finish: true, services: false, metal: true, structure: { wall: "cut", slab: "mech", frame: "crush" }, structureBySegment: { "wall:2": "crush" } };

test("부재마다 조합의 공법을 배정한다", () => {
  assert.equal(elementMethod(concrete("wall", 1), plan), "cut");
  assert.equal(elementMethod(concrete("wall", 2), plan), "crush"); // 층별 지정이 우선
  assert.equal(elementMethod(concrete("roof", 3), plan), "mech");
  assert.equal(elementMethod(concrete("column", 1), plan), "crush");
  assert.equal(elementMethod(concrete("footing", 1), plan), "crush");
  assert.equal(elementMethod({ category: "window", parts: [] }, plan), "opening");
  assert.equal(elementMethod({ category: "pipe", parts: [] }, plan), "together");
  assert.equal(elementMethod({ category: "pipe", parts: [] }, { ...plan, services: true }), "services");
  assert.equal(elementMethod({ category: "covering", parts: [{ stream: "board", tons: 1 }] }, plan), "finish");
  assert.equal(elementMethod({ category: "railing", parts: [{ stream: "metal", tons: 1 }] }, plan), "metal");
  assert.equal(elementMethod({ category: "wall", stream: "excluded", parts: [] }, plan), null);
  const totals = methodTotals([concrete("wall", 1), concrete("wall", 1), concrete("slab", 1)], plan);
  assert.deepEqual(totals.get("cut"), { count: 2, tons: 20 });
});

test("층별 기둥·보의 독립 선택을 우선하고 기존 층별 묶음도 적용한다", () => {
  const split = { ...plan, structureBySegment: { "frame:1": "mech", "column:1": "cut", "beam:1": "crush", "frame:2": "cut" } };
  assert.equal(elementMethod(concrete("column", 1), split), "cut");
  assert.equal(elementMethod(concrete("beam", 1), split), "crush");
  assert.equal(elementMethod(concrete("beam", 2), split), "cut");
  assert.equal(elementMethod(concrete("column", 3), split), "crush");
});

test("층별 평면도는 위에서 본 부재 형상을 공법 색으로 그린다", () => {
  // 1층 바닥 슬래브(10×8 m, 두께 0.2 m) 위에 벽 하나.
  const box = (id, [x0, y0, z0], [x1, y1, z1]) => {
    const v = [[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
    const f = [[0,1,2],[0,2,3],[4,6,5],[4,7,6],[0,4,5],[0,5,1],[1,5,6],[1,6,2],[2,6,7],[2,7,3],[3,7,4],[3,4,0]];
    return { expressID: id, positions: new Float32Array(v.flat()), normals: new Float32Array(24), index: new Uint32Array(f.flat()) };
  };
  const meshes = [box(1, [0, 0, 0], [10, 0.2, 8]), box(2, [0, 0.2, 0], [10, 3, 0.2]), box(3, [0, 3, 0], [10, 3.2, 8])];
  const classified = [concrete("slab", 1, { expressID: 1 }), concrete("wall", 1, { expressID: 2 }), concrete("slab", 2, { expressID: 3 })];
  const methods = new Map([[1, "mech"], [2, "cut"], [3, "mech"]]);
  const bounds = planBounds(meshes, new Set([1, 2, 3]));
  assert.deepEqual(bounds.map(v => Math.round(v * 10) / 10), [0, 0, 10, 8]);
  const path = meshPlanPath(meshes[1]);
  assert.equal(path.match(/M/g).length, 4); // 윗면·아랫면 삼각형만 남고 수직면은 빠진다.
  assert.ok(!path.includes("NaN"));
  const one = floorPlanSvg({ meshes, classified, floorKey: "1", methods, bounds });
  assert.equal(one.count, 2);
  assert.ok(one.svg.indexOf("#c9a227") < one.svg.indexOf("#3f7fd6")); // 슬래브가 벽보다 먼저(아래) 그려진다.
  const hidden = floorPlanSvg({ meshes, classified, floorKey: "1", methods, bounds, hidden: new Set(["cut"]) });
  assert.equal(hidden.count, 1);
  assert.deepEqual(mapLevels(classified, [{ name: "1F" }, { name: " " }]), [{ key: "1", label: "1F" }, { key: "2", label: "레벨 2" }]);
});
