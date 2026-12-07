import { evaluatePlanOption } from "./scenario.js?v=ifc-assigned-input-20261207";
import { mulberry32, triangular } from "./sensitivity.js?v=ifc-assigned-input-20261207";
import { environmentalPlanBudget, environmentalPlanDeltas, qualifiesEnvironmentalPlan } from "./environmental-plan.js?v=abatement-efficiency-20261207";

function sampledOption(q, p, option) {
  const result = evaluatePlanOption(q, p, option);
  return { result, total: result.total, days: result.days, co2: result.carbon.net, rate: result.recovery.rate };
}

function quantiles(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const at = fraction => sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))];
  return { p10: at(0.1), p50: at(0.5), p90: at(0.9) };
}

// 두 조합을 고정하고 같은 단가 표본에서 탄소·비용 조건과 기준안 대비 회수율 유지를 확인한다.
export function checkEnvironmentalPlan(q, p, vars, reference, option, maxExtraPct, { n = 120, seed = 7 } = {}) {
  if (!reference || !option || !Number.isInteger(n) || n < 1) return null;
  const random = mulberry32(seed);
  const variedRates = vars.filter(({ key, min, max }) => Number.isFinite(p[key]) && Number.isFinite(min) && Number.isFinite(max) && max > min);
  const trials = [];
  let satisfiedCount = 0;
  for (let i = 0; i < n; i++) {
    const sampled = { ...p };
    for (const { key, min, max } of variedRates) {
      const mode = Math.max(min, Math.min(max, sampled[key]));
      sampled[key] = triangular(random(), min, mode, max);
    }
    const costPlan = sampledOption(q, sampled, reference);
    const environmental = sampledOption(q, sampled, option);
    const changes = environmentalPlanDeltas(costPlan, environmental);
    if (changes.comparable) trials.push(changes);
    if (qualifiesEnvironmentalPlan(changes, environmentalPlanBudget(costPlan, maxExtraPct))) satisfiedCount++;
  }
  return {
    n, seed, satisfiedCount, share: satisfiedCount / n,
    variedRateCount: variedRates.length, comparableCount: trials.length,
    additionalCost: quantiles(trials.map(trial => trial.extraWon)),
    additionalDays: quantiles(trials.map(trial => trial.extraDays)),
    carbonReduction: quantiles(trials.map(trial => trial.co2Saved)),
    recoveryGainPp: quantiles(trials.map(trial => trial.recoveryGainPp)),
  };
}
