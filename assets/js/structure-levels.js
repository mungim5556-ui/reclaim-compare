// Partition scoped IFC concrete quantities without inventing floors for unassigned elements.
const categories = {
  wall: "wall", slab: "slab", roof: "slab", beam: "frame", column: "frame",
};
const groups = { wall: "벽체", slab: "슬래브", frame: "기둥·보" };

export function structureLevels(classified, storeys = []) {
  const amounts = new Map();
  let total = 0;
  for (const element of classified) {
    const tons = element.parts.reduce((sum, part) =>
      part.stream === "concrete" && Number.isFinite(part.tons) && part.tons > 0 ? sum + part.tons : sum, 0);
    if (!tons) continue;

    const group = categories[element.category] ?? null;
    const idx = element.storeyIndex;
    const floor = group && Number.isInteger(idx) && idx > 0 && storeys[idx - 1] ? String(idx) : "";
    const key = `${group ?? "other"}:${floor || "unassigned"}`;
    const entry = amounts.get(key) ?? { key, group, floor, tons: 0, count: 0 };
    entry.tons += tons;
    entry.count++;
    total += tons;
    amounts.set(key, entry);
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
  return { levels, segments };
}
