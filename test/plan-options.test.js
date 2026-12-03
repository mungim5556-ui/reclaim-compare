import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compare, costScenario, paramValues, quantitiesFromArea, planOptions, planLabel, FULL_PLAN, NO_PLAN, PLAN_GROUPS, PRESS_FINISH_BASELINE } from "../assets/js/scenario.js";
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
  assert.equal(result.all.length, (1 << result.keys.length) * result.methods.length ** 3);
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
