export const ENVIRONMENTAL_PLAN_DEFAULT_MAX_EXTRA_PCT = 3;
export const ENVIRONMENTAL_PLAN_MIN_CO2 = 0.01;
export const ENVIRONMENTAL_PLAN_RECOVERY_RETENTION = 0.8;

const budgetEpsilon = 0.01;
const measurementEpsilon = 1e-9;

function budgetPct(maxExtraPct) {
  return Number.isFinite(maxExtraPct) ? Math.max(0, maxExtraPct) : ENVIRONMENTAL_PLAN_DEFAULT_MAX_EXTRA_PCT;
}

export function environmentalPlanBudget(reference, maxExtraPct = ENVIRONMENTAL_PLAN_DEFAULT_MAX_EXTRA_PCT) {
  return Math.abs(reference.total) * (budgetPct(maxExtraPct) / 100);
}

function quotesMissing(option) {
  return option.result?.cut?.quoteMissing || option.result?.cut?.daysMissing;
}

function unpricedDisposalScope(option) {
  return JSON.stringify((option.result?.unpricedDisposal ?? []).map(row => {
    const components = (row.components ?? []).map(component => JSON.stringify(component)).sort();
    return JSON.stringify([row.item, row.tons ?? null, components]);
  }).sort());
}

export function environmentalPlanDeltas(reference, option) {
  const baseCost = Math.abs(reference.total);
  const extraWon = option.total - reference.total;
  const extraDays = option.days - reference.days;
  const co2Saved = reference.co2 - option.co2;
  const recoveryGainPp = (option.rate - reference.rate) * 100;
  const abatementCostPerTon = Number.isFinite(extraWon) && reducesCarbon(co2Saved) ? extraWon / co2Saved : null;
  // 같은 항목·양의 미반영 처리비는 공통 범위. 달라지는 비용과 공기가 누락되면 비교에서 뺀다.
  const comparable = [extraWon, extraDays, co2Saved, recoveryGainPp].every(Number.isFinite)
    && !quotesMissing(reference) && !quotesMissing(option) && unpricedDisposalScope(reference) === unpricedDisposalScope(option);
  return { extraWon, extraPct: baseCost > 0 ? extraWon / baseCost * 100 : extraWon === 0 ? 0 : null,
    extraDays, co2Saved, recoveryGainPp, abatementCostPerTon, comparable };
}

function reducesCarbon(co2Saved) {
  return Number.isFinite(co2Saved) && co2Saved + measurementEpsilon >= ENVIRONMENTAL_PLAN_MIN_CO2;
}

function preservesRecovery(deltas, requiredGainPp = 0) {
  return deltas.recoveryGainPp + measurementEpsilon >= requiredGainPp;
}

export function qualifiesEnvironmentalPlan(deltas, maxExtraWon, requiredGainPp = 0) {
  return deltas.comparable && reducesCarbon(deltas.co2Saved) && preservesRecovery(deltas, requiredGainPp)
    && deltas.extraWon <= maxExtraWon + budgetEpsilon;
}

export function environmentalPlan(candidates, maxExtraPct = ENVIRONMENTAL_PLAN_DEFAULT_MAX_EXTRA_PCT) {
  const options = candidates.filter(option => option.recommendable !== false && Number.isFinite(option.total));
  // 순비용 최소 카드와 같은 후보를 사용한다. 같은 비용이면 기존 후보 순서를 따른다.
  const reference = options.reduce((best, option) => !best || option.total < best.total ? option : best, null);
  const allowance = reference ? environmentalPlanBudget(reference, maxExtraPct) : null;
  const result = { reference, option: null, maxExtraPct: budgetPct(maxExtraPct), maxExtraWon: allowance,
    reason: null, affordableCount: 0, eligibleCount: 0, maxRecoveryGainPp: null, requiredRecoveryGainPp: null,
    recoveryRetainedPct: null, deltas: null, ranked: [], nearest: null };
  if (!reference) return { ...result, reason: "no_reference" };
  if (!environmentalPlanDeltas(reference, reference).comparable) return { ...result, reason: "unpriced_reference" };

  const improving = options.filter(option => option !== reference)
    .map(option => ({ option, deltas: environmentalPlanDeltas(reference, option) }))
    .filter(({ deltas }) => reducesCarbon(deltas.co2Saved));
  const comparable = improving.filter(({ deltas }) => deltas.comparable);
  if (!comparable.length) return { ...result, reason: improving.length ? "unpriced_candidates" : "no_carbon_gain" };
  const preserving = comparable.filter(({ deltas }) => preservesRecovery(deltas));
  if (!preserving.length) {
    const unresolved = improving.some(({ deltas }) => !deltas.comparable && preservesRecovery(deltas));
    return { ...result, reason: unresolved ? "unpriced_candidates" : "no_recovery_preserving" };
  }
  const affordable = preserving.filter(({ deltas }) => qualifiesEnvironmentalPlan(deltas, allowance));
  if (!affordable.length) {
    const nearest = preserving.reduce((best, next) => {
      const byCost = next.option.total - best.option.total;
      const byRecovery = best.option.rate - next.option.rate;
      return (byCost || byRecovery) < 0 ? next : best;
    });
    return { ...result, reason: "over_budget", nearest };
  }

  // 기준안 대비 회수율 개선 폭을 사용해야 건물별 기존 회수율의 차이가 순위를 좌우하지 않는다.
  const maxRecoveryGainPp = affordable.reduce((max, { deltas }) => Math.max(max, deltas.recoveryGainPp), 0);
  const requiredRecoveryGainPp = maxRecoveryGainPp * ENVIRONMENTAL_PLAN_RECOVERY_RETENTION;
  const eligible = affordable.filter(({ deltas }) => preservesRecovery(deltas, requiredRecoveryGainPp));
  eligible.sort((a, b) => a.deltas.abatementCostPerTon - b.deltas.abatementCostPerTon
    || b.option.rate - a.option.rate || a.option.total - b.option.total);
  const selected = eligible[0];
  return { ...result, option: selected.option, deltas: selected.deltas, affordableCount: affordable.length,
    eligibleCount: eligible.length, maxRecoveryGainPp, requiredRecoveryGainPp,
    recoveryRetainedPct: maxRecoveryGainPp > measurementEpsilon ? selected.deltas.recoveryGainPp / maxRecoveryGainPp * 100 : null,
    ranked: eligible.map(row => row.option) };
}
