import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compare, compareCarbonPlans, compareScoredPlans, evaluatePlanOption, planOptions, planScore, paramValues, STRUCT_GROUPS } from "../assets/js/scenario.js";
import { areaJob } from "../assets/js/insight-data.js";
import { groupShares } from "../assets/js/structure-levels.js";
import { costVerdict } from "../assets/js/sensitivity.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const p = paramValues(rates);
const job = (extra = {}) => ({ ...areaJob(rates, { usage: "공동주택", area: 2400, floors: 5, site: "normal", labor: "quantity", ...extra }), blastAllowed: false });

test("단가 파일: 같은 이름의 단가가 두 번 정의되지 않는다", () => {
  const text = readFileSync(new URL("../assets/data/rates.json", import.meta.url), "utf8");
  const keys = [...text.matchAll(/^\s{4}"([a-z0-9_]+)": \{/gm)].map(match => match[1]);
  const repeated = keys.filter((key, index) => keys.indexOf(key) !== index);
  assert.deepEqual(repeated, []);
  assert.equal(p.cut_crane_per_day, 1300000);
});

test("균형 기준: 재활용 가치는 회수 톤수에 비례해 건물 규모와 함께 커진다", () => {
  const credit = area => {
    const plans = planOptions(job({ area }), p, "balance");
    const finish = plans.single.finish;
    return (finish.total - planScore(finish, "balance", p)) - (plans.baseline.total - planScore(plans.baseline, "balance", p));
  };
  const small = credit(300), large = credit(30000);
  assert.ok(small > 0);
  assert.ok(Math.abs(large / small - 100) < 1, `규모 100배에 가치 ${large / small}배`);
  // 톤수를 모르면 예전 %p 기준으로 계산한다
  assert.equal(planScore({ total: 100, rate: 0.5 }, "balance", { recovery_value_per_pp: 1 }), 50);
});

test("순비용 최소: 어떤 대안도 압쇄보다 싸지 않으면 일괄 압쇄를 고른다", () => {
  const costly = { ...p, sel_metal_pd_per_t: 5, sel_service_pd_per_t: 50, sel_extra_carpenter: 0.5 };
  const plans = planOptions(job({ labor: "paper" }), costly, "cost");
  assert.equal(plans.best, plans.baseline);
  assert.equal(plans.best.label, "일괄 압쇄");
  assert.ok(plans.candidates.every(option => option.total >= plans.crush.total));
  for (const objective of ["balance", "recovery"]) {
    const result = planOptions(job({ labor: "paper" }), costly, objective);
    assert.ok(result.candidates.includes(result.baseline));
  }
  const actual = planOptions(job(), p, "cost");
  assert.equal(actual.best.total, Math.min(...actual.candidates.map(o => o.total)));
});

test("순탄소 최소는 추천 후보의 순탄소를 비교하고 동률이면 비용이 낮은 안을 택한다", () => {
  assert.ok(compareCarbonPlans({ co2: -1.01, total: 1e9 }, { co2: -1, total: 1 }) < 0);
  assert.ok(compareCarbonPlans({ co2: -1, total: 1 }, { co2: -1, total: 2 }) < 0);
  const { carbonMinimum, candidates } = planOptions(job(), p);
  assert.ok(candidates.includes(carbonMinimum));
  assert.equal(carbonMinimum.co2, Math.min(...candidates.map(option => option.result.carbon.net)));
  assert.equal(carbonMinimum.total, Math.min(...candidates.filter(option => option.co2 === carbonMinimum.co2).map(option => option.total)));
});

test("회수율 최대는 비용이 큰 경우에도 회수율을 먼저 비교한다", () => {
  const scored = (rate, total) => ({ score: planScore({ rate, total }, "recovery", p), total });
  assert.ok(compareScoredPlans(scored(0.7932382, 2e9), scored(0.7932097, 1e9), "recovery") < 0);
  assert.ok(compareScoredPlans(scored(0.8, 1e9), scored(0.8, 2e9), "recovery") < 0);
  const { best, candidates } = planOptions(job(), p, "recovery");
  assert.equal(best.rate, Math.max(...candidates.map(option => option.rate)));
  assert.equal(best.total, Math.min(...candidates.filter(option => option.rate === best.rate).map(option => option.total)));
});

test("후보에서 일괄 압쇄가 선택되면 상세 결과도 압쇄 공정과 견적을 사용한다", () => {
  const input = { ...job(), workSchedule: { crush: { totalDays: 50, extraWorksCost: 0 },
    selective: { totalDays: 90, extraWorksCost: 50_000_000 } },
    transportCrush: 0, transportSel: 5_000_000 };
  const plans = planOptions(input, p, "cost");
  assert.equal(plans.best, plans.baseline);
  const plan = plans.baseline.plan;
  const detailed = compare({ ...input, plan, baselinePlan: plan }, p);
  assert.equal(detailed.selective.days, 50);
  assert.equal(detailed.delta, 0);
  assert.equal(detailed.deltaDays, 0);
  assert.deepEqual(detailed.selective, evaluatePlanOption(input, p, plans.baseline));
  assert.equal(compare({ ...input, plan }, p).selective.days, 90);
});

test("기계·특수와 전도는 참고용 비교에만 남긴다", () => {
  const prices = { ...p, breaker_thin_per_m3: 0, breaker_thick_per_m3: 0, sm_topple_dcost: -100_000 };
  const plans = planOptions(job(), prices, "cost");
  for (const method of ["mech", "topple"]) {
    const option = plans.structSingle.wall[method];
    assert.ok(option.total < plans.crush.total);
    assert.equal(option.recommendable, false);
    assert.ok(plans.all.includes(option));
    assert.ok(!plans.candidates.includes(option));
  }
});

test("구조 비중: IFC 물량으로 나누고, 물량이 없는 그룹은 공법을 고르지 않는다", () => {
  const shares = groupShares([
    { group: "wall", share: 0.6 }, { group: "slab", share: 0.3 }, { group: null, share: 0.1 }, { group: "wall", share: 0 },
  ]);
  assert.deepEqual({ wall: shares.wall, slab: shares.slab, frame: shares.frame }, { wall: 0.6, slab: 0.3, frame: 0 });
  assert.ok(Math.abs(shares.other - 0.1) < 1e-12);
  assert.deepEqual(groupShares([{ group: null, share: 1 }]), { wall: 0, slab: 0, frame: 0, other: 1 });

  const { other, ...structureShares } = shares;
  const plans = planOptions({ ...job({ floors: 10 }), structureShares, blastAllowed: true }, p, "cost");
  assert.deepEqual(plans.activeGroups, ["wall", "slab"]);
  assert.ok(plans.all.every(option => option.plan.structure.frame === "crush"));
  assert.deepEqual(plans.structSingle.frame, {});
  // 발파는 물량이 있는 그룹 전체에 함께 적용된다
  const blast = plans.all.filter(option => Object.values(option.plan.structure).includes("blast"));
  assert.ok(blast.length > 0);
  assert.ok(blast.every(option => option.plan.structure.wall === "blast" && option.plan.structure.slab === "blast"));
  // 기본 비중이면 세 그룹 모두 고른다
  assert.deepEqual(planOptions(job(), p, "cost").activeGroups, STRUCT_GROUPS.map(g => g.key));
});

test("비용 판정: 순위 대신 단가 변동에서 더 저렴했던 비율로 말한다", () => {
  assert.equal(costVerdict({ delta: -2.4e6, crushTotal: 5.08e8, pBetter: 0.33 }).key, "tie");
  assert.equal(costVerdict({ delta: -1.3e5, crushTotal: 4.95e8, pBetter: 0.19, p10: -5e5, p90: 5e6 }).key, "tie");
  assert.equal(costVerdict({ delta: -5e7, crushTotal: 5e8, pBetter: 0.93 }).key, "better");
  assert.equal(costVerdict({ delta: 4e8, crushTotal: 5e8, pBetter: 0.01 }).key, "worse");
  assert.equal(costVerdict({ delta: 0, crushTotal: 5e8, pBetter: 0, baseline: true }).key, "baseline");
  assert.ok(Math.abs(costVerdict({ delta: -2.5e6, crushTotal: 5e8, pBetter: 0.5 }).share - 0.005) < 1e-12);
});
