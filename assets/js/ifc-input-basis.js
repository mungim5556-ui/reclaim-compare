const WORK_MODES = ["crush", "selective"];
const hasNonnegative = value => Number.isFinite(value) && value >= 0;
const hasWorkingDays = input => Number.isFinite(input?.totalDays) && input.totalDays > 0
  && Number.isFinite(input.structureDays) && input.structureDays > 0 && input.structureDays <= input.totalDays;

export function applyIfcInputBasis(q, { scenario, openSteelFrame = false, sourceLink } = {}) {
  if (!scenario) return null;

  const notes = ["IFC에 포함된 부재의 물량과 지정 공법을 적용합니다."];
  if (q.scope === "partial" || sourceLink?.restrictPartial) {
    notes.push("부분해체 계획과 IFC에 포함된 부재를 대조할 수 있도록 실제 대상 범위를 확인하세요.");
  }
  if (sourceLink?.planReference) {
    notes.push("계획서에 기록된 바닥 슬래브와 석면 공종의 별도 물량·견적을 확인하세요.");
  }
  if (q.basementIncluded) {
    if (WORK_MODES.some(mode => q.workSchedule?.[mode]?.totalDays == null)) {
      notes.push("지하부 작업일은 입력된 공정표 또는 IFC 물량과 기본 산식을 적용합니다.");
    }
    if (WORK_MODES.some(mode => q.workSchedule?.[mode]?.extraWorksCost == null)) {
      notes.push("흙막이·되메우기 등 지하부 별도 공종의 비용과 일정을 확인하세요.");
    }
  }
  if (sourceLink?.validationId === "seodaesin-474-47" && q.equipment !== "mixed") {
    notes.push("IFC 물량의 추정 공기에 기본 장비 산식을 적용합니다. 소형·대형 장비의 실제 운용은 가동시간과 단가를 입력해 반영할 수 있습니다.");
  }

  const steelCosts = hasNonnegative(q.cutCommon) || [q.cutCrush, q.cutSel].every(hasNonnegative);
  const steelDays = WORK_MODES.every(mode => hasWorkingDays(q.workSchedule?.[mode]));
  const materialsOnly = openSteelFrame && !(steelCosts && steelDays);
  if (openSteelFrame) {
    q.openSteelFrame = true;
    q.ifcSteelMaterialOnly = materialsOnly;
  }
  if (materialsOnly) {
    notes.push("개방형 철골은 자재 처리비·매각수익과 재활용 효과까지 산정했습니다. 전체 공사비와 공기는 양 공법의 철골 절단·인양 견적과 공정표를 입력하면 산정할 수 있습니다.");
  }

  return { materialsOnly, notes };
}
