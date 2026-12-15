import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { paramValues, quantitiesFromArea, planOptions, PRESS_FINISH_BASELINE } from "../assets/js/scenario.js?v=ifc-assigned-input-20261207";
import { ifcServiceInventory } from "../assets/js/service-salvage.js";
import { targetOf, similarCases, SIMILAR_MIN, planDigest, buildingSummary, checklist, fallbackReport, runAgent, runTool, mdToHtml } from "../assets/js/ai-agent.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const cases = JSON.parse(readFileSync(new URL("../assets/data/plan-validation.json", import.meta.url))).cases;
const p = paramValues(rates);
const q = { ...quantitiesFromArea(950, "공동주택", rates), added: {}, floors: 4, height: 16, site: "tight", labor: "quantity",
  finishBaseline: PRESS_FINISH_BASELINE, structure: "rc", windowMode: "both", fixedComparison: true,
  serviceInventory: ifcServiceInventory([]), serviceProfile: "home", concreteCase: "good",
  workSchedule: { crush: {}, selective: {} }, concreteCut: { crush: {}, selective: {} }, overlap: 0, parallelGain: 0,
  pvcFrameTons: 950 * 0.15 * rates.perArea.window_frame, alFrameTons: 0, windowGlassTons: 950 * 0.15 * rates.perArea.window_glass,
  asbestosStatus: "unknown" };
const plans = planOptions(q, p, "balance");

test("유사 사례: 비슷한 규모의 RC 사례가 위, 유사도 0~1, 이유 포함", () => {
  const rows = similarCases(targetOf(q), cases, 3);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].id, "nonhyeon-124-1"); // 965㎡ · 4층 · RC · 협소
  for (const r of rows) { assert.ok(r.similarity >= 0 && r.similarity <= 1); assert.ok(r.reasons.length >= 2); }
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].similarity >= rows[i].similarity);
});

test("유사 사례: 유사도 60% 미만은 참고로 표시하고, 비슷한 사례가 없으면 체크리스트와 요약에 밝힌다", () => {
  assert.equal(similarCases(targetOf(q), cases, 3)[0].weak, false); // 4층 950㎡ RC는 비슷한 사례가 있다
  const tall = { ...q, floors: 20, height: 60, area_m2: 30000 };
  const rows = similarCases(targetOf(tall), cases, 3);
  assert.equal(rows.length, 3); // 참고용으로 가장 가까운 사례는 계속 보여준다
  for (const r of rows) assert.equal(r.weak, r.similarity < SIMILAR_MIN);
  assert.ok(rows.every(r => r.weak));
  const items = checklist({ q: tall, plans, similar: rows });
  assert.ok(items.some(i => i.title === "비슷한 사례 부족"));
  assert.ok(!items.some(i => i.title === "유사 사례와 다른 장비 계획"));
  const report = fallbackReport({ summary: buildingSummary(tall), similar: rows, digest: planDigest(plans), items });
  assert.match(report, /이상인 사례가 없습니다/);
  assert.doesNotMatch(report, /사례와 가장 비슷합니다/);
});

test("체크리스트: 허가 대상·석면 미확인·협소 대지·폐기물 여유가 나온다", () => {
  const similar = similarCases(targetOf(q), cases, 3);
  const items = checklist({ q, plans, similar, review: ["석면 조사 결과를 확인하세요."] });
  const titles = items.map(i => i.title);
  assert.ok(titles.includes("해체 허가 대상 · 해체공사감리자 지정"));
  assert.ok(titles.includes("석면 조사 결과 확인"));
  assert.ok(titles.includes("인접 건물·보행자 보호"));
  assert.ok(titles.includes("폐기물 발생량 여유"));
  const small = checklist({ q: { ...q, area_m2: 120, height: 7, floors: 2 }, plans, similar: [] });
  assert.equal(small[0].status, "ok");
});

test("도구: evaluate_methods는 조건을 바꿔 다시 계산한다", () => {
  const ctx = { q, p, objective: "balance", target: targetOf(q), cases, items: [], summary: buildingSummary(q) };
  const base = runTool("evaluate_methods", {}, ctx);
  assert.equal(base.best.label, planDigest(plans).best.label);
  const wide = runTool("evaluate_methods", { site: "wide", objective: "cost" }, ctx);
  assert.equal(wide.conditions.objective, "순비용 최소");
  assert.equal(runTool("find_similar_cases", { k: 9 }, ctx).length <= 5, true);
});

test("에이전트: 도구 호출을 실행해 돌려주고 최종 글을 받는다", async () => {
  const similar = similarCases(targetOf(q), cases, 3);
  const ctx = { q, p, objective: "balance", target: targetOf(q), cases, similar, items: checklist({ q, plans, similar }), summary: buildingSummary(q), digest: planDigest(plans) };
  const sent = [];
  const replies = [
    { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "evaluate_methods", args: { blast_allowed: true } }, thoughtSignature: "sig" }] } }] },
    { candidates: [{ content: { role: "model", parts: [{ text: "## 최종 추천안\n압쇄 조합을 추천합니다." }] } }] },
  ];
  const fetchImpl = async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, json: async () => replies.shift() }; };
  const events = [];
  const { text, turns } = await runAgent({ endpoint: "https://x.workers.dev", ctx, fetchImpl, onEvent: e => events.push(e.type) });
  assert.equal(turns, 2);
  assert.match(text, /추천합니다/);
  assert.deepEqual(events, ["tool", "tool-done"]);
  const second = sent[1].contents;
  assert.equal(second[1].parts[0].thoughtSignature, "sig"); // 모델 응답을 그대로 돌려줌
  assert.ok(second[2].parts[0].functionResponse.response.result.best);
  const fail = async () => ({ ok: false, status: 429, json: async () => ({ error: { message: "quota" } }) });
  await assert.rejects(runAgent({ endpoint: "x", ctx, fetchImpl: fail }), /quota/);
  assert.match(fallbackReport(ctx), /## 최종 추천안/);
});

test("마크다운 변환은 HTML을 이스케이프한다", () => {
  const html = mdToHtml("## 제목\n- **굵게** <script>\n본문");
  assert.equal(html, "<h3>제목</h3><ul><li><b>굵게</b> &lt;script&gt;</li></ul><p>본문</p>");
});

test("에이전트: choose_plan으로 후보 중 하나를 고른다", async () => {
  const { candidateRows } = await import("../assets/js/ai-agent.js");
  const ranked = [...plans.options].sort((a, b) => a.total - b.total);
  const candidates = candidateRows([{ tag: "순비용 최소", option: ranked[0] }, { tag: "재활용 최대", option: ranked[0] }, { tag: "", option: ranked[1] }], plans.crush);
  assert.equal(candidates.length, 2);
  assert.deepEqual(candidates[0].tags, ["순비용 최소", "재활용 최대"]);
  const ctx = { q, p, objective: "balance", target: targetOf(q), cases, similar: [], items: [], summary: buildingSummary(q), digest: planDigest(plans), candidates };
  const replies = [
    { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "choose_plan", args: { plan_id: "P2", reason: "회수율이 높다" } } }] } }] },
    { candidates: [{ content: { role: "model", parts: [{ text: "## 최종 추천안\n추천합니다." }] } }] },
  ];
  let declared;
  const fetchImpl = async (url, init) => { declared ??= JSON.parse(init.body).tools[0].functionDeclarations; return { ok: true, json: async () => replies.shift() }; };
  const { choice } = await runAgent({ endpoint: "x", ctx, fetchImpl });
  assert.equal(choice.id, "P2");
  assert.equal(choice.label, ranked[1].label);
  assert.deepEqual(declared.find(t => t.name === "choose_plan").parameters.properties.plan_id.enum, ["P1", "P2"]);
  assert.equal(runTool("choose_plan", { plan_id: "P9" }, ctx).error != null, true);
});

test("에이전트(Claude): tool_use를 실행해 tool_result로 돌려준다", async () => {
  const { candidateRows, claudeTools } = await import("../assets/js/ai-agent.js");
  const candidates = candidateRows([{ tag: "순비용 최소", option: plans.best }], plans.crush);
  const ctx = { q, p, objective: "balance", target: targetOf(q), cases, similar: [], items: [], summary: buildingSummary(q), digest: planDigest(plans), candidates };
  const tools = claudeTools(ctx);
  assert.equal(tools.find(t => t.name === "evaluate_methods").input_schema.type, "object");
  assert.equal(tools.find(t => t.name === "evaluate_methods").input_schema.properties.blast_allowed.type, "boolean");
  const sent = [];
  const replies = [
    { content: [{ type: "text", text: "확인합니다." }, { type: "tool_use", id: "tu1", name: "choose_plan", input: { plan_id: "P1", reason: "가장 싸다" } }], stop_reason: "tool_use" },
    { content: [{ type: "text", text: "## 최종 추천안\n추천합니다." }], stop_reason: "end_turn" },
  ];
  const fetchImpl = async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, json: async () => replies.shift() }; };
  const out = await runAgent({ endpoint: "x", ctx, provider: "claude", fetchImpl });
  assert.equal(out.provider, "claude");
  assert.equal(out.choice.id, "P1");
  assert.equal(sent[0].provider, "claude");
  assert.ok(sent[0].system && Array.isArray(sent[0].messages));
  assert.equal("temperature" in sent[0], false); // Claude Sonnet 5.5 등은 temperature를 보내면 400
  const result = sent[1].messages[2].content[0];
  assert.equal(result.type, "tool_result");
  assert.equal(result.tool_use_id, "tu1");
});

test("AI 분석 진행률은 단계마다 늘고 끝나기 전에는 97%를 넘지 않는다", async () => {
  const { aiProgress } = await import("../assets/js/ai-agent.js");
  assert.equal(aiProgress({ phase: "local", localDone: 0, localTotal: 4 }), 2);
  assert.equal(aiProgress({ phase: "local", localDone: 4, localTotal: 4 }), 20);
  const a = aiProgress({ phase: "agent", callsDone: 0, waitingMs: 0 });
  const b = aiProgress({ phase: "agent", callsDone: 0, waitingMs: 10000 });
  const c = aiProgress({ phase: "agent", callsDone: 1, waitingMs: 0 });
  assert.ok(a === 20 && b > a && b < c + 1);
  assert.ok(aiProgress({ phase: "agent", callsDone: 5, waitingMs: 1e9 }) <= 97);
  assert.ok(aiProgress({ phase: "agent", callsDone: 9, waitingMs: 1e9 }) <= 97);
  assert.equal(aiProgress({ done: true }), 100);
});

test("완료 공사 실적은 AI 도구 결과에 비율·단가로 들어간다", async () => {
  const { actualDigest, actualRecords, similarCases } = await import("../assets/js/ai-agent.js");
  const db = JSON.parse(readFileSync(new URL("../assets/data/plan-validation.json", import.meta.url), "utf8")).cases;
  const cheon = db.find(c => c.id === "cheonmasan");
  const a = actualDigest(cheon.actual);
  assert.equal(a.waste_increase_pct, 44);
  assert.equal(a.direct_manwon, 8449);
  assert.equal(a.direct_won_per_waste_t, Math.round(84487460 / 792.08));
  assert.equal(a.disposal_included, false);
  const records = actualRecords(db);
  assert.ok(records.length >= 1 && records.every(r => r.actual));
  const near = similarCases({ structure: "other", floors: 2, area_m2: 130, height_m: 7, site: "unknown" }, db, 3);
  assert.ok(near.find(c => c.id === "cheonmasan")?.actual);
  assert.equal(actualDigest(null), null);
});

test("해체계획서 재판독 값(계획 공법·석면·대지 여건)이 유사 사례와 체크리스트에 들어간다", async () => {
  const { similarCases, checklist } = await import("../assets/js/ai-agent.js");
  const db = JSON.parse(readFileSync(new URL("../assets/data/plan-validation.json", import.meta.url), "utf8")).cases;
  assert.ok(db.every(c => c.site && c.site !== "unknown"), "모든 사례의 대지 여건이 채워져 있다");
  assert.ok(db.every(c => Array.isArray(c.methods) && c.methods.length && c.plan_pages));
  const near = similarCases({ structure: "rc", floors: 4, area_m2: 1000, height_m: 16, site: "tight" }, db, 3);
  const nonhyeon = near.find(c => c.id === "nonhyeon-124-1");
  assert.ok(nonhyeon && nonhyeon.methods.includes("압쇄") && nonhyeon.asbestos === "불검출" && nonhyeon.waste_plan_t["폐콘크리트"] === 1200);
  const similar = [{ name: "가", asbestos: "검출" }, { name: "나", asbestos: "불검출" }];
  const items = checklist({ q: { structure: "rc", floors: 4, area_m2: 1000, height: 16, asbestosStatus: "unknown" }, plans: null, similar });
  const asb = items.find(i => i.title === "석면 조사 결과 확인");
  assert.equal(asb.status, "warn");
  assert.match(asb.detail, /2건 중 1건/);
});
