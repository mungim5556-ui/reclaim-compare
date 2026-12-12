import assert from "node:assert/strict";
import test from "node:test";
import { floorSheetLabel, floorSheets, reportHtml } from "../assets/js/report.js";

test("층 이름은 Revit 시트와 같은 약어로 바꾼다", () => {
  assert.equal(floorSheetLabel("지상1층"), "1F");
  assert.equal(floorSheetLabel("Level 03"), "3F");
  assert.equal(floorSheetLabel("지하1층"), "B1");
  assert.equal(floorSheetLabel("B2"), "B2");
  assert.equal(floorSheetLabel("지붕층"), "RF");
  assert.equal(floorSheetLabel("GL"), "GL");
  assert.equal(floorSheetLabel("PH 기계실"), "PH 기계실");
});

test("층별 시트는 RC-05부터 번호를 매기고 같은 약어는 (2)를 붙인다", () => {
  const sheets = floorSheets([{ name: "지하1층" }, { name: "1F" }, { name: "지상1층" }]);
  assert.deepEqual(sheets.map(s => [s.number, s.sheetName]), [["RC-05", "평면도_B1"], ["RC-06", "평면도_1F"], ["RC-07", "평면도_1F (2)"]]);
});

test("상세 보고서에 RC-04와 층별 공법 평면도가 들어간다", () => {
  const methods = [{ key: "crush", label: "압쇄", color: "#8a8f96", count: 10, tons: 120 }, { key: "cut", label: "절단", color: "#3f7fd6", count: 5, tons: 30 }];
  const html = reportHtml({
    summary: { source: "a.ifc", crush_total_won: 1, selective_total_won: 2, delta_won: 1 }, elements: [], crushElements: [],
    logo: "", url: "", stamp: "",
    planMethods: { scenario: "추천 조합", methods, modelPng: "data:image/png;base64,AA", floors: floorSheets([{ name: "지상1층", svg: "<svg></svg>", methods }, { name: "지붕층", svg: "", methods }]) },
  });
  assert.match(html, /RC-04&nbsp;&nbsp;부재별 해체 공법/);
  assert.match(html, /RC-05&nbsp;&nbsp;평면도_1F/);
  assert.match(html, /RC-06&nbsp;&nbsp;평면도_RF/);
  assert.match(html, /80\.0%/); // 압쇄 120t / 150t
  assert.equal((html.match(/class="rp-sheet/g) ?? []).length, 4); // RC-01, 04, 05, 06
});

test("RC-04 오른쪽 칸에는 시트 목록 대신 결론 숫자와 부재 그룹별 적용 공법 표가 들어간다", () => {
  const methods = [{ key: "crush", label: "압쇄", color: "#8a8f96", count: 10, tons: 120 }];
  const conclusion = {
    label: "내 선택", baseline: "일괄 압쇄", line: "예상 순비용 2.31백만원 · 고품질 회수율 40.0% · 공기 30일",
    metrics: [["예상 순비용 차이", "+3억 2,312만원"], ["고품질 회수율 변화", "+2.7%p"], ["예상 탄소 감축량", "−12.7 tCO₂"]],
    methods: [["슬래브", "압쇄 3개 층 · 절단 1개 층"], ["석면 해체 전 조사", "<누락 없음>"]],
  };
  const html = reportHtml({
    summary: { source: "a.ifc", crush_total_won: 1, selective_total_won: 2, delta_won: 1 }, elements: [], crushElements: [],
    logo: "", url: "", stamp: "",
    planMethods: { scenario: "내 선택", methods, modelPng: "", conclusion, floors: floorSheets([{ name: "지상1층", svg: "<svg></svg>", methods }]) },
  });
  assert.doesNotMatch(html, /class="rp-index"/);
  assert.match(html, /부재별 해체 계획 · 분석 결론/);
  assert.match(html, /내 선택 · 일괄 압쇄 대비/);
  assert.match(html, /<th scope="row">슬래브<\/th><td>압쇄 3개 층 · 절단 1개 층<\/td>/);
  assert.match(html, /&lt;누락 없음&gt;/);
  assert.match(html, /\+2\.7%p/);
});
