import { FLOOR_STRUCT_METHODS, PLAN_GROUPS, costScenario } from "./scenario.js?v=ifc-assigned-input-20261207";

const STRUCTURE_GROUPS = new Map([
  ["wall", "wall"], ["slab", "slab"], ["roof", "slab"],
  ["beam", "frame"], ["column", "frame"],
]);
const ASSIGNABLE_CATEGORIES = new Set([...STRUCTURE_GROUPS.keys(), "footing", "stair", "plate"]);

export function assignedStructureGroup(element) {
  return STRUCTURE_GROUPS.get(element.category) ?? null;
}

export function assignedElementMethod(element, plan) {
  const method = plan?.structureByElement?.[element.expressID];
  return element.removeInPlan !== false && ASSIGNABLE_CATEGORIES.has(element.category) && FLOOR_STRUCT_METHODS.includes(method) ? method : null;
}

function concreteTons(element) {
  return element.parts.reduce((sum, part) => {
    return part.stream === "concrete" && Number.isFinite(part.tons) && part.tons > 0 ? sum + part.tons : sum;
  }, 0);
}

function structuralChoice(element, plan, group) {
  const assigned = assignedElementMethod(element, plan);
  if (assigned) return assigned;
  const floor = Number.isInteger(element.storeyIndex) && element.storeyIndex > 0 ? element.storeyIndex : "unassigned";
  const keys = group === "frame" ? [`${element.category}:${floor}`, `${group}:${floor}`] : [`${group}:${floor}`];
  const floorMethod = keys.map(key => plan.structureBySegment?.[key]).find(method => FLOOR_STRUCT_METHODS.includes(method));
  const groupMethod = plan.structure?.[group];
  return floorMethod ?? (FLOOR_STRUCT_METHODS.includes(groupMethod) ? groupMethod : "crush");
}

export function priceAssignedPlan(q, p, classified, plan) {
  const groups = new Map();
  const labels = new Map((q.structureSegments ?? []).map(segment => [segment.key, segment.label]));
  let totalConcrete = 0;
  let pricedElements = 0;
  let unpricedElements = 0;

  for (const element of classified) {
    if (element.stream === "excluded" || element.removeInPlan === false) continue;
    const tons = concreteTons(element);
    totalConcrete += tons;
    const group = assignedStructureGroup(element);
    if (!group || !(tons > 0)) {
      const assigned = assignedElementMethod(element, plan);
      if (assigned && assigned !== "crush") unpricedElements++;
      continue;
    }

    const method = structuralChoice(element, plan, group);
    if (method === "crush") continue;
    pricedElements++;
    const floor = Number.isInteger(element.storeyIndex) && element.storeyIndex > 0 ? element.storeyIndex : "unassigned";
    const floorKey = `${group}:${floor}`;
    const segmentKey = group === "frame" ? `${element.category}:${floor}` : floorKey;
    const key = `${segmentKey}:${method}`;
    const segment = groups.get(key) ?? { key, group, method, label: labels.get(segmentKey) ?? labels.get(floorKey), tons: 0 };
    segment.tons += tons;
    groups.set(key, segment);
  }

  // 기준 범위의 전체 콘크리트를 분모로 두어 압쇄나 기타 콘크리트의 물량이 다른 공법으로 넘어가지 않게 한다.
  const concreteBasis = Math.max(q.t?.concrete ?? 0, totalConcrete);
  const segments = [...groups.values()];
  const structureSegments = segments.map(({ key, group, label, tons }) => ({ key, group, label, share: tons / concreteBasis }));
  const structureBySegment = Object.fromEntries(segments.map(({ key, method }) => [key, method]));
  const changed = pricedElements > 0 || unpricedElements > 0 || PLAN_GROUPS.some(({ key }) => plan[key]);
  const result = costScenario({ ...q, structureSegments, plan: { ...plan, structure: {}, structureBySegment } }, p,
    changed ? "selective" : "crush");
  return { ...result, plan, assignedStructure: { pricedElements, unpricedElements } };
}
