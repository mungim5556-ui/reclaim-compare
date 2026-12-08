import test from "node:test";
import assert from "node:assert/strict";
import { uploadedPlanCase } from "../assets/js/ifc-plan-links.js";

test("원본과 도면을 보완한 IFC가 같은 계획서·부분해체 조건을 사용한다", () => {
  const apartmentOriginal = "7183f1414672ee0c8bb7f3aad2f07ca4fe31f00c722099531d36b45868cd25ce";
  const apartmentRevised = "186241935dec4998545704eda0b6aae00d2dfcae4115e0f1dc58249b2c02bcf4";
  assert.equal(uploadedPlanCase(apartmentRevised).caseFile, "04-apartment.json");
  assert.equal(uploadedPlanCase(apartmentRevised), uploadedPlanCase(apartmentOriginal));

  const beomilOriginal = "e3f77ea809a0dcb4b5fe738638fbdf54919a8eb00e14718f1213d7a8d9bdb513";
  const beomilRevised = "02ec3557de3ebe31dea8dcfbe2f3f92648f65b35ad832dcac18814a3be6ec505";
  assert.equal(uploadedPlanCase(beomilRevised).restrictPartial, true);
  assert.equal(uploadedPlanCase(beomilRevised), uploadedPlanCase(beomilOriginal));
  assert.equal(uploadedPlanCase("04_아파트_수정.ifc"), undefined);
  assert.equal(uploadedPlanCase("0".repeat(64)), undefined);
});
