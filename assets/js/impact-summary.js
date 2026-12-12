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
