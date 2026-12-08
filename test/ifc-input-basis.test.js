import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { applyIfcInputBasis } from "../assets/js/ifc-input-basis.js";
import { costScenario, paramValues, quantitiesFromArea, STREAMS } from "../assets/js/scenario.js";
import { scheduleBasisLabel } from "../assets/js/report.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url), "utf8"));
const params = paramValues(rates);
const tagged = { assignments: { 100: "cut" } };
const baseSteel = () => ({
  ...quantitiesFromArea(150, "비주거 철골", rates),
  area_m2: 150, floors: 1, structure: "steel", steelWork: true, structuralSteelTons: 40, panelWeightMissing: true,
  t: { ...Object.fromEntries(STREAMS.map(key => [key, 0])), metal: 40, concrete: 6 }, concrete_m3: 2.5,
  equipment: "mounted", selectiveEquipmentQuote: 500_000,
});

test("IFC 포함 범위 산정은 공법 배치가 있는 파일에만 적용한다", () => {
  const original = baseSteel();
  assert.equal(applyIfcInputBasis(original, { openSteelFrame: true }), null);
  assert.equal(original.ifcSteelMaterialOnly, undefined);

  const partial = { scope: "partial", area_m2: 180 };
  const basis = applyIfcInputBasis(partial, { scenario: tagged, sourceLink: { restrictPartial: true } });
  assert.equal(basis.materialsOnly, false);
  assert.match(basis.notes.join(" "), /실제 대상 범위/);
  assert.equal(partial.area_m2, 180);
  assert.equal(partial.scope, "partial");
});

test("장비 단가가 있어도 공정과 철골 절단·인양 견적이 비어 있으면 자재 산정만 한다", () => {
  const q = baseSteel();
  q.cutCommon = 999_000;
  const basis = applyIfcInputBasis(q, { scenario: tagged, openSteelFrame: true });
  assert.equal(basis.materialsOnly, true);
  const result = costScenario(q, params, "selective");
  assert.equal(result.total, result.disposal - result.revenue);
  assert.deepEqual([result.labor, result.equipment, result.transport, result.indirect], [0, 0, 0, 0]);
  assert.deepEqual([...new Set(result.rows.map(row => row.group))], ["처리비", "매각수익"]);
  assert.equal(result.carbon.ops, 0);
  assert.ok(result.carbon.credit.steel > 0);
  assert.ok(result.recovery.rate > 0);
  assert.equal(scheduleBasisLabel(result.schedule), "공기 미산정");
  assert.ok(result.unpricedDisposal.some(row => row.tons == null));
});

test("공법별 공정과 공통 철골 견적이 확인되면 입력 비용과 작업일을 적용한다", () => {
  const q = baseSteel();
  q.cutCommon = 1_200_000;
  q.workSchedule = { crush: { totalDays: 8, structureDays: 4 }, selective: { totalDays: 7, structureDays: 3 } };
  assert.equal(applyIfcInputBasis(q, { scenario: tagged, openSteelFrame: true }).materialsOnly, false);
  const result = costScenario(q, params, "selective");
  assert.equal(result.days, 7);
  assert.ok(result.rows.some(row => row.item.startsWith("철골 절단·인양 도급비") && row.amount === q.cutCommon));

  q.workSchedule.selective.structureDays = 9;
  assert.equal(applyIfcInputBasis(q, { scenario: tagged, openSteelFrame: true }).materialsOnly, true);
});
