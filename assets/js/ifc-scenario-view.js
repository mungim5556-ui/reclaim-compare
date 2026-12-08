import { CATEGORY_LABEL } from "./classify.js?v=ifc-assigned-input-20261207";
import { num } from "./charts.js?v=reclaim-workspace-20261203";
import { floorPlanSvg, mapLevels, MAP_COLOR, MAP_LABEL, planBounds } from "./method-map.js?v=ifc-assigned-input-20261207";

const METHODS = ["crush", "cut", "mech"];
const SCOPE_LABEL = { above: "지상부", below: "지하부", full: "기초·지하부 포함", partial: "부분해체 모델 참고", unknown: "모델 참고" };
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const floorKey = (el, storeys) => storeys[el.storeyIndex - 1] ? String(el.storeyIndex) : "unassigned";
const weight = el => Number.isFinite(el.tons) && el.tons > 0 ? el.tons : null;

export function ifcScenarioView(model, classified, { fileName, floor = "", method = "", assignments = model.scenario.assignments, editable = false } = {}) {
  const { scenario, storeys, meshes } = model;
  const assigned = classified.filter(el => METHODS.includes(assignments[el.expressID]));
  const methodById = new Map(assigned.map(el => [el.expressID, assignments[el.expressID]]));
  const groups = Object.fromEntries(METHODS.map(key => [key, { count: 0, tons: 0, quantifiedCount: 0 }]));
  for (const el of assigned) {
    const group = groups[methodById.get(el.expressID)];
    const mass = weight(el);
    group.count++;
    if (mass != null) {
      group.tons += mass;
      group.quantifiedCount++;
    }
  }

  const levels = mapLevels(assigned, storeys);
  if (assigned.some(el => floorKey(el, storeys) === "unassigned")) levels.push({ key: "unassigned", label: "층 미지정" });
  const level = levels.find(item => item.key === floor) ?? levels[0];
  const onFloor = level ? assigned.filter(el => floorKey(el, storeys) === level.key) : [];
  const selectedMethod = METHODS.includes(method) ? method : "";
  const visible = onFloor.filter(el => !selectedMethod || methodById.get(el.expressID) === selectedMethod);
  const bounds = planBounds(meshes, new Set(onFloor.map(el => el.expressID)));
  const plan = level && floorPlanSvg({
    meshes, classified: visible.map(el => ({ ...el, storeyIndex: level.key })), floorKey: level.key, methods: methodById, bounds,
    title: el => `${CATEGORY_LABEL[el.category] ?? el.category} #${el.expressID}`,
  });
  const label = el => CATEGORY_LABEL[el.category] ?? el.category;
  return `<section id="ifc-scenario" class="ifc-scenario" aria-labelledby="ifc-scenario-title">
    <div class="workspace-heading compare-toolbar"><div><h1 id="ifc-scenario-title">층별 공법 배치</h1><p>${esc(fileName)}</p></div>
      <button type="button" class="btn btn-primary" data-tab="compare" data-result-focus="manual">내가 고른 기법 결과 보기 ↗</button></div>
    <section class="card ifc-result-status"><h2>공법별 부재 배치</h2>
      <p>IFC 공법 입력 · ${esc(SCOPE_LABEL[scenario.scope])} · 공법을 지정한 부재 ${num(assigned.length)}개</p>
      <dl class="ifc-result-metrics">${METHODS.map(key => `<div>
        <dt><i class="scenario-method-dot" style="background:${MAP_COLOR[key]}" aria-hidden="true"></i>${MAP_LABEL[key]}</dt>
        <dd>${num(groups[key].count)} <small>개</small></dd>
        ${groups[key].quantifiedCount ? `<span class="caption muted">산정 중량 ${num(groups[key].tons, 2)}t</span>` : ""}
      </div>`).join("")}</dl>
    </section>
    ${level ? `<section class="card" aria-labelledby="ifc-scenario-layout-title">
      <h2 id="ifc-scenario-layout-title">평면도와 부재 목록</h2>
      <div class="row scenario-filters">
        <label>층 <select id="scenario-floor" class="select">${levels.map(({ key, label }) =>
          `<option value="${key}" ${key === level.key ? "selected" : ""}>${esc(label)}${levels.filter(l => l.label === label).length > 1 ? ` (IFC 레벨 ${key})` : ""}</option>`).join("")}</select></label>
        <label>공법 <select id="scenario-method" class="select"><option value="">모든 공법</option>${METHODS.map(key =>
          `<option value="${key}" ${key === selectedMethod ? "selected" : ""}>${MAP_LABEL[key]}</option>`).join("")}</select></label>
      </div>
      <div class="scenario-workbench">
        <figure class="scenario-plan" aria-label="${esc(level.label)} 평면 공법 배치">${plan?.count ? plan.svg : '<p class="muted">선택한 부재의 평면 형상을 표시할 수 없습니다.</p>'}</figure>
        <div class="table-wrap" tabindex="0" role="region" aria-label="층별 부재 공법 목록">
          <table class="tbl"><thead><tr><th scope="col">IFC 부재</th><th scope="col">종류</th><th scope="col">적용 공법</th><th scope="col" class="r">중량 (t)</th></tr></thead>
          <tbody>${visible.length ? visible.map(el => {
            const key = methodById.get(el.expressID);
            const name = el.tag || el.name;
            const mass = weight(el);
            return `<tr data-ifc-element="${el.expressID}" data-scenario-method="${key}">
              <th scope="row">#${el.expressID}${name ? `<small>${esc(name)}</small>` : ""}</th><td>${esc(label(el))}</td>
              <td><i class="scenario-method-dot" style="background:${MAP_COLOR[key]}" aria-hidden="true"></i>${editable
                ? `<select class="select sm" aria-label="부재 #${el.expressID} 공법" data-assigned-element="${el.expressID}">${METHODS.map(methodKey => `<option value="${methodKey}" ${methodKey === key ? "selected" : ""}>${MAP_LABEL[methodKey]}</option>`).join("")}</select>`
                : MAP_LABEL[key]}</td>
              <td class="r">${mass == null ? "미산정" : num(mass, 2)}</td>
            </tr>`;
          }).join("") : '<tr><td colspan="4">선택한 층에 이 공법의 지정 부재가 없습니다.</td></tr>'}</tbody></table>
        </div>
      </div>
    </section>` : '<section class="card"><p>선택한 모델 범위에서 공법이 지정된 부재를 찾지 못했습니다.</p></section>'}
  </section>`;
}
