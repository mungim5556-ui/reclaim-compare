// 데이터 인사이트: "이 건물의 정답 하나" 대신, 조합 전체와 단가 불확실성을 돌려봐야 보이는 결론.
//  A. 해체 탄소 감축 비용 곡선 — 공법 선택지마다 탄소 1t을 줄이는 비용, 탄소 가격에 따른 최적 조합의 전환점
//  B. 결정 강건성과 정보 가치 — 단가가 흔들려도 같은 결정과 뒤집히는 결정, 결론을 가장 많이 바꾸는 데이터
import { STRUCT_GROUPS, PLAN_GROUPS, evaluatePlanOption, planScore, compareScoredPlans, structMethodLabel } from "./scenario.js?v=ifc-assigned-input-20261207";
import { mulberry32, triangular } from "./sensitivity.js?v=ifc-assigned-input-20261207";

// 통일된 시점의 참고 탄소 가격 (원/tCO₂). KAU25 월평균은 국회예산정책처 자료.
export const CARBON_REFS = [
  { key: "kets", label: "K-ETS 배출권", value: 16632, note: "KAU25 2026년 4월 평균 16,632원/t" },
  { key: "euets", label: "EU ETS 배출권", value: 120000, note: "2026년 4월 약 75유로/t ≈ 12만 원/t" },
];

const optionLabel = (group, method) => {
  const structure = STRUCT_GROUPS.find(g => g.key === group);
  if (structure) return `${structure.label} · ${structMethodLabel(method)}`;
  const plan = PLAN_GROUPS.find(g => g.key === group);
  return `${plan.label} · 분리`;
};

// A-1. 일괄 압쇄에서 한 가지만 바꾸는 선택지마다: 추가 비용, 탄소 감축량, 감축 1t당 비용
export function abatementOptions(plans) {
  const { crush } = plans;
  const rows = [];
  const add = (group, method, option) => {
    if (!option) return;
    const cost = option.total - crush.total;
    const abated = crush.carbon.net - option.co2;
    const referenceOnly = option.recommendable === false;
    rows.push({ group, method, label: optionLabel(group, method) + (referenceOnly ? " · 참고" : ""), cost, abated, referenceOnly,
      perTon: abated > 1e-6 ? cost / abated : null, rate: option.rate - crush.recovery.rate });
  };
  for (const g of STRUCT_GROUPS) {
    for (const [method, option] of Object.entries(plans.structSingle?.[g.key] ?? {})) add(g.key, method, option);
  }
  for (const key of plans.keys ?? []) add(key, "on", plans.single?.[key]);
  const order = row => row.perTon ?? Infinity;
  return rows.sort((a, b) => order(a) - order(b) || b.abated - a.abated);
}

// A-2. 곡선에는 그룹마다 1t당 비용이 가장 낮은 선택지 하나만 쌓는다 (같은 그룹의 공법은 서로 대안이다).
export function abatementCurve(rows) {
  const best = new Map();
  for (const row of rows) {
    if (row.perTon == null || row.referenceOnly) continue;
    const current = best.get(row.group);
    if (!current || row.perTon < current.perTon) best.set(row.group, row);
  }
  let start = 0;
  return [...best.values()].sort((a, b) => a.perTon - b.perTon).map(row => {
    const step = { ...row, from: start, to: start + row.abated };
    start = step.to;
    return step;
  });
}

// A-3. 탄소 가격 λ(원/t)를 비용에 더했을 때 모든 조합 가운데 최적 조합이 바뀌는 지점.
export function carbonPriceSweep(plans, maxPrice = 300000, step = 1000) {
  const candidates = plans.candidates;
  const cost = (option, price) => option.total + price * option.co2;
  const bestAt = price => candidates.reduce((a, b) => (cost(b, price) < cost(a, price) - 1e-6 ? b : a));
  const segments = [];
  let current = bestAt(0), from = 0;
  for (let price = step; price <= maxPrice; price += step) {
    const next = bestAt(price);
    if (next === current) continue;
    // 두 조합의 비용이 같아지는 정확한 가격
    const exact = current.co2 !== next.co2 ? (next.total - current.total) / (current.co2 - next.co2) : price;
    const at = Math.min(price, Math.max(price - step, exact));
    segments.push({ from, to: at, option: current });
    current = next;
    from = at;
  }
  segments.push({ from, to: null, option: current });
  return segments.map(segment => ({ ...segment,
    cost: segment.option.total - plans.crush.total, abated: plans.crush.carbon.net - segment.option.co2 }));
}

// B. 조합의 '결정'을 그룹별로 본다: 구조 그룹은 공법, 비구조 그룹은 분리 여부
export const DECISION_GROUPS = [
  ...STRUCT_GROUPS.map(g => ({ key: g.key, label: g.label, structure: true })),
  ...PLAN_GROUPS.map(g => ({ key: g.key, label: g.label, structure: false })),
];
export const decisionOf = (plan, key) => STRUCT_GROUPS.some(g => g.key === key)
  ? plan.structure?.[key] ?? "crush" : plan[key] ? "on" : "off";

const yieldToBrowser = () => new Promise(resolve => setTimeout(resolve, 0));

function evaluateAll(q, s, candidates, objective) {
  let best = null, bestScore = null;
  const scores = new Float64Array(candidates.length);
  for (let i = 0; i < candidates.length; i++) {
    const result = evaluatePlanOption(q, s, candidates[i]);
    const score = planScore({ total: result.total, rate: result.recovery.rate, tons: result.recovery.tons }, objective, s);
    scores[i] = score;
    const scored = { score, total: result.total };
    if (!bestScore || compareScoredPlans(scored, bestScore, objective) < 0) {
      bestScore = scored;
      best = i;
    }
  }
  return { best, scores };
}

// 단가를 삼각분포로 흔들어 매번 모든 조합을 다시 최적화하고, 변수를 하나씩 범위 끝으로 옮겨 추천이 얼마나 손해를 보는지 잰다.
export async function decisionRobustness(q, p, plans, vars, { draws = 120, seed = 7, onProgress, isCancelled } = {}) {
  const candidates = plans.candidates;
  const recommended = candidates.indexOf(plans.best);
  const objective = plans.objective;
  const groupsInScope = DECISION_GROUPS.filter(g => g.structure ? plans.activeGroups.includes(g.key) : plans.keys.includes(g.key));
  const regretOf = ({ best, scores }) => objective === "recovery" ? null : Math.max(0, scores[recommended] - scores[best]);
  const total = draws + vars.length * 2;
  let done = 0;
  const tick = async () => {
    done++;
    onProgress?.(done / total);
    if (done % 2 === 0) await yieldToBrowser();
    if (isCancelled?.()) throw new Error("cancelled");
  };

  const rnd = mulberry32(seed);
  const counts = Object.fromEntries(groupsInScope.map(g => [g.key, new Map()]));
  const planWins = new Map();
  let recommendedWins = 0, regretSum = 0;
  for (let i = 0; i < draws; i++) {
    const s = { ...p };
    for (const v of vars) s[v.key] = triangular(rnd(), v.min, Math.min(v.max, Math.max(v.min, p[v.key])), v.max);
    const run = evaluateAll(q, s, candidates, objective);
    const plan = candidates[run.best].plan;
    for (const g of groupsInScope) {
      const value = decisionOf(plan, g.key);
      counts[g.key].set(value, (counts[g.key].get(value) ?? 0) + 1);
    }
    planWins.set(run.best, (planWins.get(run.best) ?? 0) + 1);
    if (run.best === recommended) recommendedWins++;
    regretSum += regretOf(run) ?? 0;
    await tick();
  }

  const groups = groupsInScope.map(g => {
    const base = decisionOf(plans.best.plan, g.key);
    const shares = [...counts[g.key].entries()].map(([value, count]) => ({ value, share: count / draws }))
      .sort((a, b) => b.share - a.share);
    const agree = (counts[g.key].get(base) ?? 0) / draws;
    return { ...g, base, shares, agree, verdict: agree >= 0.9 ? "robust" : agree >= 0.6 ? "mostly" : "sensitive" };
  });
  const topPlans = [...planWins.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([index, count]) => ({ option: candidates[index], share: count / draws, recommended: index === recommended }));

  // 정보 가치: 변수 하나만 최소·최대로 옮겼을 때
  const information = [];
  for (const v of vars) {
    const ends = [];
    for (const value of [v.min, v.max]) {
      const run = evaluateAll(q, { ...p, [v.key]: value }, candidates, objective);
      const plan = candidates[run.best].plan;
      ends.push({ value, regret: regretOf(run), flipped: groupsInScope.filter(g => decisionOf(plan, g.key) !== decisionOf(plans.best.plan, g.key)).map(g => g.key), plan });
      await tick();
    }
    const regret = Math.max(...ends.map(end => end.regret ?? 0));
    information.push({ ...v, ends, regret, flips: new Set(ends.flatMap(end => end.flipped)).size });
  }
  information.sort((a, b) => b.regret - a.regret || b.flips - a.flips);

  return { draws, groups, recommendedShare: recommendedWins / draws, evpi: objective === "recovery" ? null : regretSum / draws,
    topPlans, information, objective };
}
