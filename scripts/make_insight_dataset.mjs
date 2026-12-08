// 데이터 인사이트용 가상 건물 데이터셋 생성: node scripts/make_insight_dataset.mjs [건물 수]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { generateDataset, areaJob, summarize } from "../assets/js/insight-data.js";
import { planOptions, paramValues, planLabel } from "../assets/js/scenario.js";
const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const n = Number(process.argv[2]) || 600;
const t0 = Date.now();
const data = generateDataset(rates, { n, onProgress: (i) => { if (i % 50 === 0) process.stderr.write(`${i}/${n} ${((Date.now() - t0) / 1000).toFixed(0)}s\n`); } });
// 국토안전관리원 해체계획서 사례 7건에 같은 최적화를 적용 (기본 단가, 면적 모드)
const dir = new URL("../assets/data/plans/kalis/", import.meta.url);
const p = paramValues(rates);
data.cases = readdirSync(dir).filter(f => /^\d+-.*\.json$/.test(f)).sort().map(f => {
  const plan = JSON.parse(readFileSync(new URL(f, dir)));
  const b = plan.building;
  const usage = rates.wasteUnits[b.wasteUnit] ? b.wasteUnit : "비주거 RC";
  const floors = Math.max(1, b.floors_above || b.floors_below || 1), area = b.demolition_area_m2 || b.area_m2;
  const site = b.floors_above ? "normal" : "restricted"; // 지하층만 해체하는 사례는 전도·발파 불가
  // 사이트 기본값과 같이 발파는 검토하지 않는 조건으로 계산한다
  const plans = planOptions(areaJob(rates, { usage, area, floors, site, labor: "quantity" }, p), p, data.objective);
  return { file: f, name: b.name, usage: b.usage, wasteUnit: usage, floors, area, actual: plan.demolition?.method ?? "", label: planLabel(plans.best.plan), ...summarize(plans) };
});
const json = JSON.stringify(data, function (key, value) {
  // 기본 단가 스냅샷은 현재 입력과 직접 비교하므로 반올림하지 않는다.
  return this !== data.baseRates && typeof value === "number" ? Number(value.toPrecision(4)) : value;
});
writeFileSync(new URL("../assets/data/insight-dataset.json", import.meta.url), json);
console.log(`${n} rows, ${(json.length / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
