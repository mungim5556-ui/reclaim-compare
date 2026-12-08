import {
  FLOOR_STRUCT_METHODS, NO_PLAN, STRUCT_GROUPS, costScenario, planLabel, structMethodAllowed,
  structMethodFitsGroup, structMethodLabel, structMethodRecommendable, structureShares,
} from "./scenario.js?v=ifc-assigned-input-20261207";

export const FLOOR_PLAN_EVALUATION_LIMIT = 768;

function pricingSegmentsFor(q, segments) {
  const shares = structureShares(q);
  return STRUCT_GROUPS.flatMap(({ key }) => {
    if (!(shares[key] > 0)) return [];
    const rows = segments.filter(row => row.group === key && Number.isFinite(row.share) && row.share > 0);
    const subtotal = rows.reduce((sum, row) => sum + row.share, 0);
    return subtotal > 0
      ? rows.map(row => ({ ...row, share: shares[key] * row.share / subtotal }))
      : [{ key: `${key}:unassigned`, group: key, share: shares[key] }];
  });
}

// A structural assignment that uses the same method throughout each group is already in the building-level search.
function groupSignature(structure) {
  return STRUCT_GROUPS.map(({ key }) => structure[key] ?? "crush").join("/");
}

function groupAssignment(segments, overrides) {
  const structure = {};
  for (const { key, group } of segments) {
    const method = overrides[key] ?? "crush";
    if (Object.hasOwn(structure, group) && structure[group] !== method) return null;
    structure[group] = method;
  }
  return groupSignature(structure);
}

function* exhaustiveAssignments(choices, count) {
  for (let ordinal = 0; ordinal < count; ordinal++) {
    let code = ordinal;
    const assignment = [];
    for (const { segment, methods } of choices) {
      const digit = code % methods.length;
      if (digit) assignment.push([segment.key, methods[digit]]);
      code = Math.floor(code / methods.length);
    }
    yield assignment;
  }
}

function spaced(items, limit) {
  if (items.length <= limit) return items;
  if (limit <= 1) return limit > 0 ? items.slice(0, 1) : [];
  return Array.from({ length: limit }, (_, index) => items[Math.round(index * (items.length - 1) / (limit - 1))]);
}

function* neighborhoodAssignments(choices, limit) {
  const singles = choices.flatMap(({ segment, methods }) => methods.slice(1).map(method => [[segment.key, method]]));
  // Give individual assignments priority, keeping slots for multi-segment assignments on much larger IFC models.
  const bundleReserve = Math.min(8, Math.floor(limit / 4));
  yield* spaced(singles, Math.max(0, limit - bundleReserve));

  const rowsByFloor = new Map(), rowsByMethod = new Map();
  for (const { segment, methods } of choices) {
    for (const method of methods.slice(1)) {
      const floorKey = `${segment.floor}:${method}`;
      if (!rowsByFloor.has(floorKey)) rowsByFloor.set(floorKey, []);
      rowsByFloor.get(floorKey).push([segment.key, method]);
      if (!rowsByMethod.has(method)) rowsByMethod.set(method, []);
      rowsByMethod.get(method).push(segment);
    }
  }
  const wholeFloors = [...rowsByFloor.values()].filter(rows => rows.length > 1);
  const adjacent = [], smallest = [], bands = [];
  for (const [method, segments] of rowsByMethod) {
    const byMass = [...segments].sort((a, b) => a.share - b.share || a.key.localeCompare(b.key));
    const assignment = rows => rows.map(row => [row.key, method]);
    const widths = [...new Set([2, 3, 4, 6, 8, 12, Math.round(segments.length / 3), Math.round(segments.length / 2)])];
    for (const size of widths.filter(size => size > 1 && size < segments.length).sort((a, b) => a - b)) {
      smallest.push(assignment(byMass.slice(0, size)));
      if (size > 4) smallest.push(assignment(byMass.slice(-size)));
    }
    for (const [index, segment] of segments.slice(1).entries()) adjacent.push(assignment([segments[index], segment]));
    for (let offset = 0; offset < 4; offset++) {
      const band = segments.filter((_, index) => index % 4 === offset);
      if (band.length > 1) bands.push(assignment(band));
    }
  }
  // Alternate light-mass, floor-wide and distributed combinations so none consumes the entire limit.
  const families = [smallest, spaced(wholeFloors, limit), bands, spaced(adjacent, limit)];
  for (let i = 0; families.some(family => i < family.length); i++) {
    for (const family of families) if (family[i]) yield family[i];
  }
}

function floorPlanLabel(plan) {
  const assignments = Object.values(plan.structureBySegment);
  const methods = [...new Set(assignments)].map(structMethodLabel).join("·");
  const separation = planLabel(plan);
  return `${separation === "일괄 압쇄" ? "" : `${separation} + `}층별 ${methods} ${assignments.length}개 구간`;
}

export function searchFloorPlans(q, p, plans, floorSegments = [], { maxEvaluations = FLOOR_PLAN_EVALUATION_LIMIT } = {}) {
  const pricingSegments = pricingSegmentsFor(q, floorSegments);
  const allowed = FLOOR_STRUCT_METHODS.filter(method => plans.methods.includes(method)
    && structMethodRecommendable(method) && structMethodAllowed(q, method, p));
  const choices = pricingSegments.filter(segment => segment.floor).flatMap(segment => {
    const methods = ["crush", ...allowed.filter(method => method !== "crush" && structMethodFitsGroup(method, segment.group))];
    return methods.length > 1 ? [{ segment, methods }] : [];
  });
  const masks = 2 ** plans.keys.length;
  const count = choices.reduce((product, { methods }) => product * methods.length, masks);
  const configurationCount = Number.isSafeInteger(count) ? count : Infinity;
  const cap = Number.isSafeInteger(maxEvaluations) ? Math.max(0, maxEvaluations) : FLOOR_PLAN_EVALUATION_LIMIT;
  const exhaustive = !!choices.length && configurationCount <= cap;
  const extraCandidates = [];
  const output = { candidates: plans.candidates, extraCandidates, pricingSegments, evaluatedCount: 0,
    configurationCount: choices.length ? configurationCount : 0, segmentCount: choices.length, exhaustive };
  if (!choices.length || cap < masks) return output;

  const existingGroups = new Set(plans.candidates.map(({ plan }) => groupSignature(plan.structure ?? {})));
  const jobs = { ...q, structureSegments: pricingSegments };
  const seen = new Set();
  const structure = Object.fromEntries(STRUCT_GROUPS.map(({ key }) => [key, "crush"]));
  const assignments = exhaustive ? exhaustiveAssignments(choices, configurationCount / masks)
    : neighborhoodAssignments(choices, Math.floor(cap / masks));
  for (const assignment of assignments) {
    if (output.evaluatedCount + masks > cap) break;
    if (!assignment.length) continue;
    const id = JSON.stringify([...assignment].sort(([a], [b]) => a.localeCompare(b)));
    if (seen.has(id)) continue;
    seen.add(id);
    const structureBySegment = Object.fromEntries(assignment);
    const equivalent = groupAssignment(pricingSegments, structureBySegment);
    if (equivalent && existingGroups.has(equivalent)) continue;
    for (let mask = 0; mask < masks; mask++) {
      const plan = { ...NO_PLAN, structure, structureBySegment };
      plans.keys.forEach((key, i) => { plan[key] = Boolean(mask & (1 << i)); });
      const result = costScenario({ ...jobs, plan }, p, "selective");
      output.evaluatedCount++;
      extraCandidates.push({ plan, label: floorPlanLabel(plan), result, total: result.total, days: result.days,
        rate: result.recovery.rate, tons: result.recovery.tons, co2: result.carbon.net,
        delta: result.total - plans.baseline.total, baseline: false, recommendable: true });
    }
  }
  return { ...output, candidates: [...plans.candidates, ...extraCandidates] };
}
