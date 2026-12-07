import { CATEGORY_LABEL } from "./classify.js?v=ifc-assigned-input-20261207";
import { STREAMS, STREAM_LABEL, EXCLUDED } from "./scenario.js?v=ifc-assigned-input-20261207";

const MATERIAL_LABELS = { ...STREAM_LABEL, cable: "피복 폐전선" };
const MATERIAL_ORDER = [...STREAMS, "cable"];
const MATERIAL_KEYS = new Set(MATERIAL_ORDER);

function addQuantity(groups, key, tons) {
  const row = groups.get(key) ?? { key, tons: 0, count: 0 };
  row.tons += tons;
  row.count++;
  groups.set(key, row);
}

function rowsInOrder(groups, keys, labels) {
  return keys.flatMap(key => {
    const row = groups.get(key);
    return row ? [{ ...row, label: labels[key] }] : [];
  });
}

// Use the scoped model takeoff after identifyIfcServices has replaced duplicate service
// components. This subtotal is independent of area-based supplements and plan quantities.
export function limitedIfcResults(classified, storeys = [], services = []) {
  const unknownServices = new Set(services.filter(service => !Number.isFinite(service.tons) || service.tons < 0)
    .map(service => service.expressID));
  const materialGroups = new Map();
  const categoryGroups = new Map();
  const levelGroups = new Map();
  let totalTons = 0;
  let quantifiedElements = 0;
  let unquantifiedElements = 0;
  let excludedElements = 0;
  let estimatedElements = 0;

  for (const element of classified) {
    if (element.parts.length && element.parts.every(part => part.stream === EXCLUDED)) {
      excludedElements++;
      unknownServices.delete(element.expressID);
      continue;
    }
    if (unknownServices.has(element.expressID)) {
      // A closed mesh of a pipe or cable can include hollow space or a duct.
      // Use the service takeoff's evidence requirements instead of that solid volume.
      continue;
    }

    const materialTons = new Map();
    for (const part of element.parts) {
      if (!Number.isFinite(part.tons) || part.tons < 0 || part.stream === EXCLUDED) continue;
      if (part.tons === 0 && !element.serviceKind) continue;
      const key = element.serviceKind === "cable" ? "cable" : part.stream;
      if (MATERIAL_KEYS.has(key)) materialTons.set(key, (materialTons.get(key) ?? 0) + part.tons);
    }
    if (!materialTons.size) {
      unquantifiedElements++;
      continue;
    }

    let elementTons = 0;
    for (const [key, tons] of materialTons) {
      addQuantity(materialGroups, key, tons);
      elementTons += tons;
    }
    if (element.guessed) estimatedElements++;
    totalTons += elementTons;
    quantifiedElements++;
    const category = Object.hasOwn(CATEGORY_LABEL, element.category) ? element.category : "other";
    addQuantity(categoryGroups, category, elementTons);
    const index = element.storeyIndex ?? (element.serviceKind ? element.floor : null);
    const level = Number.isInteger(index) && index > 0 && storeys[index - 1] ? String(index) : "unassigned";
    addQuantity(levelGroups, level, elementTons);
  }

  const levels = storeys.flatMap((storey, index) => {
    const key = String(index + 1);
    const row = levelGroups.get(key);
    return row ? [{ ...row, label: storey.name?.trim() || `IFC 레벨 ${key}` }] : [];
  });
  const levelNameCounts = new Map();
  for (const { label } of levels) levelNameCounts.set(label, (levelNameCounts.get(label) ?? 0) + 1);
  for (const level of levels) {
    if (levelNameCounts.get(level.label) > 1) level.label += ` (레벨 ${level.key})`;
  }
  const unassigned = levelGroups.get("unassigned");
  if (unassigned) levels.push({ ...unassigned, label: "층 미지정" });

  return {
    totalTons: quantifiedElements ? totalTons : null,
    quantifiedElements,
    unquantifiedElements: unquantifiedElements + unknownServices.size,
    unknownServiceElements: unknownServices.size,
    excludedElements,
    estimatedElements,
    materials: rowsInOrder(materialGroups, MATERIAL_ORDER, MATERIAL_LABELS),
    categories: rowsInOrder(categoryGroups, Object.keys(CATEGORY_LABEL), CATEGORY_LABEL),
    levels,
  };
}
