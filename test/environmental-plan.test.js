import test from "node:test";
import assert from "node:assert/strict";
import { environmentalPlan, environmentalPlanBudget, environmentalPlanDeltas, qualifiesEnvironmentalPlan } from "../assets/js/environmental-plan.js";

const plan = (total, co2, rate, extra = {}) => ({ total, co2, rate, days: 100, ...extra });

test("예산 내 최대 회수 개선 폭의 80%를 유지하는 안 중 감축 1t당 비용이 가장 낮은 안을 고른다", () => {
  const baseline = plan(100_000_000, -100, 0.7);
  const co2Extreme = plan(102_800_000, -160, 0.79);
  const recoveryExtreme = plan(102_900_000, -155, 0.82);
  const efficient = plan(101_000_000, -151, 0.796);
  const negligibleRecovery = plan(100_300_000, -160, 0.701);
  const recoveryAboveBudget = plan(103_500_000, -150, 0.88);
  const recoveryWithMoreCarbon = plan(101_500_000, -98, 0.9);
  const referenceOnly = plan(50_000_000, -200, 0.9, { recommendable: false });
  const r = environmentalPlan([baseline, co2Extreme, recoveryExtreme, efficient, negligibleRecovery,
    recoveryAboveBudget, recoveryWithMoreCarbon, referenceOnly]);
  assert.equal(r.reference, baseline);
  assert.equal(r.maxExtraWon, 3_000_000);
  assert.equal(r.option, efficient);
  assert.deepEqual(r.ranked, [efficient, recoveryExtreme]);
  assert.equal(r.affordableCount, 4);
  assert.equal(r.eligibleCount, 2);
  assert.equal(r.deltas.extraWon, 1_000_000);
  assert.equal(r.deltas.co2Saved, 51);
  assert.equal(r.deltas.abatementCostPerTon, 1_000_000 / 51);
  assert.ok(Math.abs(r.maxRecoveryGainPp - 12) < 1e-9);
  assert.ok(Math.abs(r.requiredRecoveryGainPp - 9.6) < 1e-9);
  assert.ok(Math.abs(r.recoveryRetainedPct - 80) < 1e-9);
});

test("비용 최저안 기준, 허용 비용 경계, 감축 없는 조합과 예산 부족을 구분한다", () => {
  const blanket = plan(101_000_000, -110, 0.7, { baseline: true });
  const costMinimum = plan(100_000_000, -100, 0.71);
  const noRecovery = plan(102_000_000, -115, 0.71);
  const noCarbon = plan(102_000_000, -100.004, 0.75);
  const cap = plan(103_000_000, -110, 0.75, { days: 102 });
  const candidates = [blanket, costMinimum, noRecovery, noCarbon, cap];
  assert.equal(environmentalPlan(candidates).reference, costMinimum);
  assert.equal(environmentalPlan(candidates).option, cap);
  assert.equal(environmentalPlan(candidates, 2).option, noRecovery);
  assert.equal(environmentalPlan(candidates, 2).recoveryRetainedPct, null);
  const missingBudget = environmentalPlan(candidates, 0.5);
  assert.equal(missingBudget.option, null);
  assert.equal(missingBudget.reason, "over_budget");
  assert.equal(missingBudget.nearest.option, noRecovery);
  assert.equal(missingBudget.nearest.deltas.extraPct, 2);
  assert.equal(environmentalPlan([costMinimum, noCarbon]).reason, "no_carbon_gain");
  assert.equal(environmentalPlanDeltas(costMinimum, noCarbon).abatementCostPerTon, null);
});

test("감축 1t당 비용 동률에서는 회수율과 순비용을 비교하고 원래 후보 순서를 유지한다", () => {
  const baseline = plan(100_000_000, -100, 0.75);
  const lowerRecovery = plan(100_600_000, -120, 0.79);
  const moreCarbonSavings = plan(101_500_000, -150, 0.8);
  const lowerCost = plan(100_900_000, -130, 0.8);
  const sameCostAndRate = plan(100_900_000, -130, 0.8);
  const recoveryLoss = plan(100_020_000, -150, 0.74);
  const candidates = [baseline, lowerRecovery, moreCarbonSavings, lowerCost, sameCostAndRate, recoveryLoss];
  const r = environmentalPlan(candidates);
  assert.equal(r.option, lowerCost);
  assert.deepEqual(r.ranked, [lowerCost, sameCostAndRate, moreCarbonSavings, lowerRecovery]);
  assert.equal(r.affordableCount, 4);
  assert.equal(environmentalPlan([baseline, recoveryLoss]).reason, "no_recovery_preserving");
  assert.equal(qualifiesEnvironmentalPlan(environmentalPlanDeltas(baseline, recoveryLoss), 3_000_000), false);
});

test("기준 비용이 순수익일 때는 절댓값을 쓰고, 기준이 0원일 때는 추가 비용을 허용하지 않는다", () => {
  const credit = plan(-100_000, -4, 0.5);
  const lowerCredit = plan(-98_000, -5, 0.52);
  assert.equal(environmentalPlanBudget(credit), 3_000);
  assert.equal(environmentalPlan([credit, lowerCredit]).deltas.extraPct, 2);
  const zero = plan(0, -4, 0.5);
  assert.equal(environmentalPlan([zero, plan(100, -5, 0.52)]).reason, "over_budget");
  assert.equal(environmentalPlan([zero, plan(0, -5, 0.52)]).deltas.extraPct, 0);
});

test("비용 또는 공기 미확인과 처리비 누락 범위가 다른 대안은 절충안에서 뺀다", () => {
  const common = [{ item: "샌드위치패널", tons: 2 }];
  const baseline = plan(100_000_000, -100, 0.7, { result: { unpricedDisposal: common } });
  const option = plan(101_000_000, -105, 0.71, { result: { unpricedDisposal: common } });
  const cut = plan(100_100_000, -110, 0.73, { result: { cut: { daysMissing: true } } });
  const extraDisposal = plan(100_200_000, -110, 0.73, { result: { unpricedDisposal: [{ item: "샌드위치패널", tons: 3 }] } });
  const refMissing = plan(99_000_000, -100, 0.7, { result: { cut: { quoteMissing: true } } });
  assert.equal(environmentalPlan([baseline, option, cut, extraDisposal]).option, option);
  assert.equal(environmentalPlan([baseline, cut, extraDisposal]).reason, "unpriced_candidates");
  assert.equal(environmentalPlan([baseline, refMissing, option]).reason, "unpriced_reference");
  assert.equal(qualifiesEnvironmentalPlan(environmentalPlanDeltas(baseline, cut), 3_000_000), false);
  assert.equal(qualifiesEnvironmentalPlan(environmentalPlanDeltas(baseline, option), 3_000_000), true);

  const copper = plan(100_000_000, -100, 0.7, { result: { unpricedDisposal: [{ item: "미매각 금속", tons: 1, components: [["구리", 1]] }] } });
  const steel = plan(100_500_000, -105, 0.71, { result: { unpricedDisposal: [{ item: "미매각 금속", tons: 1, components: [["철강", 1]] }] } });
  assert.equal(environmentalPlanDeltas(copper, steel).comparable, false);
});
