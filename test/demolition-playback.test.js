import assert from "node:assert/strict";
import test from "node:test";
import { demolitionTimeline } from "../assets/js/demolition-playback.js";

test("지도는 선철거와 분리 작업을 먼저, 구조체는 위층부터, 기초는 마지막에 재생한다", () => {
  const elements = [
    { expressID: 1, category: "footing", storeyIndex: 1 },
    { expressID: 2, category: "wall", storeyIndex: 1 },
    { expressID: 3, category: "pipe", storeyIndex: 1 },
    { expressID: 4, category: "slab", storeyIndex: 2 },
    { expressID: 5, category: "window", storeyIndex: 2 },
    { expressID: 6, category: "covering", storeyIndex: 2 },
    { expressID: 7, category: "wall", storeyIndex: 2, removeInPlan: false },
    { expressID: 8, category: "wall" },
    { expressID: 9, category: "other", storeyIndex: 2 },
  ];
  const meshes = elements.filter(el => el.expressID !== 8);
  const methods = new Map([[1, "crush"], [2, "cut"], [3, "services"], [4, "crush"], [5, "opening"], [6, "together"], [7, "crush"], [8, "crush"]]);
  const timeline = demolitionTimeline(elements, methods, meshes, [{ name: "1F" }, { name: "2F" }]);

  assert.deepEqual(timeline.stages.map(stage => stage.ids), [[5], [3], [4, 6], [2], [1]]);
  assert.equal(timeline.stageById.get(4), 3);
  assert.match(timeline.stages[2].label, /2F/);
  assert.equal(timeline.stageById.size, 6);
});
