// 혼합잔재 처리 계수(co2_mixed_residue)의 불확실성을 감축량 범위로 보여준다.
// 잔재 처리 배출 = 혼합잔재 톤수 × 계수로 선형이므로 조합을 다시 계산하지 않고 톤수 차이만으로 범위를 구한다.

// 계수를 factor로 바꿨을 때 일괄 압쇄 대비 감축량 (tCO2, 양수 = 감축)
export function savedAtResidueFactor(crush, result, factor, current) {
  const saved = crush.carbon.net - result.carbon.net;
  const avoidedTons = crush.carbon.residueTons - result.carbon.residueTons;
  return saved + avoidedTons * (factor - current);
}

// 단가 표의 최소·최대 계수를 적용한 감축량 범위. 범위가 없으면 null
export function residueSavedRange(crush, result, p, meta) {
  if (!meta || !Number.isFinite(meta.min) || !Number.isFinite(meta.max) || meta.max <= meta.min) return null;
  const current = p.co2_mixed_residue ?? meta.value;
  const a = savedAtResidueFactor(crush, result, meta.min, current);
  const b = savedAtResidueFactor(crush, result, meta.max, current);
  return { lo: Math.min(a, b), hi: Math.max(a, b), min: meta.min, max: meta.max };
}
