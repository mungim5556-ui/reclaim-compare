import assert from "node:assert/strict";
import test from "node:test";
import { groupShares, structureLevels } from "../assets/js/structure-levels.js";

const concrete = (category, tons, storeyIndex) => ({ category, floor: storeyIndex ?? 1, storeyIndex, parts: [{ stream: "concrete", tons }] });

test("IFC 층별 구조 부재는 실제 층 배정과 폐콘크리트 물량을 사용한다", () => {
  const { levels, segments, floorSegments } = structureLevels([
    concrete("slab", 30, 1),
    concrete("roof", 15, 4),
    concrete("wall", 20, 1),
    concrete("wall", 10),
    concrete("beam", 5, 2),
    concrete("column", 10, 2),
    concrete("footing", 10, 1),
    concrete("slab", 0, 3),
    { category: "wall", storeyIndex: 3, parts: [{ stream: "metal", tons: 10 }, { stream: "excluded", tons: 99 }] },
  ], [{ name: "B1" }, { name: "1F" }, { name: "2F" }, { name: "옥상" }]);
  assert.deepEqual(levels, [{ key: "1", label: "B1" }, { key: "2", label: "1F" }, { key: "4", label: "옥상" }]);
  const byKey = Object.fromEntries(segments.map(segment => [segment.key, segment]));
  assert.equal(byKey["slab:4"].share, 0.15);
  assert.equal(byKey["frame:2"].count, 2);
  assert.equal(byKey["frame:2"].share, 0.15);
  assert.equal(byKey["wall:unassigned"].floor, "");
  assert.equal(byKey["wall:unassigned"].share, 0.1);
  assert.equal(byKey["other:unassigned"].group, null);
  assert.ok(Math.abs(segments.reduce((sum, segment) => sum + segment.share, 0) - 1) < 1e-12);
  const byPart = Object.fromEntries(floorSegments.map(segment => [segment.key, segment]));
  assert.equal(byPart["frame:2"], undefined);
  assert.deepEqual(byPart["column:2"], { key: "column:2", group: "frame", floor: "2", tons: 10, count: 1, kind: "column", label: "1F · 기둥", share: 0.1 });
  assert.equal(byPart["beam:2"].share, 0.05);
  assert.equal(byPart["wall:unassigned"].floor, "");
  assert.ok(Math.abs(floorSegments.reduce((sum, segment) => sum + segment.share, 0) - 1) < 1e-12);
  assert.deepEqual(groupShares(floorSegments, 100), groupShares(segments, 100));
});

test("동일한 IFC 층 이름과 자료가 없는 층을 구분한다", () => {
  const { levels, floorSegments } = structureLevels([
    concrete("slab", 1, 1), concrete("slab", 1, 2), concrete("slab", 1, 3), concrete("slab", 1, 4), concrete("column", 2),
  ], [{ name: "동일 층" }, { name: "동일 층" }, { name: " " }]);
  assert.deepEqual(levels.map(level => level.label), ["동일 층 (레벨 1)", "동일 층 (레벨 2)", "IFC 레벨 3"]);
  assert.deepEqual(floorSegments.find(segment => segment.key === "frame:unassigned"), {
    key: "frame:unassigned", group: "frame", floor: "", tons: 2, count: 1, label: "층 미지정 · 기둥·보", share: 1 / 3, kind: "frame",
  });
  assert.deepEqual(structureLevels([]), { levels: [], segments: [], floorSegments: [] });
});
