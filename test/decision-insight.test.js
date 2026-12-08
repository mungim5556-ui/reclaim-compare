import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { paramValues, quantitiesFromArea, planOptions, PRESS_FINISH_BASELINE } from "../assets/js/scenario.js?v=blastsite-20261205";
import { variables } from "../assets/js/sensitivity.js?v=insight-20261203";
import { ifcServiceInventory } from "../assets/js/service-salvage.js";
import { abatementOptions, abatementCurve, carbonPriceSweep, decisionRobustness } from "../assets/js/decision-insight.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const p = paramValues(rates);
const q = { ...quantitiesFromArea(2400, "공동주택", rates), added: {}, floors: 5, site: "normal", labor: "quantity",
  finishBaseline: PRESS_FINISH_BASELINE, structure: "rc", windowMode: "both", fixedComparison: true,
  serviceInventory: ifcServiceInventory([]), serviceProfile: "home", concreteCase: "good",
  workSchedule: { crush: {}, selective: {} }, concreteCut: { crush: {}, selective: {} }, overlap: 0, parallelGain: 0,
  pvcFrameTons: 2400 * 0.15 * rates.perArea.window_frame, alFrameTons: 0, windowGlassTons: 2400 * 0.15 * rates.perArea.window_glass };
const plans = planOptions(q, p, "balance");

test("감축 비용 곡선: 1t당 비용 순서, 그룹마다 하나, 누적 감축량", () => {
  const rows = abatementOptions(plans);
  for (const row of rows) {
    if (row.perTon != null) assert.ok(Math.abs(row.perTon * row.abated - row.cost) < 1e-3);
    else assert.ok(row.abated <= 1e-6);
  }
  const curve = abatementCurve(rows);
  assert.equal(new Set(curve.map(row => row.group)).size, curve.length);
  for (let i = 1; i < curve.length; i++) {
    assert.ok(curve[i].perTon >= curve[i - 1].perTon);
    assert.equal(curve[i].from, curve[i - 1].to);
  }
});

test("탄소 가격 전환점: 구간마다 그 가격에서 가장 싼 조합이고, 경계에서 두 조합 비용이 같다", () => {
  const sweep = carbonPriceSweep(plans, 300000, 1000);
  const cost = (o, price) => o.total + price * o.co2;
  for (const segment of sweep) {
    const at = segment.to == null ? segment.from + 500 : (segment.from + segment.to) / 2;
    const min = Math.min(...plans.candidates.map(o => cost(o, at)));
    assert.ok(cost(segment.option, at) - min < 1e-3);
  }
  for (let i = 1; i < sweep.length; i++) {
    const price = sweep[i].from;
    assert.ok(Math.abs(cost(sweep[i - 1].option, price) - cost(sweep[i].option, price)) < 1);
  }
});

test("결정 강건성: 일괄 압쇄는 별도 분별 견적 대신 압쇄 견적을 사용한다", async () => {
  const project = {
    ...q, structureShares: { wall: 0.6, slab: 0.4, frame: 0 },
    workSchedule: { crush: { totalDays: 30, extraWorksCost: 0 }, selective: { totalDays: 90, extraWorksCost: 1e8 } },
  };
  const candidates = planOptions(project, p, "cost");
  assert.equal(candidates.best, candidates.baseline);
  const result = await decisionRobustness(project, p, candidates, [], { draws: 1 });
  assert.equal(result.recommendedShare, 1);
  assert.equal(result.evpi, 0);
  assert.ok(result.groups.every(group => group.key !== "frame"));
});

test("결정 강건성: 비율의 합은 1, 정보 가치는 손해 순서", async () => {
  const vars = variables(rates);
  const result = await decisionRobustness(q, p, plans, vars, { draws: 20 });
  for (const g of result.groups) assert.ok(Math.abs(g.shares.reduce((s, x) => s + x.share, 0) - 1) < 1e-9);
  assert.equal(result.information.length, vars.length);
  for (let i = 1; i < result.information.length; i++) assert.ok(result.information[i].regret <= result.information[i - 1].regret);
  assert.ok(result.evpi >= 0 && result.recommendedShare >= 0 && result.recommendedShare <= 1);
  // 비용에 들어가지 않는 탄소 계수는 결정을 바꾸지 않는다
  for (const v of result.information.filter(v => v.key.startsWith("co2_"))) assert.equal(v.flips, 0);
});
