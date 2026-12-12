import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { paramValues, planOptions } from "../assets/js/scenario.js";
import { areaJob } from "../assets/js/insight-data.js";
import { impactMetrics, carbonCause, impactLever, impactHeadline } from "../assets/js/impact-summary.js";

const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));
const p = paramValues(rates);
const q = areaJob(rates, { usage: "공동주택", area: 2400, floors: 5, site: "normal", labor: "quantity" }, p);
const plans = planOptions(q, p);
const near = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const find = label => plans.all.find(o => o.label === label);

test("세 지표는 일괄 압쇄 대비 차이다", () => {
  const o = find("내장 마감재·철근·강재·비철 분리 + 콘크리트 벽체 절단");
  const m = impactMetrics(plans.crush, o.result);
  near(m.residue.diff, -84.9, 0.1);
  near(m.residue.share, -84.9 / 491.5, 0.001);
  near(m.recovery.diffPp, 7.8, 0.1);
  near(m.carbon.change, plans.crush.carbon.net * -1 + o.result.carbon.net, 1e-9);
  near(m.cost, o.result.total - plans.crush.total, 1e-6);
});

test("구조체 절단 조합: 장비 배출이 다른 감축보다 크면 tradeoff, 레버는 구조체 압쇄안", () => {
  const o = find("내장 마감재·철근·강재·비철 분리 + 콘크리트 벽체 절단");
  const m = impactMetrics(plans.crush, o.result);
  const cause = carbonCause(m);
  assert.equal(cause.kind, "tradeoff");
  near(cause.method + cause.others, m.carbon.change, 1e-9);
  const lever = impactLever(o.plan, o.result, plans.all);
  assert.equal(lever.kind, "structure");
  assert.equal(lever.option.label, "내장 마감재·철근·강재·비철 분리");
});

test("금속만 분리한 조합: 원인은 재활용 이득, 레버는 내장 마감재 추가 분리", () => {
  const o = find("철근·강재·비철 분리");
  const cause = carbonCause(impactMetrics(plans.crush, o.result));
  assert.equal(cause.kind, "credit");
  const lever = impactLever(o.plan, o.result, plans.all);
  assert.equal(lever.kind, "finish");
  assert.equal(lever.option.label, "내장 마감재·철근·강재·비철 분리");
});

test("요약: 혼합폐기물 최대 감소, 회수율 최대 증가, 탄소 변화 범위", () => {
  const h = impactHeadline(plans.crush, plans.candidates);
  near(h.residue.diff, -84.9, 0.1);
  assert.ok(h.recovery.diffPp > 14);
  assert.ok(h.carbon.min < 0 && h.carbon.max > 0);
  assert.equal(impactHeadline(plans.crush, []), null);
});

import { carbonFrame, verdictLine } from "../assets/js/impact-summary.js";

test("탄소를 다섯 단위로 바꿔 말한다", () => {
  const o = find("내장 마감재·철근·강재·비철 분리 + 콘크리트 벽체 절단");
  const m = impactMetrics(plans.crush, o.result);
  const opts = { area: 2400, treePerYear: 0.0066, carPerYear: 2.4, fmt: (v, d) => v.toFixed(d) };
  assert.equal(carbonFrame(m, "pct", opts).value, `+${(m.carbon.change / m.carbon.baseEmitted * 100).toFixed(0)}% 증가`);
  assert.equal(carbonFrame(m, "t", opts).value, `+${m.carbon.change.toFixed(1)} t 증가`);
  assert.equal(carbonFrame(m, "m2", opts).value, `+${(m.carbon.change * 1000 / 2400).toFixed(1)} kg/㎡`);
  assert.equal(carbonFrame(m, "tree", opts).value, `소나무 ${(m.carbon.change / 0.0066).toFixed(0)}그루`);
  assert.equal(carbonFrame(m, "car", { ...opts, carPerYear: 0 }).value, `+${m.carbon.change.toFixed(1)} t 증가`);
  assert.equal(carbonFrame(impactMetrics(plans.crush, plans.crush), "pct", opts).direction, 0);
});

test("한 줄 결론", () => {
  const share = o => (o.result.total - plans.crush.total) / plans.crush.total;
  const cut = find("내장 마감재·철근·강재·비철 분리 + 콘크리트 벽체 절단");
  assert.equal(verdictLine(impactMetrics(plans.crush, cut.result), { costShare: share(cut) }), "폐기물은 크게 줄고, 탄소는 소폭 늘어요");
  const metal = find("철근·강재·비철 분리");
  assert.equal(verdictLine(impactMetrics(plans.crush, metal.result), { costShare: share(metal) }), "비용은 그대로, 탄소는 줄어요");
  const max = plans.candidates.reduce((a, b) => b.rate > a.rate ? b : a);
  assert.equal(verdictLine(impactMetrics(plans.crush, max.result), { costShare: share(max), bestRecovery: true }), "회수율은 최고, 대신 탄소와 비용이 커요");
  assert.equal(verdictLine(impactMetrics(plans.crush, plans.crush)), "일괄 압쇄와 거의 같아요");
});
