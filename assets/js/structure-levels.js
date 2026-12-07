// Partition scoped IFC concrete quantities without inventing floors for unassigned elements.
const categories = {
  wall: "wall", slab: "slab", roof: "slab", beam: "frame", column: "frame",
};
const groups = { wall: "벽체", slab: "슬래브", frame: "기둥·보" };
const frameLabels = { column: "기둥", beam: "보" };

function addQuantity(amounts, key, group, floor, tons) {
  const entry = amounts.get(key) ?? { key, group, floor, tons: 0, count: 0 };
  entry.tons += tons;
  entry.count++;
  amounts.set(key, entry);
}

export function structureLevels(classified, storeys = []) {
  const amounts = new Map();
  const frameAmounts = new Map();
  let total = 0;
  for (const element of classified) {
    const tons = element.parts.reduce((sum, part) =>
      part.stream === "concrete" && Number.isFinite(part.tons) && part.tons > 0 ? sum + part.tons : sum, 0);
    if (!tons) continue;

    const group = categories[element.category] ?? null;
    const idx = element.storeyIndex;
    const floor = group && Number.isInteger(idx) && idx > 0 && storeys[idx - 1] ? String(idx) : "";
    const key = `${group ?? "other"}:${floor || "unassigned"}`;
    addQuantity(amounts, key, group, floor, tons);
    if (group === "frame" && floor) addQuantity(frameAmounts, `${element.category}:${floor}`, group, floor, tons);
    total += tons;
  }

  const usedFloors = new Set([...amounts.values()].map(segment => segment.floor));
  const levels = storeys.flatMap(({ name }, index) => {
    const key = String(index + 1);
    return usedFloors.has(key) ? [{ key, label: name?.trim() || `IFC 레벨 ${key}` }] : [];
  });
  const nameCounts = new Map();
  for (const { label } of levels) nameCounts.set(label, (nameCounts.get(label) ?? 0) + 1);
  for (const level of levels) {
    if (nameCounts.get(level.label) > 1) level.label += ` (레벨 ${level.key})`;
  }
  const labels = new Map(levels.map(({ key, label }) => [key, label]));

  const levelOrder = ({ floor }) => floor ? Number(floor) : storeys.length + 1;
  const segments = [...amounts.values()]
    .sort((a, b) => levelOrder(a) - levelOrder(b) || a.key.localeCompare(b.key))
    .map(segment => {
      const { group, floor, tons } = segment;
      const label = group ? `${labels.get(floor) ?? "층 미지정"} · ${groups[group]}` : "기타 콘크리트";
      return { ...segment, label, share: tons / total };
    });
  // 층별 자동 비교는 기둥·보를 따로 선택하지만 기존 수동 묶음과 같은 물량을 사용한다.
  const floorSegments = segments.flatMap(segment => {
    if (segment.group !== "frame" || !segment.floor) return [{ ...segment, kind: segment.group }];
    return Object.entries(frameLabels).flatMap(([kind, label]) => {
      const entry = frameAmounts.get(`${kind}:${segment.floor}`);
      return entry ? [{ ...entry, kind, label: `${labels.get(entry.floor)} · ${label}`, share: entry.tons / total }] : [];
    });
  });
  return { levels, segments, floorSegments };
}

// 기초·계단 등 기타 콘크리트와 그룹에 배정되지 않은 물량은 압쇄로 남긴다.
export function groupShares(segments = [], concreteTons) {
  const shares = { wall: 0, slab: 0, frame: 0 };
  const measuredTons = segments.reduce((total, segment) =>
    total + (Number.isFinite(segment.tons) && segment.tons > 0 ? segment.tons : 0), 0);
  const totalTons = Math.max(measuredTons, Number.isFinite(concreteTons) ? concreteTons : 0);
  if (!(totalTons > 0) && !segments.some(segment => Number.isFinite(segment.share) && segment.share > 0)) return null;
  for (const segment of segments) {
    if (!Object.hasOwn(shares, segment.group)) continue;
    const quantity = totalTons > 0 ? segment.tons : segment.share;
    if (Number.isFinite(quantity) && quantity > 0) shares[segment.group] += quantity;
  }
  if (totalTons > 0) for (const group of Object.keys(shares)) shares[group] /= totalTons;
  const grouped = Object.values(shares).reduce((sum, value) => sum + value, 0);
  return { ...shares, other: Math.max(0, 1 - grouped) };
}
