import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { normalizePlan, parseJsonText, readDrawings, layoutSvg } from "../assets/js/drawing-ai.js";
import { planToIfc } from "../assets/js/plan.js?v=ifc-assigned-input-20261207";

const example = JSON.parse(readFileSync(new URL("../assets/data/plans/example.json", import.meta.url)));

test("도면 판독: 올바른 계획서는 그대로 통과하고 IFC를 만들 수 있다", () => {
  const r = normalizePlan(structuredClone(example), { fileName: "예시.pdf" });
  assert.equal(r.plan.levels.length, 4);
  assert.equal(r.warnings.length, 0);
  assert.ok(r.volumes.structure > 0 && r.kinds.column > 0);
  assert.match(planToIfc(r.plan), /IFCCOLUMN/);
  assert.match(layoutSvg(r.plan, "typical"), /<svg/);
});

test("도면 판독: 기운 보는 축에 맞추고, 사선·단면 없는 부재·잘못된 층은 뺀다", () => {
  const raw = structuredClone(example);
  raw.layouts.typical.beams.push({ s: "G1", x1: 0, y1: 0, x2: 6000, y2: 200 }, { s: "G1", x1: 0, y1: 0, x2: 6000, y2: 6000 }, { s: "ZZ", x1: 0, y1: 0, x2: 10, y2: 0 });
  raw.levels.push({ name: "9F", elevation: "x", layout: "typical" }, { name: "PH", elevation: 99999, layout: "nope" });
  raw.sections.C1.b = "500";
  const r = normalizePlan(raw);
  const beams = r.plan.layouts.typical.beams;
  assert.ok(beams.every(o => o.x1 === o.x2 || o.y1 === o.y2));
  assert.equal(beams.length, example.layouts.typical.beams.length + 1);
  assert.equal(r.plan.levels.length, 4);
  assert.equal(r.plan.sections.C1.b, 500);
  assert.ok(r.warnings.some(w => w.includes("축에 맞췄")) && r.warnings.some(w => w.includes("사선")));
});

test("도면 판독: 층이 없으면 오류, 코드 블록 JSON도 읽는다", () => {
  assert.throws(() => normalizePlan({ sections: {}, levels: [], layouts: {} }), /층과 배치/);
  assert.deepEqual(parseJsonText('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJsonText('결과입니다 {"a":2} 끝'), { a: 2 });
});

test("도면 판독: Gemini 요청에 이미지와 JSON 응답 형식을 보낸다", async () => {
  let body;
  const fetchImpl = async (url, init) => { body = JSON.parse(init.body); return { ok: true, json: async () => ({
    candidates: [{ content: { parts: [{ text: JSON.stringify(example) }] } }], usageMetadata: { promptTokenCount: 3000, candidatesTokenCount: 1500, totalTokenCount: 4500 } }) }; };
  const r = await readDrawings({ endpoint: "x", images: ["data:image/jpeg;base64,AAAA", "data:image/jpeg;base64,BBBB"], fileName: "a.pdf", fetchImpl });
  assert.equal(body.provider, "gemini");
  assert.equal(body.generationConfig.responseMimeType, "application/json");
  const images = body.contents[0].parts.filter(p => p.inlineData);
  assert.deepEqual(images.map(p => p.inlineData.data), ["AAAA", "BBBB"]);
  assert.equal(r.usage.total, 4500);
  assert.equal(r.plan.source.document, "a.pdf");
});

test("도면 판독: 서버가 붐비면 기다렸다 다시 보내고, Claude 형식도 지원한다", async () => {
  let calls = 0;
  const retries = [];
  const fetchImpl = async () => {
    calls++;
    if (calls === 1) return { ok: false, status: 503, json: async () => ({ error: { message: "This model is currently experiencing high demand." } }) };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(example) }] } }] }) };
  };
  const r = await readDrawings({ endpoint: "x", images: ["data:image/jpeg;base64,AAAA"], fetchImpl, retryDelays: [1, 1], onRetry: n => retries.push(n) });
  assert.equal(calls, 2); assert.deepEqual(retries, [1]); assert.ok(r.plan.levels.length);
  const always = async () => ({ ok: false, status: 503, json: async () => ({ error: { message: "high demand" } }) });
  await assert.rejects(readDrawings({ endpoint: "x", images: [], fetchImpl: always, retryDelays: [1] }), e => e.busy === true);

  let body;
  const claude = async (url, init) => { body = JSON.parse(init.body); return { ok: true, json: async () => ({
    content: [{ type: "text", text: "```json\n" + JSON.stringify(example) + "\n```" }], usage: { input_tokens: 4000, output_tokens: 2000 } }) }; };
  const c = await readDrawings({ endpoint: "x", images: ["data:image/jpeg;base64,BBBB"], provider: "claude", fetchImpl: claude });
  assert.equal(body.provider, "claude");
  assert.equal(body.messages[0].content.find(b => b.type === "image").source.data, "BBBB");
  assert.equal(c.usage.total, 6000);
  assert.match(c.plan.source.note, /Claude/);
});
