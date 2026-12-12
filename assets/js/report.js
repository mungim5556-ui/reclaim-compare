// 보고서 인쇄 · PDF: Revit의 RC-01~03(경제성·부재별 결과), RC-04(부재별 해체 공법 3D),
// RC-05~(층별 공법 평면도) 시트와 같은 구성을 A1 종이로 만든다.
// DOM을 쓰지 않는 순수 함수만 둔다 (HTML 문자열을 만든다).

import { formatCostDifference } from "./charts.js?v=plan-combo-20261203";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const won = (n) => `${Math.round(Number(n) || 0).toLocaleString("ko-KR")}원`;
const tons = (n) => (Number(n) || 0).toFixed(3);

export const SHEET = {
  // 종이 (mm). RC-01은 세로, RC-02·03은 가로 A1
  portrait: { width: 594, height: 841 },
  landscape: { width: 841, height: 594 },
  margin: 12,          // 종이 가장자리 → 테두리
  band: 70,            // 하단 표제란 높이
};
export const MAX_COLUMNS = 4;
export const ROWS_PER_COLUMN = 90;   // Revit에서 한 열 높이(약 41cm)에 해당하는 행 수

// 표 행 수 → 세로 열 수 (1~4). 같은 열은 위아래로 나누지 않는다.
export const columnCount = (rows) => Math.max(1, Math.min(MAX_COLUMNS, Math.ceil(rows / ROWS_PER_COLUMN)));

// 행을 열마다 고르게 나눈다 (앞 열부터 채움).
export function splitColumns(rows, columns) {
  const per = Math.ceil(rows.length / columns) || 0;
  return Array.from({ length: columns }, (_, i) => rows.slice(i * per, (i + 1) * per));
}

// 열 하나의 높이에 맞춰 글자 크기(mm)를 정한다. Revit 일람표 본문 크기(약 2.5mm)를 넘지 않는다.
export function rowSize(rowsPerColumn, availableHeight) {
  const row = Math.min(4.2, availableHeight / Math.max(1, rowsPerColumn + 2));
  return { row, font: Math.max(1.2, Math.min(2.5, row * 0.62)) };
}

export function kstStamp(date = new Date()) {
  const k = new Date(date.getTime() + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}:${p(k.getUTCSeconds())}`;
}

const projectName = (source) => String(source || "").replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "") || "ReClaim 모델";

function titleBlock({ number, heading, source, url, logo, stamp }) {
  return `<div class="rp-band">
    <div class="rp-cell rp-logo"><img src="${esc(logo)}" alt=""><span class="rp-url">${esc(url)}</span></div>
    <div class="rp-cell rp-project"><span class="rp-label">프로젝트 이름</span><strong class="rp-name">${esc(projectName(source))}</strong></div>
    <div class="rp-cell rp-meta">
      <strong class="rp-heading">${esc(heading)}</strong>
      <span class="rp-line">생성 일시 (KST)&nbsp;&nbsp;${esc(stamp)}</span>
      <span class="rp-line">소유자</span>
    </div>
    <div class="rp-cell rp-number">${esc(number)}</div>
  </div>`;
}

const methodLabel = { selective: "전면 분별", crush: "일괄 압쇄", tie: "동일" };

export function scheduleBasisLabel(schedule) {
  if (schedule.sources?.total === "research") return `연면적 공기 조사식 · ${schedule.research?.method === "blast" ? "발파" : "압쇄"}`;
  return ({ input: "입력 공정표", "crush-reference": "압쇄 공정표에서 추정", estimate: "기본 산식", excluded: "공기 미산정" })[schedule.sources?.total] ?? "기본 산식";
}

export function steelScheduleBasis(comparison) {
  const modes = [["crush", "압쇄"], ["selective", "분별"]];
  const durationByMode = Object.fromEntries(modes.map(([mode]) => {
    const { schedule } = comparison[mode];
    const source = schedule.sources.total;
    const structureSource = schedule.sources.structure;
    const durationExcluded = source === "excluded" || (source === "estimate" && structureSource === "estimate") ? true : null;
    const structureLabels = { input: " · 입력 구조체 작업일 적용", "crush-reference": " · 압쇄 구조체 작업일 참조" };
    const structureBasis = source === "estimate" ? structureLabels[structureSource] ?? "" : "";
    const status = durationExcluded ? "철골 공기 미반영" : "철골 공기 포함 여부 확인 필요";
    return [mode, { source, structure_source: structureSource, duration_excluded: durationExcluded,
      label: `${scheduleBasisLabel(schedule)}${structureBasis} · ${status}` }];
  }));
  return {
    duration_by_mode: durationByMode,
    duration_excluded: modes.some(([mode]) => durationByMode[mode].duration_excluded === true) ? true : null,
    duration_label: modes.map(([mode, name]) => `${name} ${durationByMode[mode].label}`).join(" / "),
  };
}

function comparisonReview(summary) {
  if (Array.isArray(summary.comparison_review)) return summary.comparison_review;
  const review = [];
  if (summary.unpriced_concrete_cut?.length) review.push("콘크리트 절단·인양 견적 미입력");
  if (Object.values(summary.unpriced_disposal ?? {}).some(items => items?.length)) review.push("일부 품목의 처리 견적 미입력");
  if (summary.steel_dismantling?.applied?.excluded) review.push("철골 절단·인양비 미산정");
  if (summary.transport_input && Object.values(summary.transport_input).some(value => value == null)) review.push("운반비 비교 제외");
  if (Object.values(summary.finish_takeoff ?? {}).some(item => item.unverified)) review.push("미확인 마감재 물량");
  if (summary.plan_waste_reference) review.push("계획서의 폐기물 물량과 별도 공종 검토 필요");
  if (summary.plan_example?.asbestos_cost_excluded) review.push("석면 해체·처리비 별도");
  return review;
}

function rc01(ctx) {
  const s = ctx.summary;
  const area = s.area_m2 ? `${Number(s.area_m2).toLocaleString("ko-KR", { maximumFractionDigits: 1 })} m²` : "미입력";
  const review = comparisonReview(s);
  const conditional = Boolean(s.basis || review.length);
  const result = methodLabel[s.included_cost_result ?? s.recommended];
  const includedHeading = conditional ? "포함 비용 소계" : "순비용 비교";
  const assigned = s.ifc_method_input;
  const rows = [
    [assigned?.baseline_label ?? "일괄 압쇄", won(s.crush_total_won), true],
    [assigned?.selected_label ?? "전면 분별", won(s.selective_total_won), true],
    [assigned ? "선택 조합과 기준안의 차이" : "차액 (분별 − 압쇄)", formatCostDifference(s.delta_won, true), true],
    [assigned ? "설정 범위에서 선택 조합의 순비용이 낮은 시행 비율" : "설정 범위에서 분별 순비용이 낮은 시행 비율", s.p_selective_cheaper == null ? "미산정" : `${(Number(s.p_selective_cheaper) * 100).toFixed(1)}%`, false],
    ...(conditional && result ? [["포함 비용 비교", result === "동일" ? result : result + " 낮음", false]] : []),
    ["공법 권장", (conditional ? null : methodLabel[s.recommended]) ?? "판정 보류", false],
  ];
  return `<section class="rp-sheet rp-portrait">
    <div class="rp-frame">
      <div class="rp-body rp-01">
        <div class="rp-box rp-title"><h1>RC-01&nbsp;&nbsp;해체 공법 경제성 비교</h1><p>${esc(s.source === "area" ? "면적 원단위 계산" : s.source)}&nbsp;&nbsp;·&nbsp;&nbsp;연면적 ${esc(area)}</p></div>
        <div class="rp-box"><h2>${includedHeading}</h2>
          <table class="rp-compare"><thead><tr><th>항목</th><th>결과</th></tr></thead><tbody>
          ${rows.map(([label, value, amount]) => `<tr><td>${esc(label)}</td><td class="${amount ? "rp-amount" : ""}">${esc(value)}</td></tr>`).join("")}
          </tbody></table>
          ${s.comparison_scope ? `<p class="rp-note"><strong>해체 범위</strong> · ${esc(s.comparison_scope)}</p>` : ""}
          ${s.schedule_basis?.label ? `<p class="rp-note"><strong>공기 근거</strong> · ${esc(s.schedule_basis.label)}</p>` : ""}
          ${s.steel_dismantling?.duration_label ? `<p class="rp-note"><strong>철골 절단·인양 공기</strong> · ${esc(s.steel_dismantling.duration_label)}</p>` : ""}
          ${review.length ? `<p class="rp-note"><strong>판정에 필요한 확인 사항</strong></p>
            <ul class="rp-review">${review.map(item => `<li>${esc(item)}</li>`).join("")}</ul>`
            : conditional ? '<p class="rp-note">표시된 비용은 입력 조건으로 비교한 소계입니다.</p>' : ""}
          <p class="rp-note">${ctx.elements.length ? `부재 ${ctx.elements.length.toLocaleString("ko-KR")}개 집계 · 부재별 결과는 RC-02 및 RC-03 참조` : "면적 원단위 계산 · 부재별 결과 없음"}</p>
        </div>
        <div class="rp-box rp-figure"><h2>해체 대상 3D</h2>
          ${ctx.modelPng ? `<img src="${ctx.modelPng}" alt="해체 대상 3D">${assigned ? '<p class="rp-legend">선택 조합의 부재별 적용 공법을 색으로 표시했습니다.</p>' : '<p class="rp-legend"><i style="background:#1baf7a"></i>분별해체 대상 <i style="background:#9c9084"></i>구조체와 함께 압쇄</p>'}` : `<p class="rp-empty">IFC 모델이 없어 3D 그림을 넣지 않았습니다.</p>`}
        </div>
        <div class="rp-box rp-figure"><h2>공법별 비용 구성</h2>
          ${ctx.chartPng ? `<img src="data:image/png;base64,${ctx.chartPng}" alt="공법별 비용 구성">` : `<p class="rp-empty">비용 그래프를 만들지 못했습니다.</p>`}
        </div>
      </div>
      ${titleBlock({ ...ctx, source: ctx.summary.source, number: "RC-01", heading: "경제성 비교" })}
    </div>
  </section>`;
}

function methodSheet(ctx, { number, name, heading, rows, costs, net, scope, fields, unattributed }) {
  const page = SHEET.landscape;
  const columns = columnCount(rows.length);
  const parts = splitColumns(rows, columns);
  // 테두리 안 높이 − 표제란 − 머리 칸(약 72mm) − 합계 칸(14mm) − 여백
  const available = page.height - 2 * SHEET.margin - SHEET.band - 72 - 14 - 16;
  const size = rowSize(parts[0]?.length ?? 0, available);
  const total = fields.reduce((sum, field) => sum + field[3], 0);
  const cols = `<colgroup>${fields.map((field) => `<col style="width:${(field[3] / total * 100).toFixed(2)}%">`).join("")}</colgroup>`;
  const conditional = Boolean(ctx.summary.basis || comparisonReview(ctx.summary).length);
  const table = (part) => `<table class="rp-schedule">${cols}<thead>
      <tr><th colspan="${fields.length}" class="rp-schedule-title">${esc(name)}</th></tr>
      <tr>${fields.map(([label, , right]) => `<th${right ? ' class="r"' : ""}>${label}</th>`).join("")}</tr>
    </thead><tbody>${part.map((r) => `<tr>${fields.map(([, key, right]) => `<td${right ? ' class="r"' : ""}>${esc(r[key])}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  return `<section class="rp-sheet rp-landscape">
    <div class="rp-frame">
      <div class="rp-body rp-method">
        <table class="rp-grid">
          <tr><td colspan="2" class="rp-sheet-title">${esc(name)}</td></tr>
          <tr><td class="rp-k">대상 IFC</td><td>${esc(ctx.summary.source)}</td></tr>
          <tr><td class="rp-k">건물 전체 처리비</td><td class="rp-k">건물 전체 매각수익</td></tr>
          <tr><td class="rp-big">${costs ? won(costs.disposal) : "자료 없음"}</td><td class="rp-big">${costs ? won(costs.revenue) : "자료 없음"}</td></tr>
          <tr><td colspan="2">${ctx.summary.comparison_scope ? `<strong>해체 범위</strong> · ${esc(ctx.summary.comparison_scope)}<br>` : ""}${esc(scope)}</td></tr>
        </table>
        <div class="rp-columns" style="--rp-cols:${columns};--rp-row:${size.row.toFixed(2)}mm;--rp-font:${size.font.toFixed(2)}mm">
          ${parts.map(table).join("")}
        </div>
        <table class="rp-grid rp-total">
          ${unattributed ? `<tr><td class="rp-k">부재 미귀속 처리비 · 매각수익<br><span class="rp-hint">원단위 보충·수동 보정 등 부재에 연결할 수 없는 금액. 부재별 소계 + 미귀속 = 건물 전체</span></td><td>처리비 ${won(unattributed.disposal)} · 매각수익 ${won(unattributed.revenue)}</td></tr>` : ""}
          <tr><td class="rp-k">${conditional ? "포함 범위의 순비용 소계 · RC-01 확인 사항 참조" : "건물 전체 순비용"}</td><td class="rp-big">${won(net)}</td></tr>
        </table>
      </div>
      ${titleBlock({ ...ctx, source: ctx.summary.source, number, heading })}
    </div>
  </section>`;
}

// Revit write_results.py의 floor_sheet_label과 같은 규칙: 층 이름 → 도면 약어 (1F, B1, RF, GL).
export function floorSheetLabel(name) {
  const raw = String(name ?? "").trim();
  const token = raw.replace(/[\s._/-]+/g, "").toUpperCase();
  if (["RF", "ROOF", "ROOFLEVEL", "옥상", "옥상층", "지붕", "지붕층"].includes(token)) return "RF";
  if (["GL", "GROUND", "GROUNDLEVEL", "지면", "지표면", "지반", "지반면"].includes(token)) return "GL";
  const basement = /^(?:B|BASEMENT|지하(?:층)?)0*([1-9][0-9]*)(?:F|층)?$/.exec(token);
  if (basement) return `B${basement[1]}`;
  const floor = /^(?:LEVEL|LVL|FLOOR|FL|F|지상(?:층)?)?0*([1-9][0-9]*)(?:FL|F|층)?$/.exec(token);
  return floor ? `${floor[1]}F` : raw;
}

// RC-05부터 층마다 한 장. 같은 약어가 겹치면 (2), (3)을 붙인다 (Revit과 같은 규칙).
export function floorSheets(floors, start = 5) {
  const seen = new Map();
  return floors.map((floor, i) => {
    const label = floorSheetLabel(floor.name);
    const n = (seen.get(label) ?? 0) + 1;
    seen.set(label, n);
    return { ...floor, number: `RC-${String(start + i).padStart(2, "0")}`, sheetName: `평면도_${n === 1 ? label : `${label} (${n})`}` };
  });
}

function legendTable(methods, { share = true } = {}) {
  const totalTons = methods.reduce((sum, m) => sum + (Number(m.tons) || 0), 0);
  return `<table class="rp-legend-table"><thead><tr><th>색</th><th>해체 공법</th><th class="r">부재 수</th><th class="r">중량(t)</th>${share ? '<th class="r">중량 비율</th>' : ""}</tr></thead><tbody>
    ${methods.map((m) => `<tr><td><i style="background:${esc(m.color)}"></i></td><td>${esc(m.label)}</td><td class="r">${(m.count ?? 0).toLocaleString("ko-KR")}</td><td class="r">${(Number(m.tons) || 0).toLocaleString("ko-KR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}</td>${share ? `<td class="r">${totalTons ? ((Number(m.tons) || 0) / totalTons * 100).toFixed(1) : "0.0"}%</td>` : ""}</tr>`).join("")}
    </tbody><tfoot><tr><td></td><td>합계</td><td class="r">${methods.reduce((sum, m) => sum + (m.count ?? 0), 0).toLocaleString("ko-KR")}</td><td class="r">${totalTons.toLocaleString("ko-KR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}</td>${share ? '<td class="r">100%</td>' : ""}</tr></tfoot></table>`;
}

// '내 선택 보고서 인쇄 · PDF'와 같은 결론 숫자와 부재 그룹별 적용 공법 표
function conclusionBlock(c) {
  if (!c) return "";
  return `<div class="rp-conclusion"><h3>부재별 해체 계획 · 분석 결론</h3>
    <div class="rp-metrics">${c.metrics.map(([label, value]) => `<div><small>${esc(label)}</small><b>${esc(value)}</b></div>`).join("")}</div>
    <p><b>${esc(c.label)} · ${esc(c.baseline)} 대비</b><br>${esc(c.line)}</p>
    <table class="rp-method-table"><thead><tr><th>부재 그룹</th><th>적용 공법</th></tr></thead><tbody>
      ${c.methods.map(([group, method]) => `<tr><th scope="row">${esc(group)}</th><td>${esc(method)}</td></tr>`).join("")}
    </tbody></table></div>`;
}

// RC-04: 공법 색 3D + 범례 (Revit RC-04와 같은 구성)
function rc04(ctx) {
  const pm = ctx.planMethods;
  return `<section class="rp-sheet rp-landscape">
    <div class="rp-frame">
      <div class="rp-body rp-plan">
        <div class="rp-plan-head"><h1>RC-04&nbsp;&nbsp;부재별 해체 공법</h1><p>${esc(pm.scenario)} 기준 · 대상 IFC ${esc(ctx.summary.source)}</p></div>
        <div class="rp-plan-main">
          <div class="rp-box rp-figure"><h2>부재별 해체 공법 3D</h2>
            ${pm.modelPng ? `<img src="${pm.modelPng}" alt="부재별 해체 공법 3D">` : '<p class="rp-empty">3D 그림을 만들지 못했습니다.</p>'}
          </div>
          <div class="rp-box rp-side"><h2>범례 · 건물 전체</h2>
            ${legendTable(pm.methods)}
            <p class="rp-note">색은 Revit RC-04 시트와 사이트 공법 지도와 같습니다. 층별 평면은 ${pm.floors.length ? `${esc(pm.floors[0].number)}${pm.floors.length > 1 ? `~${esc(pm.floors.at(-1).number)}` : ""}` : "다음 시트"}를 참조하세요.</p>
            ${conclusionBlock(pm.conclusion)}
          </div>
        </div>
      </div>
      ${titleBlock({ ...ctx, source: ctx.summary.source, number: "RC-04", heading: "부재별 해체 공법" })}
    </div>
  </section>`;
}

// RC-05~: 층별 공법 평면도
function floorSheet(ctx, floor) {
  return `<section class="rp-sheet rp-landscape">
    <div class="rp-frame">
      <div class="rp-body rp-plan">
        <div class="rp-plan-head"><h1>${esc(floor.number)}&nbsp;&nbsp;${esc(floor.sheetName)}</h1><p>${esc(floor.name)} · ${esc(ctx.planMethods.scenario)} 기준 부재별 해체 공법</p></div>
        <div class="rp-plan-main">
          <div class="rp-box rp-figure rp-floor"><h2>${esc(floor.name)} 평면</h2>${floor.svg || '<p class="rp-empty">이 층에 표시할 부재가 없습니다.</p>'}</div>
          <div class="rp-box rp-side"><h2>범례 · ${esc(floor.name)}</h2>
            ${legendTable(floor.methods)}
            <p class="rp-note">위에서 내려다본 평면입니다. 왼쪽 아래 막대는 축척입니다.</p>
          </div>
        </div>
      </div>
      ${titleBlock({ ...ctx, source: ctx.summary.source, number: floor.number, heading: floor.sheetName })}
    </div>
  </section>`;
}

const WASTE_ORDER = ["concrete", "masonry", "metal", "wood", "resin", "glass", "tile", "board", "panel", "mixed", "copper", "aluminum", "excluded"];

// Revit 일람표와 같이 성상 → 처리 방식 순으로 정렬한다. 금액이 없으면 '미산정'으로 표시한다.
export function scheduleRows(elements) {
  const order = (stream) => { const i = WASTE_ORDER.indexOf(stream); return i < 0 ? WASTE_ORDER.length : i; };
  const amount = (v) => (v == null || Number.isNaN(Number(v)) ? "미산정" : Math.round(v).toLocaleString("ko-KR"));
  return elements
    .filter((r) => r.category !== "adjustment")
    .map((r) => ({ ...r, tonsText: tons(r.tons), disposalText: amount(r.disposal), revenueText: amount(r.revenue) }))
    .sort((a, b) => order(a.stream) - order(b.stream) || String(a.method).localeCompare(String(b.method), "ko")
      || String(a.typeName).localeCompare(String(b.typeName), "ko"));
}

// ctx: { summary, elements / crushElements:[{category,categoryLabel,typeName,stream,streamLabel,method,tons,disposal,revenue}],
//        unattributed:{selective:{disposal,revenue},crush:{...}},
//        costs:{selective:{disposal,revenue},crush:{...}}, chartPng, modelPng, logo, url, stamp,
//        planMethods:{scenario, methods:[{key,label,color,count,tons}], modelPng, floors:floorSheets([{name, svg, methods}])} }
export function reportHtml(ctx) {
  const sheets = [rc01(ctx)];
  if (ctx.elements.length) {
    const assigned = ctx.summary.ifc_method_input;
    const selected = assigned?.selected_label ?? "전면 분별";
    const baseline = assigned?.baseline_label ?? "일괄 압쇄";
    const label = (rows) => rows.map((r) => ({ ...r, waste: r.streamLabel ?? r.stream }));
        // [제목, 값, 오른쪽 정렬, Revit 열 너비 비율]
    const fields = [["범주", "categoryLabel", false, 13], ["패밀리 및 유형", "typeName", false, 32], ["폐기물 성상", "waste", false, 14],
      ["부재 처리 방식", "method", false, 15], ["중량(t)", "tonsText", true, 13],
      ["처리비(원)", "disposalText", true, 16], ["매각수익(원)", "revenueText", true, 16]];
    sheets.push(methodSheet(ctx, {
      number: "RC-02", name: `${selected} · 부재별 해체 결과`, heading: selected,
      rows: label(scheduleRows(ctx.elements)), costs: ctx.costs?.selective, net: ctx.summary.selective_total_won,
      scope: assigned ? "선택 조합의 부재별 공법과 자재 처리·매각 결과를 표시합니다." : "전면 분별 시나리오에서도 콘크리트 구조체 등은 압쇄 처리할 수 있습니다.",
      fields, unattributed: ctx.unattributed?.selective,
    }));
    sheets.push(methodSheet(ctx, {
      number: "RC-03", name: `${baseline} · 부재별 처리 및 중량`, heading: baseline,
      rows: label(scheduleRows(ctx.crushElements ?? [])), costs: ctx.costs?.crush, net: ctx.summary.crush_total_won,
      scope: assigned?.materials_only ? "기준안의 자재 처리비와 매각수익을 표시합니다." : "일괄 압쇄의 마감재 처리비에는 입력 조건에 따른 선철거와 반출 경로를 반영합니다.",
      fields, unattributed: ctx.unattributed?.crush,
    }));
  }
  if (ctx.planMethods?.methods?.length) {
    sheets.push(rc04(ctx));
    for (const floor of ctx.planMethods.floors) sheets.push(floorSheet(ctx, floor));
  }
  return sheets.join("");
}

// 브라우저에서 실제 높이를 재서, 표가 칸을 넘치면 행 높이와 글자를 줄인다.
export function fitSchedules(root) {
  // RC-04 오른쪽 칸: 결론 표가 넘치면 표 글자와 행 높이를 줄인다.
  for (const side of root.querySelectorAll(".rp-side")) {
    const box = side.querySelector(".rp-conclusion");
    if (!box) continue;
    for (let i = 0; i < 6; i++) {
      const over = side.scrollHeight - side.clientHeight;
      if (!(over > 1) || !box.offsetHeight) break;
      const scale = Math.max(0.5, (box.offsetHeight - over) / box.offsetHeight) * 0.98;
      const value = parseFloat(box.style.getPropertyValue("--rp-cfont")) || 4;
      box.style.setProperty("--rp-cfont", `${(value * scale).toFixed(3)}mm`);
    }
  }
  for (const box of root.querySelectorAll(".rp-columns")) {
    for (let i = 0; i < 4; i++) {
      const tallest = Math.max(...[...box.querySelectorAll(".rp-schedule")].map((t) => t.offsetHeight));
      const room = box.clientHeight;
      if (!(tallest > room) || !room) break;
      const scale = (room / tallest) * 0.98;
      for (const name of ["--rp-row", "--rp-font"]) {
        const value = parseFloat(box.style.getPropertyValue(name));
        box.style.setProperty(name, `${(value * scale).toFixed(3)}mm`);
      }
    }
  }
}
