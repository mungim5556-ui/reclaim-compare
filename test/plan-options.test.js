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

test("설비·금속 현장 공수는 기존 중량 기준을 대체하며 해당 분리안에만 반영한다", () => {
  const input = { ...job(), serviceSeparationPd: 7, metalSeparationPd: 0 };
  const plan = { ...NO_PLAN, services: true, metal: true };
  const selective = costScenario({ ...input, plan }, p, "selective");
  const separation = selective.rows.filter(row => row.item.startsWith("분리 추가"));
  assert.equal(separation.length, 1);
  assert.equal(separation[0].qty, 7);
  assert.equal(separation[0].amount, 7 * p.wage_laborer);
  assert.equal(selective.schedule.selective, 7 / p.crew_size);
  assert.equal(costScenario({ ...input, plan: NO_PLAN }, p, "selective").schedule.selective, 0);
  assert.equal(costScenario({ ...input, plan }, p, "crush").schedule.selective, 0);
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

test("브레이커 철근 분리는 적용 층의 철근 회수·처리비·매각수익과 탄소에 반영한다", () => {
  const scope = 0.2;
  const source = job();
  const q = { ...source, t: { ...source.t, metal: 200 }, concreteCase: "same", rebarFromConcrete: true,
    rebarModeledTons: 50, structuralSteelTons: 20, structureSegments: [
      { key: "wall:1", group: "wall", share: scope },
      { key: "wall:2", group: "wall", share: 0.3 },
      { key: "other", group: null, share: 0.5 },
    ], plan: { ...NO_PLAN, structureBySegment: { "wall:1": "mech" } } };
  const include = costScenario({ ...q, sortScope: "raw" }, p, "selective");
  const exclude = costScenario({ ...q, sortScope: "matched" }, p, "selective");
  const crush = costScenario(q, p, "crush");
  const { rebar } = streamTons(q, p);
  const additional = rebar * scope * (p.rec_breaker_rebar - p.rec_scrap_crush);
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} ≠ ${expected}`);
  near(include.scrap.breakerTons, rebar * scope);
  near(include.sold.metal - exclude.sold.metal, additional);
  near(include.recovery.tons - crush.recovery.tons, additional);
  near(include.embeddedRebar - exclude.embeddedRebar, -additional);
  near(include.revenue - exclude.revenue, additional * p.price_scrap);
  near(include.disposal - exclude.disposal, -additional * p.fee_concrete);
  // 회수한 철근은 폐콘크리트로 반출하지 않으므로 운반 배출(C2)도 그만큼 줄어든다
  near(include.carbon.haul - exclude.carbon.haul, -additional * p.haul_km_default * p.co2_haul_kg_per_tkm / 1000);
  near(include.carbon.net - exclude.carbon.net, -additional * (p.co2_scrap_steel + p.haul_km_default * p.co2_haul_kg_per_tkm / 1000));
  assert.equal(include.recovery.concrete, crush.recovery.concrete);
  assert.equal(include.recovery.generated, crush.recovery.generated);
  assert.equal(exclude.recovery.tons, crush.recovery.tons);
});

test("브레이커 철근 분리와 별도 금속 선별은 이미 확보한 회수량과 기본 공수를 중복 합산하지 않는다", () => {
  const q = { ...job(), concreteCase: "same", sortScope: "raw",
    plan: { ...NO_PLAN, metal: true, structure: { wall: "mech" } } };
  const sorted = costScenario(q, p, "selective");
  const metalOnly = costScenario({ ...q, plan: { ...NO_PLAN, metal: true } }, p, "selective");
  const matched = costScenario({ ...q, sortScope: "matched" }, p, "selective");
  const sortLabor = result => result.rows.find(row => row.item === "분리 추가: 철근·강재·비철 선별").qty;
  const avoidedWork = sorted.scrap.breakerTons * p.sel_metal_pd_per_t;
  assert.ok(sorted.scrap.breakerTons > 0);
  assert.equal(sorted.sold.metal, metalOnly.sold.metal);
  assert.ok(Math.abs(sortLabor(sorted) + avoidedWork - sortLabor(matched)) < 1e-7);
  const lowerYield = costScenario(q, { ...p, rec_breaker_rebar: 0.8 }, "selective");
  assert.equal(lowerYield.sold.metal, metalOnly.sold.metal);
  assert.equal(sortLabor(lowerYield), sortLabor(matched));
  assert.equal(sortLabor(costScenario({ ...q, metalSeparationPd: 2 }, p, "selective")), 2);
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
