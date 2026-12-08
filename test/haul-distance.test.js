import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compare, haulCostBasis, paramValues } from "../assets/js/scenario.js";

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
      assert.deepEqual(adjusted[mode].carbon, baseline[mode].carbon);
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
