import assert from "node:assert/strict";
import test from "node:test";
import { demolitionSequence, elementStateAt, playbackTimeline, splitDays, timelinerCsv, workdayDate, isoDate, parseDate } from "../assets/js/demolition-sequence.js";

const el = (expressID, category, storeyIndex, method, tons = 1) => ({ expressID, category, storeyIndex, tons, method });
const classified = [
  el(1, "slab", 1, "crush", 100), el(2, "wall", 1, "cut", 50), el(3, "slab", 2, "crush", 100), el(4, "wall", 2, "crush", 50),
  el(5, "roof", 3, "crush", 80), el(6, "window", 1, "opening"), el(7, "window", 2, "opening"), el(8, "covering", 2, "finish"),
  el(9, "footing", null, "crush", 40), el(10, "wall", 1, null),
];
const storeys = [{ name: "1층" }, { name: "2층" }, { name: "지붕층" }];
const start = new Date(2026, 11, 14); // 월요일

test("선행 분리 → 위층부터 구조체 → 기초 순서로 단계를 만든다", () => {
  const seq = demolitionSequence({ classified, methodOf: e => e.method, storeys, totalDays: 40, start });
  assert.deepEqual(seq.tasks.map(t => t.name), [
    "S01 창호 선철거", "S02 마감재 분리 해체", "S03 지붕층 구조체 해체", "S04 2층 구조체 해체", "S05 1층 구조체 해체", "S06 기초·기타 부재 해체",
  ]);
  assert.equal(seq.tasks.reduce((s, t) => s + t.days, 0), 40);
  assert.equal(seq.byId.has(10), false);
  // 한 층 안에서는 벽을 바닥 슬래브보다 먼저 철거한다.
  assert.deepEqual(seq.tasks[4].ids, [2, 1]);
  assert.equal(seq.byId.get(2).name, "S05 1층 구조체 해체");
  // 작업은 겹치지 않고 이어진다.
  seq.tasks.slice(1).forEach((t, i) => assert.equal(t.startDay, seq.tasks[i].endDay + 1));
  assert.equal(seq.tasks[0].start, "2026-12-14");
  assert.equal(seq.assumedDays, false);
});

test("공기가 없으면 30일로 가정하고 표시한다", () => {
  const seq = demolitionSequence({ classified, methodOf: e => e.method, storeys, totalDays: NaN, start });
  assert.equal(seq.totalDays, 30);
  assert.equal(seq.assumedDays, true);
});

test("일수 배분과 작업일 날짜", () => {
  assert.deepEqual(splitDays(10, [1, 1, 2]), [3, 2, 5]);
  assert.deepEqual(splitDays(3, [100, 0, 0]), [1, 1, 1]);
  assert.equal(splitDays(17, [5, 3, 9, 1]).reduce((s, v) => s + v, 0), 17);
  // 토요일 다음 작업일은 월요일 (일요일 제외)
  assert.equal(isoDate(workdayDate(new Date(2026, 11, 19), 1)), "2026-12-21");
  assert.equal(isoDate(workdayDate(new Date(2026, 11, 20), 0)), "2026-12-21");
  assert.equal(parseDate("2026-02-30"), null);
  assert.equal(isoDate(parseDate("2026-12-14")), "2026-12-14");
});

test("TimeLiner CSV는 작업 이름·기간·해체 유형을 담는다", () => {
  const seq = demolitionSequence({ classified, methodOf: e => e.method, storeys, totalDays: 12, start });
  const lines = timelinerCsv(seq).trim().split("\r\n");
  assert.equal(lines[0], "Task Name,Display ID,Planned Start,Planned End,Task Type,Workdays,Tons,Elements");
  assert.match(lines[1], /^S01 창호 선철거,S01,2026-12-14,2026-12-\d\d,Demolish,\d+,2\.0,2$/);
  assert.equal(lines.length, seq.tasks.length + 1);
});

test("재생 중 부재는 강조된 뒤 순서대로 사라진다", () => {
  const seq = demolitionSequence({ classified, methodOf: e => e.method, storeys, totalDays: 40, start });
  const spans = playbackTimeline(seq.tasks, 20);
  assert.ok(Math.abs(spans.at(-1).to - 20) < 1e-9);
  const first = seq.byId.get(6), second = seq.byId.get(7);
  assert.equal(elementStateAt(first, spans, 0), "active");
  assert.equal(elementStateAt(seq.byId.get(1), spans, 0), "wait");
  const mid = spans[0].from + (spans[0].to - spans[0].from) * 0.6;
  assert.equal(elementStateAt(first, spans, mid), "done");
  assert.equal(elementStateAt(second, spans, mid), "active");
  assert.equal(elementStateAt(second, spans, spans[0].to), "done");
  assert.equal(elementStateAt(undefined, spans, 5), "wait");
});
