import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkEnvironmentalPlan } from "../assets/js/environmental-check.js";
import { areaJob } from "../assets/js/insight-data.js";
import { paramValues, planOptions } from "../assets/js/scenario.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const params = { ...paramValues(rates), sel_metal_pd_per_t: 0.1 };
const project = areaJob(rates, { usage: "공동주택", area: 2400, floors: 5, site: "normal", labor: "quantity" }, params);
const plans = planOptions(project, params, "cost");
const reference = plans.best;
const alternative = plans.single.metal;

test("같은 단가 표본에서 비용과 작업일 차이, 탄소 감축과 회수율 증가를 검증한다", () => {
  assert.equal(reference, plans.baseline);
  const run = checkEnvironmentalPlan(project, params, [], reference, alternative, 3, { n: 8 });
  assert.equal(run.satisfiedCount, 8);
  assert.equal(run.comparableCount, 8);
  assert.equal(run.variedRateCount, 0);
  assert.equal(run.share, 1);
  assert.equal(run.additionalCost.p50, alternative.total - reference.total);
  assert.equal(run.additionalDays.p50, alternative.days - reference.days);
  assert.equal(run.carbonReduction.p50, reference.co2 - alternative.co2);
  assert.equal(run.recoveryGainPp.p50, 100 * (alternative.rate - reference.rate));
  assert.equal(checkEnvironmentalPlan(project, params, [], reference, alternative, 0, { n: 8 }).share, 0);
});

test("같은 시드는 재현되며, 기준안을 두 번 평가하면 표본마다 차이가 0이다", () => {
  const vars = [{ key: "sel_metal_pd_per_t", min: 0.05, max: 0.8 }, { key: "wage_laborer", min: 130000, max: 210000 }];
  const sampled = () => checkEnvironmentalPlan(project, params, vars, reference, alternative, 1, { n: 48, seed: 8 });
  const run = sampled();
  assert.deepEqual(run, sampled());
  assert.ok(run.share > 0 && run.share < 1);
  assert.ok(run.additionalCost.p10 < run.additionalCost.p90);
  const self = checkEnvironmentalPlan(project, params, vars, reference, reference, 3, { n: 12 });
  assert.equal(self.share, 0);
  assert.deepEqual(self.additionalCost, { p10: 0, p50: 0, p90: 0 });
  assert.deepEqual(self.carbonReduction, { p10: 0, p50: 0, p90: 0 });
  assert.deepEqual(self.recoveryGainPp, { p10: 0, p50: 0, p90: 0 });
});
