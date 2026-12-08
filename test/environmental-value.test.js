import test from "node:test";
import assert from "node:assert/strict";
import { environmentalPlan } from "../assets/js/environmental-plan.js";
import { environmentalValue } from "../assets/js/environmental-value.js";

function option(total, co2, rate, extra = {}) {
  return { total, co2, rate, days: 20, ...extra };
}

test("환경·회수 절충안의 순비용 차이에서 탄소 편익만 차감한다", () => {
  const cheapest = option(100_000_000, -100, 0.7, {
    result: { revenue: 10_000_000, recovery: { tons: 700 }, mixed: { tons: 64 } },
  });
  const joint = option(101_000_000, -120, 0.75, {
    days: 22, result: { revenue: 11_000_000, recovery: { tons: 750 }, mixed: { tons: 48 } },
  });
  const strongestCarbon = option(104_000_000, -220, 0.7);
  const candidates = [strongestCarbon, cheapest, joint];
  const environmental = environmentalPlan(candidates);
  const result = environmentalValue(environmental, 60_000);

  assert.equal(result.kind, "environmental");
  assert.equal(result.reference, cheapest);
  assert.equal(result.option, joint);
  assert.equal(result.deltas.extraWon, 1_000_000);
  assert.equal(result.deltas.extraDays, 2);
  assert.equal(result.deltas.co2Saved, 20);
  assert.equal(result.carbonValueWon, 1_200_000);
  assert.equal(result.adjustedExtraWon, -200_000);
  assert.equal(result.breakEvenPrice, 50_000);
  assert.equal(result.recoveryTons, 50);
  assert.equal(result.mixedAvoidedTons, 16);
  assert.equal(environmentalValue(environmental, result.breakEvenPrice).adjustedExtraWon, 0);
});

test("예산을 넘는 절충 대안을 유지하고 예산 범위 내 추천과 구분한다", () => {
  const baseline = option(100_000_000, 10, 0.7);
  const joint = option(105_000_000, -10, 0.75);
  const carbonOnly = option(104_000_000, -20, 0.7);
  const candidates = [baseline, joint, carbonOnly];
  const result = environmentalValue(environmentalPlan(candidates), 20_000);

  assert.equal(result.kind, "over_budget");
  assert.equal(result.option, carbonOnly);
  assert.equal(result.adjustedExtraWon, 3_400_000);
  assert.equal(result.recoveryTons, null);
  assert.equal(result.mixedAvoidedTons, null);
});

test("탄소 가격을 바꾸면 동일한 추천 조합의 평가 비용이 달라진다", () => {
  const cheapest = option(100_000_000, 40, 0.7);
  const lowerCost = option(100_100_000, 30, 0.7);
  const lowerCarbon = option(100_200_000, 20, 0.7);
  const noEstimate = option(100_300_000, -100, 0.7, { result: { cut: { quoteMissing: true } } });
  const referenceOnly = option(80_000_000, 0, 0.8, { recommendable: false });
  const candidates = [cheapest, lowerCost, lowerCarbon, noEstimate, referenceOnly];
  const environmental = environmentalPlan(candidates);

  assert.equal(environmentalValue(environmental, 9_999).adjustedExtraWon, 10);
  const tied = environmentalValue(environmental, 10_000);
  assert.equal(tied.kind, "environmental");
  assert.equal(tied.option, lowerCost);
  assert.equal(tied.adjustedExtraWon, 0);
  assert.equal(environmentalValue(environmental, 60_000).option, lowerCost);
});

test("감축 폭이 기준보다 작거나 최소 비용안이 미산정이면 0t를 대안으로 만들지 않는다", () => {
  const cheapest = option(100_000_000, 20, 0.7);
  const candidates = [cheapest, option(100_001_000, 19.999, 0.75)];
  const absent = environmentalValue(environmentalPlan(candidates), 60_000);
  assert.equal(absent.kind, "none");
  assert.equal(absent.option, null);
  assert.equal(absent.carbonValueWon, null);
  assert.equal(absent.breakEvenPrice, null);

  const missing = option(90_000_000, 20, 0.7, { result: { cut: { daysMissing: true } } });
  const noReferenceComparison = environmentalValue(environmentalPlan([missing, ...candidates]), 60_000);
  assert.equal(noReferenceComparison.reference, missing);
  assert.equal(noReferenceComparison.kind, "none");
  assert.equal(noReferenceComparison.reason, "unpriced_reference");
});
