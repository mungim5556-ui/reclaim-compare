import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compare, costScenario, structMethodDcost, paramValues, quantitiesFromArea, planOptions, planLabel, streamTons, FULL_PLAN, NO_PLAN, PLAN_GROUPS, PRESS_FINISH_BASELINE } from "../assets/js/scenario.js";
import { ifcServiceInventory } from "../assets/js/service-salvage.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const p = paramValues(rates);
const job = (labor = "quantity") => ({ ...quantitiesFromArea(2400, "공동주택", rates), added: {}, floors: 5, site: "normal", labor,
  finishBaseline: labor === "quantity" ? PRESS_FINISH_BASELINE : undefined, structure: "rc", windowMode: "both", fixedComparison: true,
  serviceInventory: ifcServiceInventory([]), serviceProfile: "home", concreteCase: "good",
  workSchedule: { crush: {}, selective: {} }, concreteCut: { crush: {}, selective: {} }, overlap: 0, parallelGain: 0,
  pvcFrameTons: 2400 * 0.15 * rates.perArea.window_frame, alFrameTons: 0, windowGlassTons: 2400 * 0.15 * rates.perArea.window_glass });

test("조합: 모든 그룹을 끈 분리안은 일괄 압쇄와 같은 비용이다", () => {
  const q = job();
  const none = costScenario({ ...q, plan: NO_PLAN }, p, "selective");
  const crush = costScenario(q, p, "crush");
  assert.ok(Math.abs(none.total - crush.total) < 1e-6);
  assert.equal(none.recovery.rate, crush.recovery.rate);
});

test("조합: 계획을 지정하지 않으면 모든 그룹을 분리한다 (기존 분별 계산과 같음)", () => {
  const q = job();
  assert.equal(costScenario(q, p, "selective").total, costScenario({ ...q, plan: FULL_PLAN }, p, "selective").total);
});

test("조합: 비구조 2^n × 구조 공법 m^3 조합을 모두 계산하고 기준에 맞는 조합을 추천한다", () => {
  const result = planOptions(job(), p, "cost");
  // 전도는 슬래브에 쓰지 않고, 발파는 구조체 전체에만 쓴다.
  const perGroup = g => result.methods.filter(m => !(m === "topple" && g === "slab") && m !== "blast").length;
  const structCombos = perGroup("wall") * perGroup("slab") * perGroup("frame") + (result.methods.includes("blast") ? 1 : 0);
  assert.equal(result.all.length, (1 << result.keys.length) * structCombos);
  assert.ok(result.all.every(o => o.plan.structure.slab !== "topple"));
  assert.ok(result.all.every(o => { const b = Object.values(o.plan.structure).filter(m => m === "blast").length; return b === 0 || b === 3; }));
  assert.equal(result.options.length, result.all.length - 1);
  assert.equal(result.best.total, Math.min(...result.options.map(option => option.total)));
  const rec = planOptions(job(), p, "recovery");
  assert.equal(rec.best.rate, Math.max(...rec.options.map(option => option.rate)));
  assert.ok(result.all.some(option => option.pareto));
  for (const option of result.all) assert.ok(option.rate >= 0 && option.rate <= 1);
});

test("조합: 협소 대지에서는 전도·발파를 빼고, 절단은 순수 폐콘크리트를 늘린다", () => {
  const tight = planOptions({ ...job(), site: "tight" }, p, "cost");
  assert.ok(!tight.methods.includes("topple") && !tight.methods.includes("blast"));
  const q = job();
  const structure = { wall: "cut", slab: "crush", frame: "crush" };
  const cut = costScenario({ ...q, plan: { ...NO_PLAN, structure } }, p, "selective");
  const crush = costScenario(q, p, "crush");
  assert.ok(cut.recovery.concrete > crush.recovery.concrete);
  assert.ok(cut.days > crush.days);
});

test("조합: 그룹별 효과가 해당 그룹의 단가에만 반응한다", () => {
  const q = job();
  const only = key => ({ ...NO_PLAN, [key]: true });
  const metal = p => costScenario({ ...q, plan: only("metal") }, p, "selective").total;
  assert.ok(metal({ ...p, sel_metal_pd_per_t: 0.15 }) > metal(p));
  const services = p => costScenario({ ...q, plan: only("services") }, p, "selective").total;
  assert.ok(services({ ...p, sel_service_pd_per_t: 8 }) > services(p));
  // 금속 선별 품은 설비만 분리한 조합에 영향이 없다
  assert.equal(services({ ...p, sel_metal_pd_per_t: 0.15 }), services(p));
});

test("조합: 내장 마감재를 분리하면 폐콘크리트 성상이 개선돼 회수율이 오른다", () => {
  const q = job();
  const crush = costScenario(q, p, "crush"), finish = costScenario({ ...q, plan: { ...NO_PLAN, finish: true } }, p, "selective");
  assert.ok(finish.recovery.concrete > crush.recovery.concrete);
  assert.ok(finish.recovery.rate > crush.recovery.rate);
});

test("조합: 추천 조합을 q.plan에 넣으면 compare가 그 조합과 압쇄를 비교한다", () => {
  const q = job();
  const { best } = planOptions(q, p);
  const cmp = compare({ ...q, plan: best.plan }, p);
  assert.ok(Math.abs(cmp.delta - best.delta) < 1e-6);
  assert.equal(planLabel(NO_PLAN), "일괄 압쇄");
  assert.equal(PLAN_GROUPS.length, 3);
});

test("층별 공법: 선택한 층의 물량만 조정하고 같은 공법의 고정비와 준비 기간을 한 번 적용한다", () => {
  const q = job();
  const structure = { wall: "mech", slab: "crush", frame: "crush" };
  const structureSegments = [
    { key: "wall:1", group: "wall", share: 0.2 },
    { key: "wall:2", group: "wall", share: 0.3 },
    { key: "wall:3", group: "wall", share: 0.1 },
    { key: "other", group: null, share: 0.4 },
  ];
  const legacyPlan = { ...NO_PLAN, structure };
  assert.deepEqual(
    costScenario({ ...q, structureSegments, plan: legacyPlan }, p, "selective"),
    costScenario({ ...q, plan: legacyPlan }, p, "selective"),
  );
  const rates = { ...p, sm_cut_fixed: 1_000_000, sm_cut_fixed_days: 4 };
  const concreteTons = streamTons(q, rates).t.concrete;
  const calculate = structureBySegment =>
    costScenario({ ...q, structureSegments, plan: { ...legacyPlan, structureBySegment } }, rates, "selective");
  const mixed = calculate({ "wall:1": "cut", "wall:2": "cut", "wall:3": "crush" });
  const cutTons = concreteTons * 0.5;
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7);
  near(mixed.structure.tons.wall, cutTons);
  near(mixed.structure.cost, cutTons * structMethodDcost(rates, "cut", "wall", q));
  near(mixed.structure.days, (cutTons / 1000) * rates.sm_cut_ddays + rates.sm_cut_fixed_days);
  near(mixed.carbon.method, cutTons * rates.co2_sm_cut_kgpt / 1000);
  const preparation = mixed.rows.filter(row => row.item.startsWith("절단 준비"));
  assert.equal(preparation.length, 1);
  assert.equal(preparation[0].amount, rates.sm_cut_fixed);
  const fallback = calculate({ "wall:1": "cut", "wall:2": "cut" });
  near(fallback.structure.tons.wall, concreteTons * 0.6);
  near(fallback.carbon.method, mixed.carbon.method + concreteTons * 0.1 * rates.co2_sm_mech_kgpt / 1000);
});

test("조합: 8층 이상에서만 발파를 쓰고, 발파는 구조체 전체에 함께 적용한다", () => {
  assert.ok(!planOptions({ ...job(), floors: 7 }, p, "cost").methods.includes("blast"));
  const high = planOptions({ ...job(), floors: 10 }, p, "cost");
  assert.ok(high.methods.includes("blast"));
  const blastPlans = high.all.filter(o => Object.values(o.plan.structure).includes("blast"));
  assert.ok(blastPlans.length > 0 && blastPlans.every(o => Object.values(o.plan.structure).every(m => m === "blast")));
  // 한 그룹만 발파한 조합은 수동 선택용으로만 계산하고 추천 후보에는 넣지 않는다.
  assert.equal(high.structSingle.wall.blast.outsideCandidates, true);
  assert.ok(!high.options.includes(high.structSingle.wall.blast));
});

test("발파 작업비: 5·10·15층 비교 공사비 차이를 층수로 보간하고 범위 밖은 끝값을 쓴다", () => {
  const at = floors => structMethodDcost(p, "blast", "wall", { floors });
  assert.equal(at(3), p.sm_blast_d5);
  assert.equal(at(10), p.sm_blast_d10);
  assert.equal(at(30), p.sm_blast_d15);
  assert.ok(Math.abs(at(8) - (p.sm_blast_d5 + (p.sm_blast_d10 - p.sm_blast_d5) * 0.6)) < 1e-9);
  assert.equal(p.sm_blast_fixed, 0);
});

test("발파는 주변 여건이 허용된 현장에서만 조합에 넣는다", () => {
  const q = { ...job(), floors: 12 };
  assert.ok(!planOptions({ ...q, blastAllowed: false }, p, "cost").methods.includes("blast"));
  assert.ok(planOptions({ ...q, blastAllowed: true }, p, "cost").methods.includes("blast"));
});
