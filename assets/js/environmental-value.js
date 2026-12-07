function difference(a, b) {
  return Number.isFinite(a) && Number.isFinite(b) ? a - b : null;
}

export function environmentalValue(environmental, carbonPrice) {
  const { reference, option, nearest, reason } = environmental;
  const selected = option ? { option, deltas: environmental.deltas } : nearest;
  if (!selected) {
    return { reference, option: null, kind: "none", reason, deltas: null,
      carbonValueWon: null, adjustedExtraWon: null, breakEvenPrice: null, recoveryTons: null, mixedAvoidedTons: null };
  }

  const price = Number.isFinite(carbonPrice) ? Math.max(0, carbonPrice) : 0;
  const { option: alternative, deltas } = selected;
  // Net project cost already reflects the sale of recovered resources.
  const carbonValueWon = deltas.co2Saved * price;
  return { reference, option: alternative, kind: option ? "environmental" : "over_budget", reason, deltas, carbonValueWon,
    adjustedExtraWon: deltas.extraWon - carbonValueWon, breakEvenPrice: deltas.extraWon / deltas.co2Saved,
    recoveryTons: difference(alternative.result?.recovery?.tons, reference.result?.recovery?.tons),
    mixedAvoidedTons: difference(reference.result?.mixed?.tons, alternative.result?.mixed?.tons) };
}
