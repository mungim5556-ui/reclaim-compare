import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compare, haulCarbonBasis, haulCostBasis, paramValues } from "../assets/js/scenario.js";

const p = paramValues(JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url))));
const q = { area_m2: 100, t: { concrete: 10, metal: 2, wood: 1 } };

test("입력 거리가 없으면 30km 단가를 사용하고 상차비는 거리에 비례하지 않는다", () => {
  const baseline = compare(q, p);
  const baseRate = p.load_per_t + p.haul_per_t;
  for (const value of [undefined, -1, NaN, Infinity]) {
    assert.deepEqual(haulCostBasis({ haulDistanceKm: value }, p), { distanceKm: 30, ratePerTon: baseRate });
  }
  for (const distanceKm of [0, 15, 60]) {
    const project = { ...q, haulDistanceKm: distanceKm };
    const rate = p.load_per_t + p.haul_per_t * (distanceKm / 30);
    assert.deepEqual(haulCostBasis(project, p), { distanceKm, ratePerTon: rate });
    const adjusted = compare(project, p);
    for (const mode of ["crush", "selective"]) {
      assert.equal(adjusted[mode].transport, adjusted[mode].haulTons * rate);
      // 입력 거리는 운반 탄소(C2)에도 쓰이고, 나머지 탄소 항목은 그대로다
      const { haul, haulKm, emitted, net, ...rest } = adjusted[mode].carbon;
      const { haul: _h, haulKm: _k, emitted: _e, net: _n, haulBasis: _b0, ...baseRest } = baseline[mode].carbon;
      delete rest.haulBasis;
      assert.deepEqual(rest, baseRest);
      assert.equal(haulKm, distanceKm);
      assert.ok(Math.abs(haul - adjusted[mode].haulTons * distanceKm * p.co2_haul_kg_per_tkm / 1000) < 1e-12);
    }
  }
});

test("두 공법의 운반 견적을 모두 입력하면 거리별 단가 대신 입력한 견적을 적용한다", () => {
  const project = { ...q, haulDistanceKm: 60 };
  const estimate = compare(project, p);
  const partial = compare({ ...project, transportCrush: 0 }, p);
  assert.equal(partial.crush.transport, estimate.crush.transport);
  assert.equal(partial.selective.transport, estimate.selective.transport);
  assert.equal(partial.partialTransport, true);

  const quoted = compare({ ...project, transportCrush: 0, transportSel: 35_000 }, p);
  assert.equal(quoted.crush.transport, 0);
  assert.equal(quoted.selective.transport, 35_000);
  assert.equal(quoted.partialTransport, false);
});

test("운반 탄소(C2)는 거리를 입력하지 않으면 전국 기본 거리, 입력하면 입력 거리를 쓴다", () => {
  assert.deepEqual(haulCarbonBasis({}, p), { distanceKm: p.haul_km_default, kgPerTonKm: p.co2_haul_kg_per_tkm, basis: "default" });
  assert.deepEqual(haulCarbonBasis({ siteHaulKm: 4.2 }, p), { distanceKm: 4.2, kgPerTonKm: p.co2_haul_kg_per_tkm, basis: "site" });
  assert.deepEqual(haulCarbonBasis({ haulDistanceKm: 20, siteHaulKm: 4.2 }, p), { distanceKm: 20, kgPerTonKm: p.co2_haul_kg_per_tkm, basis: "input" });
  // 운반비는 거리를 입력하지 않으면 계속 30km 계약 단가 기준
  assert.equal(haulCostBasis({}, p).distanceKm, 30);
  const base = compare(q, p);
  for (const mode of ["crush", "selective"]) {
    const c = base[mode].carbon;
    assert.equal(c.haulKm, p.haul_km_default);
    assert.ok(Math.abs(c.haul - base[mode].haulTons * p.haul_km_default * p.co2_haul_kg_per_tkm / 1000) < 1e-12);
    assert.ok(Math.abs(c.emitted - (c.ops + c.method + c.residue + c.haul)) < 1e-12);
  }
});

test("현장 위치는 운반 탄소(C2)에만 영향을 주고 비용·회수·추천은 그대로다", () => {
  const base = compare(q, p), sited = compare({ ...q, siteHaulKm: 3.5 }, p);
  for (const mode of ["crush", "selective"]) {
    const { carbon: c0, ...rest0 } = base[mode], { carbon: c1, ...rest1 } = sited[mode];
    assert.deepEqual(rest1, rest0);
    assert.equal(c1.haulKm, 3.5);
    assert.ok(c1.haul < c0.haul);
    for (const key of ["ops", "method", "residue", "creditTotal"]) assert.equal(c1[key], c0[key]);
  }
});
