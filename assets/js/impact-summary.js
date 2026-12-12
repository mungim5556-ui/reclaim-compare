// 환경 효과 탭 요약: 조합마다 혼합폐기물·고품질 회수율·탄소를 일괄 압쇄 대비로 정리하고,
// 탄소 결과를 가장 크게 바꾸는 선택 하나를 찾는다. 화면 문구와 계산을 분리해 테스트한다.
import { PLAN_GROUPS } from "./scenario.js?v=haul-c2-20261209";

const EPS = 0.005;

// 일괄 압쇄 대비 세 지표. carbon.change는 순배출 변화(음수 = 감축).
export function impactMetrics(crush, result) {
  const cc = crush.carbon, rc = result.carbon;
  const residueFrom = cc.residueTons ?? 0, residueTo = rc.residueTons ?? 0;
  const change = rc.net - cc.net;
  return {
    residue: { from: residueFrom, to: residueTo, diff: residueTo - residueFrom,
      share: residueFrom > 0 ? (residueTo - residueFrom) / residueFrom : 0 },
    recovery: { from: crush.recovery.rate, to: result.recovery.rate, diffPp: (result.recovery.rate - crush.recovery.rate) * 100,
      concrete: (result.recovery.concrete ?? 0) - (crush.recovery.concrete ?? 0),
      metal: (result.recovery.metal ?? 0) - (crush.recovery.metal ?? 0),
      separated: (result.recovery.separated ?? 0) - (crush.recovery.separated ?? 0) },
    carbon: {
      change,
      method: (rc.method ?? 0) - (cc.method ?? 0),
      residue: (rc.residue ?? 0) - (cc.residue ?? 0),
      credit: (rc.creditTotal ?? 0) - (cc.creditTotal ?? 0),
      emitted: rc.emitted - cc.emitted,
      baseEmitted: cc.emitted,
      shareOfBase: cc.emitted > 0 ? change / cc.emitted : null,
    },
    cost: result.total - crush.total,
  };
}

// 탄소 변화를 한 문장으로: 무엇이 늘리고 무엇이 줄였는지.
export function carbonCause(m) {
  const { change, method, credit, residue } = m.carbon;
  if (Math.abs(change) < EPS) return { kind: "none", method: 0, others: 0 };
  const others = change - method; // 구조체 공법을 뺀 나머지 항목의 합 (음수 = 감축)
  if (method >= EPS && others <= -EPS) return { kind: "tradeoff", method, others };
  if (method >= EPS) return { kind: "method", method, others };
  // 구조체 공법 차이가 없으면 재활용 이득(D)과 혼합잔재 처리 감소 중 큰 쪽
  const residueCut = -residue;
  return credit >= residueCut ? { kind: "credit", value: credit, others } : { kind: "residue", value: residueCut, others };
}

const flagsOf = plan => Object.fromEntries(PLAN_GROUPS.map(({ key }) => [key, Boolean(plan?.[key])]));
const sameFlags = (a, b) => PLAN_GROUPS.every(({ key }) => Boolean(a?.[key]) === Boolean(b?.[key]));
const allCrush = plan => Object.values(plan?.structure ?? {}).every(m => m === "crush");
export const usesStructureMethod = (plan, result) =>
  !allCrush(plan) || Boolean(plan?.structureBySegment || plan?.structureByElement) && Math.abs((result?.carbon?.method ?? 0)) >= EPS;

// 탄소 결과를 바꾸는 선택: ① 구조체 공법을 쓰면 '구조체는 압쇄'로 둔 같은 분리 조합,
// ② 구조체가 압쇄이고 내장 마감재를 분리하지 않았으면 '내장 마감재까지 분리'한 조합.
// options는 planOptions().all (각 항목 { plan, result }).
export function impactLever(plan, result, options) {
  if (!plan || !options?.length) return null;
  if (usesStructureMethod(plan, result)) {
    const alt = options.find(o => sameFlags(o.plan, plan) && allCrush(o.plan) && !o.plan.structureBySegment);
    return alt ? { kind: "structure", option: alt } : null;
  }
  if (!plan.finish) {
    const want = { ...flagsOf(plan), finish: true };
    const alt = options.find(o => sameFlags(o.plan, want) && allCrush(o.plan) && !o.plan.structureBySegment);
    return alt ? { kind: "finish", option: alt } : null;
  }
  return null;
}

// 건물 전체에서 분리해체로 바꿀 수 있는 범위: 혼합폐기물 최대 감소, 회수율 최대 증가, 탄소 변화 범위.
export function impactHeadline(crush, options) {
  const rows = options.filter(o => o?.result).map(o => impactMetrics(crush, o.result));
  if (!rows.length) return null;
  const bestResidue = rows.reduce((a, b) => b.residue.diff < a.residue.diff ? b : a);
  const bestRecovery = rows.reduce((a, b) => b.recovery.diffPp > a.recovery.diffPp ? b : a);
  const changes = rows.map(r => r.carbon.change);
  return {
    residue: bestResidue.residue,
    recovery: bestRecovery.recovery,
    carbon: { min: Math.min(0, ...changes), max: Math.max(0, ...changes) },
  };
}

// 탄소 변화를 여러 단위로: 압쇄 대비 %, 톤, 연면적 1㎡당, 소나무 1년 흡수량, 승용차 1년 배출량.
export const CARBON_FRAMES = { pct: "압쇄 대비 %", t: "톤 (tCO₂)", m2: "1㎡당", tree: "소나무", car: "승용차" };
export function carbonFrame(m, frame, { area = 0, treePerYear = 0, carPerYear = 0, fmt = (v, d) => v.toFixed(d) } = {}) {
  const change = m.carbon.change, size = Math.abs(change);
  if (size < EPS) return { value: "변화 거의 없음", sub: "일괄 압쇄와 0.01 tCO₂ 미만 차이", direction: 0 };
  const down = change < 0, sign = down ? "−" : "+", word = down ? "감축" : "증가";
  const base = m.carbon.baseEmitted;
  if (frame === "pct" && base > 0) return { value: `${sign}${fmt(size / base * 100, 0)}% ${word}`, sub: `일괄 압쇄 해체·처리 배출 ${fmt(base, 1)} t 대비`, direction: down ? -1 : 1 };
  if (frame === "m2" && area > 0) return { value: `${sign}${fmt(size * 1000 / area, 1)} kg/㎡`, sub: `연면적 1㎡당 ${word}량`, direction: down ? -1 : 1 };
  if (frame === "tree" && treePerYear > 0) return { value: `소나무 ${fmt(size / treePerYear, 0)}그루`, sub: `1년 흡수량만큼 ${down ? "감축" : "더 배출"}`, phrase: `소나무 ${fmt(size / treePerYear, 0)}그루의 1년 흡수량만큼 ${word}`, direction: down ? -1 : 1 };
  if (frame === "car" && carPerYear > 0) return { value: `승용차 ${fmt(size / carPerYear, 1)}대`, sub: `1년 배출량만큼 ${down ? "감축" : "더 배출"}`, phrase: `승용차 ${fmt(size / carPerYear, 1)}대의 1년 배출량만큼 ${word}`, direction: down ? -1 : 1 };
  return { value: `${sign}${fmt(size, 1)} t ${word}`, sub: `일괄 압쇄보다 ${fmt(size, 1)} tCO₂ ${down ? "적게" : "더"} 배출`, direction: down ? -1 : 1 };
}

// 카드 한 줄 결론. costShare는 일괄 압쇄 순비용 대비 비율, best는 같은 화면에서 회수율이 가장 높은 카드인지.
export function verdictLine(m, { costShare = 0, bestRecovery = false } = {}) {
  const waste = m.residue.share, rec = m.recovery.diffPp;
  const carbon = m.carbon.shareOfBase ?? 0, carbonT = m.carbon.change;
  const wasteDown = waste <= -0.05, recUp = rec >= 2;
  const carbonDown = carbonT <= -EPS && carbon <= -0.05, carbonUp = carbonT >= EPS && carbon >= 0.05;
  const costFlat = Math.abs(costShare) < 0.03, costUp = costShare >= 0.1;
  const scale = carbon >= 0.15 ? "크게" : "소폭";
  if (Math.abs(waste) < 0.005 && Math.abs(rec) < 0.05 && Math.abs(carbonT) < EPS && costFlat) return "일괄 압쇄와 거의 같아요";
  if (bestRecovery && recUp && (carbonUp || costUp)) return `회수율은 최고, 대신 ${carbonUp && costUp ? "탄소와 비용이" : carbonUp ? "탄소가" : "비용이"} 커요`;
  if (wasteDown && carbonDown) return costUp ? "폐기물도 탄소도 줄지만 비용이 늘어요" : "폐기물도 탄소도 줄어요";
  if (wasteDown && carbonUp) return `폐기물은 크게 줄고, 탄소는 ${scale} 늘어요`;
  if (wasteDown) return costUp ? "폐기물은 줄지만 비용이 늘어요" : "폐기물이 줄고 탄소는 비슷해요";
  if (carbonDown && costFlat) return "비용은 그대로, 탄소는 줄어요";
  if (carbonDown) return costUp ? "탄소는 줄지만 비용이 늘어요" : "탄소가 줄어요";
  if (recUp && carbonUp) return `회수율은 오르고, 탄소는 ${scale} 늘어요`;
  if (carbonUp) return `탄소가 ${scale} 늘어요`;
  return recUp ? "회수율이 올라요" : "일괄 압쇄와 비슷해요";
}
