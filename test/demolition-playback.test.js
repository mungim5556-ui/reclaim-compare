import assert from "node:assert/strict";
import test from "node:test";
import { demolitionPlaybackTiming, demolitionTimeline, floorDemolitionTimeline, guidedDemolitionTimeline } from "../assets/js/demolition-playback.js";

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

test("같은 층의 절단과 압쇄는 별도 단계로 재생한다", () => {
  const elements = [
    { expressID: 7, category: "beam", storeyIndex: 3 },
    { expressID: 8, category: "wall", storeyIndex: 3 },
    { expressID: 9, category: "covering", storeyIndex: 3 },
  ];
  const methods = new Map([[7, "cut"], [8, "crush"], [9, "together"]]);
  const timeline = demolitionTimeline(elements, methods, elements, []);
  assert.deepEqual(timeline.stages.map(stage => stage.ids), [[7], [8, 9]]);
  assert.match(timeline.stages[0].label, /절단/);
  assert.match(timeline.stages[1].label, /압쇄/);
});

test("대표층에서는 부재별로 확대하고 공법이 같은 아래층만 묶는다", () => {
  const elements = Array.from({ length: 4 }, (_, index) => [
    { expressID: index * 10 + 1, storeyIndex: index + 1, category: "wall" },
    { expressID: index * 10 + 2, storeyIndex: index + 1, category: "slab" },
    { expressID: index * 10 + 3, storeyIndex: index + 1, category: "window" },
  ]).flat();
  const methods = new Map(elements.map(el => [el.expressID, el.category === "window" ? "opening"
    : (el.category === "wall") === (el.storeyIndex >= 3) ? "cut" : "crush"]));
  const storeys = ["1F", "2F", "3F", "4F"].map(name => ({ name }));
  const timeline = guidedDemolitionTimeline(elements, methods, elements, storeys);
  assert.equal(timeline.representative, 4);
  assert.equal(timeline.stages[0].focus, 33);
  assert.equal(timeline.stages[0].level, 4);
  assert.deepEqual(timeline.stages.filter(stage => stage.focus != null).map(stage => stage.focus), [33, 31, 32, 12, 11]);
  assert.deepEqual(timeline.stages.filter(stage => stage.repeat).map(stage => stage.repeat.map(floor => floor.level)), [[3], [1]]);
  assert.equal(demolitionPlaybackTiming(timeline.stages).total, 60_000);
  assert(timeline.stages.filter(stage => stage.repeat).every(stage => stage.duration <= 1_500));
  assert.equal(timeline.stageById.size, elements.length);
});

test("전체 시연은 한 공종 안에서도 대표 부재를 차례로 보여준다", () => {
  const elements = [
    { expressID: 1, storeyIndex: 2, category: "wall" },
    { expressID: 2, storeyIndex: 2, category: "wall" },
    { expressID: 3, storeyIndex: 1, category: "wall" },
  ];
  const methods = new Map(elements.map(el => [el.expressID, "crush"]));
  const timeline = guidedDemolitionTimeline(elements, methods, elements, [{ name: "1F" }, { name: "2F" }]);
  assert.deepEqual(timeline.stages[0].shots, [1, 2]);
  assert.deepEqual(timeline.stages[1].repeat[0].ids, [3]);
  assert.equal(demolitionPlaybackTiming(timeline.stages).total, 60_000);
});

test("층별 재생은 지정한 층의 부재를 공종 순서에 맞춰 한 개씩 처리한다", () => {
  const timeline = { stages: [{ ids: [4, 3, 5] }, { ids: [1, 2] }] };
  const methods = new Map([[4, "opening"], [3, "opening"], [5, "opening"], [1, "crush"], [2, "crush"]]);
  const meshes = [1, 2, 3, 4, 5].map(id => ({ expressID: id, positions: [id, 0, 0, id + 1, 0, 1] }));
  const floor = floorDemolitionTimeline(timeline, new Set([1, 3, 4]), methods, meshes, (_, method) => method);
  assert.deepEqual(floor.stages.map(stage => stage.ids), [[3], [4], [1]]);
  assert.deepEqual(floor.stages.map(stage => stage.label), ["opening", "opening", "crush"]);
  assert(floor.stages.every(stage => stage.duration < 500));
  assert.equal(floor.stageById.get(1), 3);
});

test("층별 타임라인은 같은 층의 작업을 합치고 반복 구간에도 층마다 시간을 배정한다", () => {
  const upper = { key: "floor:4", label: "4F" };
  const timing = demolitionPlaybackTiming([
    { chapter: { key: "early", label: "선철거·분리" }, duration: 1800 },
    { chapter: upper, duration: 2100 }, { chapter: upper, duration: 2100 },
    { repeat: [{ level: 3, name: "3F" }, { level: 2, name: "2F" }, { level: 1, name: "1F" }], duration: 2550 },
  ]);
  assert.deepEqual(timing.starts, [0, 1800, 3900, 6000, 8550]);
  assert.deepEqual(timing.chapters.map(({ label, start, end }) => [label, start, end]), [
    ["선철거·분리", 0, 1800], ["4F", 1800, 6000], ["3F", 6000, 6850], ["2F", 6850, 7700], ["1F", 7700, 8550],
  ]);
  assert.equal(timing.total, 8550);
});

test("playbackAt은 화면 재생과 같은 단계·진행률을 준다", async () => {
  const { playbackAt } = await import("../assets/js/demolition-playback.js");
  const stages = [{ label: "a", duration: 1000 }, { label: "b", duration: 3000 }];
  assert.equal(playbackAt(stages, -1).frame, 0);
  assert.deepEqual([playbackAt(stages, 0).frame, playbackAt(stages, 0).progress], [1, 0]);
  assert.deepEqual([playbackAt(stages, 2500).frame, playbackAt(stages, 2500).stage.label, playbackAt(stages, 2500).progress], [2, "b", 0.5]);
  assert.equal(playbackAt(stages, 4000).frame, 3);
  assert.equal(playbackAt(stages, 0).total, 4000);
});

test("재생 속도는 0.5~2배 목록 안의 값만 쓴다", async () => {
  const { PLAYBACK_RATES, clampRate } = await import("../assets/js/demolition-playback.js");
  assert.deepEqual([PLAYBACK_RATES[0], PLAYBACK_RATES.at(-1)], [0.5, 2]);
  assert.equal(clampRate("1.5"), 1.5);
  assert.equal(clampRate(3), 1);
  assert.equal(clampRate("abc"), 1);
});
