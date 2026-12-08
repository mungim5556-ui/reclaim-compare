import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { generateDataset, insightSnapshotMatches } from "../assets/js/insight-data.js";
import { paramValues } from "../assets/js/scenario.js";

const json = name => JSON.parse(readFileSync(new URL(`../assets/data/${name}.json`, import.meta.url)));
const rates = json("rates");
const snapshot = json("insight-dataset");

test("의사결정나무 스냅샷: 현재 기본 단가의 가상 건물 1,000건과 계획서 7건", () => {
  assert.equal(snapshot.rows.length, 1000);
  assert.equal(snapshot.cases.length, 7);
  assert.ok(insightSnapshotMatches(snapshot, paramValues(rates)));
  const replay = generateDataset(rates, { n: 12, seed: snapshot.seed, objective: snapshot.objective });
  assert.equal(snapshot.concreteCase, replay.concreteCase);
  const decisions = rows => rows.map(row => [row.finish, row.services, row.metal, row.wall, row.slab, row.frame]);
  assert.deepEqual(decisions(snapshot.rows.slice(0, replay.rows.length)), decisions(replay.rows));
});
