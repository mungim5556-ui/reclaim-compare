import assert from "node:assert/strict";
import test from "node:test";
import { demolitionSequence, elementStateAt, playbackTimeline, splitDays, timelinerCsv, timelinerElementCsv, workdayDate, isoDate, parseDate } from "../assets/js/demolition-sequence.js";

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
  assert.match(lines[1], /^S01 창호 선철거,S01,2026-12-14,2026-12-\d\d,철거,\d+,2\.0,2$/);
  assert.equal(lines.length, seq.tasks.length + 1);
});

test("TimeLiner 작업 유형 이름을 고를 수 있다 (기본 ‘철거’, 영문판 Demolish)", () => {
  const seq = demolitionSequence({ classified, methodOf: e => e.method, storeys, totalDays: 12, start });
  assert.match(timelinerCsv(seq, { taskType: "Demolish" }).split("\r\n")[1], /,Demolish,/);
  // 알 수 없는 이름은 기본값 철거로 둔다
  assert.match(timelinerCsv(seq, { taskType: "x" }).split("\r\n")[1], /,철거,/);
});

test("부재별 TimeLiner CSV: 부재마다 작업 하나, GlobalId를 표시 ID로, 단계 기간 안에서 순서대로", () => {
  const seq = demolitionSequence({ classified, methodOf: e => e.method, storeys, totalDays: 12, start });
  const info = new Map(classified.map(e => [e.expressID, { globalId: e.expressID === 9 ? "" : `G${e.expressID}`, category: e.category }]));
  const lines = timelinerElementCsv(seq, info).trim().split("\r\n");
  assert.equal(lines[0], "Task Name,Display ID,Planned Start,Planned End,Task Type,RC_Stage,RC_Order,Category");
  const rows = lines.slice(1).map(l => l.split(","));
  // 방법이 없는 부재(10)와 GlobalId가 없는 부재(9)는 빠진다
  assert.deepEqual(rows.map(r => r[1]).sort(), ["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"]);
  // 1층 구조체: 벽(2)이 슬래브(1)보다 먼저, RC_Order는 부재별 결과 CSV와 같은 번호
  const first = rows.find(r => r[1] === "G2"), second = rows.find(r => r[1] === "G1");
  assert.equal(first[5], seq.byId.get(2).name);
  assert.equal(first[6], "1"); assert.equal(second[6], "2");
  assert.ok(first[2] < second[2]);
  // 시각 형식과 작업 시간 안
  for (const r of rows) {
    assert.match(r[2], /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    assert.ok(r[2] <= r[3]);
    const h = Number(r[2].slice(11, 13));
    assert.ok(h >= 8 && h <= 17);
  }
  // 각 부재의 시작일은 소속 단계 기간 안
  for (const r of rows) {
    const t = seq.tasks.find(t => t.name === r[5]);
    assert.ok(r[2].slice(0, 10) >= t.start && r[2].slice(0, 10) <= t.end, r.join("|"));
  }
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
