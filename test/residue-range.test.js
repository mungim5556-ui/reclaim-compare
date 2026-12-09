import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { costScenario, paramValues } from "../assets/js/scenario.js";
import { savedAtResidueFactor, residueSavedRange } from "../assets/js/residue-range.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const parameters = paramValues(rates);
const meta = rates.params.co2_mixed_residue;
const building = {
  area_m2: 500, floors: 3, site: "normal", labor: "quantity", concrete_m3: 100,
  finishAreas: { board: 100, tile: 20, aluminum: 0 },
  t: { concrete: 240, wood: 4, resin: 2, board: 10, tile: 20, metal: 3, aluminum: 1, copper: 1 },
};

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`);
}

test("혼합잔재 계수만 바꾼 감축량은 다시 계산한 결과와 같다", () => {
  const crush = costScenario(building, parameters, "crush");
  const selective = costScenario(building, parameters, "selective");
  for (const factor of [meta.min, meta.max]) {
    const p = { ...parameters, co2_mixed_residue: factor };
    const expected = costScenario(building, p, "crush").carbon.net - costScenario(building, p, "selective").carbon.net;
    close(savedAtResidueFactor(crush, selective, factor, parameters.co2_mixed_residue), expected);
  }
});

test("감축량 범위는 기본값의 감축량을 포함한다", () => {
  const crush = costScenario(building, parameters, "crush");
  const selective = costScenario(building, parameters, "selective");
  const saved = crush.carbon.net - selective.carbon.net;
  const range = residueSavedRange(crush, selective, parameters, meta);
  assert.ok(range.lo <= saved + 1e-9 && saved <= range.hi + 1e-9);
  assert.equal(residueSavedRange(crush, selective, parameters, { value: 0.023 }), null);
});
