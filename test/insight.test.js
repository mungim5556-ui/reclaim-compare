import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trainTree, predict, evaluate, rules, shareBy } from "../assets/js/insight.js";
import { applyAreaMaterialQuantities, areaJob, generateDataset, insightSnapshotMatches, isStructurePredictionEligible, mainStructuralMethod } from "../assets/js/insight-data.js";
import { paramValues, planOptions, quantitiesFromArea } from "../assets/js/scenario.js";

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
  assert.equal(data.concreteCase, "same");
  const params = paramValues(rates);
  assert.ok(insightSnapshotMatches(data, params));
  assert.ok(!insightSnapshotMatches(data, { ...params, window_ratio: params.window_ratio * 2 }));
  for (const row of data.rows) {
    assert.ok(row.area > 0 && row.floors >= 1);
    assert.ok(["crush", "mech", "cut", "topple", "blast"].includes(row.structMain));
    assert.equal(typeof row.finish, "boolean");
    assert.equal(typeof row.blast, "boolean");
    assert.ok(["wide", "normal", "tight", "restricted"].includes(row.site));
    if (!row.blast) assert.notEqual(row.structMain, "blast");
    assert.ok(Number.isFinite(row.delta) && Number.isFinite(row.co2Saved));
    if (row.floors > 5) assert.notEqual(row.structMain, "topple");
  }
});

test("인사이트: 면적 모드와 같은 창호·구조용 강재 물량을 사용한다", () => {
  const params = { ...paramValues(rates), window_ratio: 0.3 };
  for (const usage of ["공동주택", "비주거 철골", "비주거 SRC"]) {
    const job = areaJob(rates, { usage, area: 300, floors: 2, site: "normal", labor: "quantity" }, params);
    const manual = applyAreaMaterialQuantities({
      ...quantitiesFromArea(300, usage, rates), structure: "rc",
    }, params, rates, usage);
    assert.deepEqual(job.t, manual.t);
    assert.equal(job.windowArea, 90);
    assert.equal(job.windowGlassTons, 90 * rates.perArea.window_glass);
    assert.equal(job.pvcFrameTons > 0, usage === "공동주택");
    assert.equal(job.alFrameTons > 0, usage !== "공동주택");
    assert.equal(job.structuralSteelTons, usage === "공동주택" ? undefined : job.t.metal);
    if (job.steelWork) assert.ok(planOptions(job, params, "cost").best.baseline);
  }
});

test("인사이트: 현재 후보에 없는 구조 공법을 가상 나무의 유효한 예측으로 표시하지 않는다", () => {
  const params = paramValues(rates);
  const project = areaJob(rates, { usage: "공동주택", area: 4000, floors: 5, site: "normal", labor: "quantity", blastAllowed: true }, params);
  const plans = planOptions(project, params, "balance");
  assert.ok(!isStructurePredictionEligible("blast", plans));
  assert.ok(!isStructurePredictionEligible("topple", plans));
  assert.ok(isStructurePredictionEligible(mainStructuralMethod(plans.best.plan, plans.activeGroups), plans));
});
