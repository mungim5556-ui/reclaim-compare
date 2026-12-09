import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { costScenario, paramValues } from "../assets/js/scenario.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const parameters = paramValues(rates);
const building = {
  area_m2: 500,
  floors: 3,
  site: "normal",
  labor: "quantity",
  concrete_m3: 100,
  finishAreas: { board: 100, tile: 20, aluminum: 0 },
  t: { concrete: 240, board: 10, tile: 20, metal: 3, aluminum: 1, copper: 1 },
};

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`);
}

test("기본 탄소계수로 배출과 재활용 효과를 따로 합산한다", () => {
  assert.equal(parameters.co2_excavator_lph, 11.6);
  assert.equal(parameters.co2_diesel_kg_per_l, 2.6);
  assert.equal(parameters.co2_mixed_residue, 0.023);
  assert.equal(parameters.co2_haul_kg_per_tkm, 0.197);
  assert.equal(parameters.haul_km_default, 10);

  for (const mode of ["crush", "selective"]) {
    const result = costScenario(building, parameters, mode);
    const { carbon } = result;
    assert.ok(result.excavatorHours > 0 && result.mixed.tons > 0 && result.recovery.concrete > 0);
    close(carbon.ops, result.excavatorHours * 11.6 * 2.6 / 1000);
    close(carbon.residue, result.mixed.tons * 0.023);
    close(carbon.haul, result.haulTons * 10 * 0.197 / 1000);
    close(carbon.emitted, carbon.ops + carbon.method + carbon.residue + carbon.haul);
    close(carbon.credit.concrete, result.recovery.concrete * 0.004);
    close(carbon.creditTotal, Object.values(carbon.credit).reduce((sum, value) => sum + value, 0));
    close(carbon.net, carbon.emitted - carbon.creditTotal);
  }
});

test("혼합잔재 처리 계수 편집은 처리 단계 배출을 바꾼다", () => {
  const base = costScenario(building, parameters, "crush");
  const alternative = costScenario(building, { ...parameters, co2_mixed_residue: 0.123 }, "crush");
  const difference = base.carbon.residueTons * (0.123 - parameters.co2_mixed_residue);
  assert.ok(difference > 0);
  close(alternative.carbon.emitted - base.carbon.emitted, difference);
  close(alternative.carbon.net - base.carbon.net, difference);
  assert.equal(alternative.carbon.creditTotal, base.carbon.creditTotal);
  assert.equal(alternative.total, base.total);
});

test("순환골재 대체 계수가 음수이면 모듈 D의 부담을 더한다", () => {
  const base = costScenario(building, parameters, "crush");
  const alternative = costScenario(building, { ...parameters, co2_pure_concrete: -0.007 }, "crush");
  assert.ok(alternative.carbon.credit.concrete < 0);
  close(alternative.carbon.credit.concrete, -0.007 * alternative.recovery.concrete);
  close(alternative.carbon.net - base.carbon.net, (0.004 + 0.007) * base.recovery.concrete);
  assert.equal(alternative.carbon.emitted, base.carbon.emitted);
});
