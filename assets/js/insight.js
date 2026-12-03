// 데이터 인사이트: 가상 건물 데이터셋에서 "어떤 건물·조건일 때 어떤 해체 조합이 최적인가"를 학습한다.
// 의사결정나무(CART, 지니 불순도)를 직접 구현해 외부 라이브러리 없이 동작한다.

// 한 행에서 특성 값을 꺼낸다. params.* 는 단가 표본, 나머지는 건물 조건.
export const featureValue = (row, key) => key.startsWith("p:") ? row.params?.[key.slice(2)] : row[key];

const gini = (counts, n) => {
  if (!n) return 0;
  let s = 1;
  for (const c of counts.values()) s -= (c / n) ** 2;
  return s;
};
const countBy = (rows, target) => {
  const m = new Map();
  for (const r of rows) m.set(r[target], (m.get(r[target]) ?? 0) + 1);
  return m;
};
const majority = (counts) => [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

function bestSplit(rows, features, target, minLeaf) {
  const n = rows.length, parent = gini(countBy(rows, target), n);
  let best = null;
  for (const f of features) {
    if (f.type === "cat") {
      const values = [...new Set(rows.map(r => featureValue(r, f.key)))];
      for (const v of values) {
        const left = rows.filter(r => featureValue(r, f.key) === v), right = rows.filter(r => featureValue(r, f.key) !== v);
        if (left.length < minLeaf || right.length < minLeaf) continue;
        const gain = parent - (left.length * gini(countBy(left, target), left.length) + right.length * gini(countBy(right, target), right.length)) / n;
        if (!best || gain > best.gain) best = { feature: f, value: v, gain, left, right };
      }
    } else {
      const sorted = rows.map(r => [featureValue(r, f.key), r]).filter(([v]) => Number.isFinite(v)).sort((a, b) => a[0] - b[0]);
      if (sorted.length < 2 * minLeaf) continue;
      const total = countBy(sorted.map(([, r]) => r), target), leftCounts = new Map();
      const steps = 24;
      let i = 0;
      for (let s = 1; s < steps; s++) {
        const cut = Math.floor(sorted.length * s / steps);
        for (; i < cut; i++) { const y = sorted[i][1][target]; leftCounts.set(y, (leftCounts.get(y) ?? 0) + 1); }
        if (cut < minLeaf || sorted.length - cut < minLeaf || sorted[cut - 1][0] === sorted[cut][0]) continue;
        const rightCounts = new Map([...total].map(([k, c]) => [k, c - (leftCounts.get(k) ?? 0)]));
        const gain = parent - (cut * gini(leftCounts, cut) + (sorted.length - cut) * gini(rightCounts, sorted.length - cut)) / n;
        if (!best || gain > best.gain) {
          const threshold = (sorted[cut - 1][0] + sorted[cut][0]) / 2;
          best = { feature: f, threshold, gain, cut };
        }
      }
    }
  }
  if (best && best.feature.type !== "cat") {
    best.left = rows.filter(r => featureValue(r, best.feature.key) <= best.threshold);
    best.right = rows.filter(r => !(featureValue(r, best.feature.key) <= best.threshold));
  }
  return best;
}

export function trainTree(rows, features, target, { maxDepth = 3, minLeaf = 20, minGain = 0.005 } = {}) {
  const importance = Object.fromEntries(features.map(f => [f.key, 0]));
  const grow = (subset, depth) => {
    const counts = countBy(subset, target), n = subset.length;
    const node = { n, counts: Object.fromEntries(counts), label: majority(counts), purity: (counts.get(majority(counts)) ?? 0) / n };
    if (depth >= maxDepth || node.purity === 1) return node;
    const split = bestSplit(subset, features, target, minLeaf);
    if (!split || split.gain < minGain) return node;
    importance[split.feature.key] += split.gain * n;
    return { ...node, feature: split.feature, value: split.value, threshold: split.threshold,
      left: grow(split.left, depth + 1), right: grow(split.right, depth + 1) };
  };
  const root = grow(rows, 0);
  const sum = Object.values(importance).reduce((a, b) => a + b, 0) || 1;
  return { root, target, importance: features.map(f => ({ ...f, value: importance[f.key] / sum })).sort((a, b) => b.value - a.value) };
}

export function predict(tree, row) {
  let node = tree.root;
  while (node.feature) {
    const v = featureValue(row, node.feature.key);
    node = node.feature.type === "cat" ? (v === node.value ? node.left : node.right) : (v <= node.threshold ? node.left : node.right);
  }
  return node.label;
}

// 무작위 80:20 분할로 학습·검증 정확도 계산
export function evaluate(rows, features, target, opts = {}, seed = 3) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shuffled = rows.map(r => [rnd(), r]).sort((x, y) => x[0] - y[0]).map(([, r]) => r);
  const cut = Math.floor(shuffled.length * 0.8);
  const train = shuffled.slice(0, cut), test = shuffled.slice(cut);
  const tree = trainTree(train, features, target, opts);
  const acc = (set) => set.filter(r => predict(tree, r) === r[target]).length / Math.max(1, set.length);
  const counts = countBy(test, target);
  const baseline = Math.max(...counts.values()) / Math.max(1, test.length);
  return { train: acc(train), test: acc(test), baseline, nTrain: train.length, nTest: test.length };
}

// 나무를 사람이 읽는 규칙으로 (잎마다 한 줄)
export function rules(tree, describe) {
  const out = [];
  const walk = (node, conds) => {
    if (!node.feature) { out.push({ conds, label: node.label, n: node.n, purity: node.purity }); return; }
    const f = node.feature;
    if (f.type === "cat") {
      walk(node.left, [...conds, describe(f, "=", node.value)]);
      walk(node.right, [...conds, describe(f, "≠", node.value)]);
    } else {
      walk(node.left, [...conds, describe(f, "≤", node.threshold)]);
      walk(node.right, [...conds, describe(f, ">", node.threshold)]);
    }
  };
  walk(tree.root, []);
  return out.sort((a, b) => b.n - a.n);
}

// 한 특성을 구간으로 나눠 목표값이 참인 비율 (부분 의존도에 가까운 단순 집계)
export function shareBy(rows, key, test, bins = 6, { log = false } = {}) {
  const vals = rows.map(r => featureValue(r, key)).filter(Number.isFinite);
  if (!vals.length) return [];
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const t = v => log ? Math.log(v) : v, inv = v => log ? Math.exp(v) : v;
  const a = t(lo), b = t(hi);
  return Array.from({ length: bins }, (_, i) => {
    const from = inv(a + (b - a) * i / bins), to = inv(a + (b - a) * (i + 1) / bins);
    const inBin = rows.filter(r => { const v = featureValue(r, key); return v >= from && (i === bins - 1 ? v <= to : v < to); });
    return { from, to, n: inBin.length, share: inBin.length ? inBin.filter(test).length / inBin.length : null };
  });
}

export const shareOf = (rows, test) => rows.length ? rows.filter(test).length / rows.length : 0;
