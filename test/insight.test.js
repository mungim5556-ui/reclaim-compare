import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trainTree, predict, evaluate, rules, shareBy } from "../assets/js/insight.js";
import { generateDataset } from "../assets/js/insight-data.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));

test("인사이트: 의사결정나무가 단순한 규칙을 그대로 학습한다", () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({ area: i * 10, site: i % 2 ? "tight" : "normal", y: i * 10 > 1000 && i % 2 === 0 ? "big" : "small" }));
  const features = [{ key: "area" }, { key: "site", type: "cat" }];
  const tree = trainTree(rows, features, "y", { maxDepth: 3, minLeaf: 5 });
  assert.equal(predict(tree, { area: 1500, site: "normal" }), "big");
  assert.equal(predict(tree, { area: 1500, site: "tight" }), "small");
  assert.ok(evaluate(rows, features, "y", { maxDepth: 3, minLeaf: 5 }).test >= 0.9);
  assert.ok(rules(tree, (f, op, v) => `${f.key}${op}${v}`).length >= 2);
  assert.equal(shareBy(rows, "area", r => r.y === "big", 2)[1].share > 0.4, true);
});

test("인사이트: 가상 건물 데이터셋의 각 행은 최적 조합과 건물 조건을 담는다", () => {
  const data = generateDataset(rates, { n: 6, seed: 11 });
  assert.equal(data.rows.length, 6);
  for (const row of data.rows) {
    assert.ok(row.area > 0 && row.floors >= 1);
    assert.ok(["crush", "mech", "cut", "topple", "blast"].includes(row.structMain));
    assert.equal(typeof row.finish, "boolean");
    assert.ok(Number.isFinite(row.delta) && Number.isFinite(row.co2Saved));
    if (row.floors > 5) assert.notEqual(row.structMain, "topple");
  }
});
