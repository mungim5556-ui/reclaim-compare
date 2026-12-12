// 해체 순서: 부재별 공법 지도(method-map.js)의 공법 키로 부재를 공정 단계에 나누고,
// 비교 결과의 공기를 물량 비율로 나눠 개략 공정표를 만든다.
// 같은 공정표를 웹 3D 재생·영상 저장과 Navisworks TimeLiner용 CSV에 함께 쓴다.

// 선행 분리 단계. 구조체보다 먼저 건물 전체에서 걷어 낸다.
const PRE_STAGES = [
  { key: "opening", label: "창호 선철거" },
  { key: "services", label: "설비 분리 해체" },
  { key: "finish", label: "마감재 분리 해체" },
  { key: "metal", label: "금속 분리 회수" },
];
const PRE_KEYS = new Set(PRE_STAGES.map(stage => stage.key));
// 한 층 안에서는 위에 얹힌 것부터: 지붕 → 벽·기둥 → 보 → 그 층 바닥 슬래브 → 기타.
const IN_FLOOR = { roof: 0, parapet: 1, railing: 1, wall: 2, column: 3, plate: 3, beam: 4, stair: 5, slab: 6 };
// 선행 분리 단계는 전체 공기의 이 비율 안에서 부재 수에 비례해 나눈다. 나머지는 구조체 톤 비율.
const PRE_SHARE = 0.25;
const FALLBACK_DAYS = 30;

const pad = n => String(n).padStart(2, "0");
export const isoDate = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function parseDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!m) return null;
  const date = new Date(+m[1], +m[2] - 1, +m[3]);
  return date.getMonth() === +m[2] - 1 ? date : null;
}

// 작업일(일요일 제외) 기준으로 day번째 날짜. day 0 = 착공일(일요일이면 월요일로 민다).
export function workdayDate(start, day) {
  const date = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  if (date.getDay() === 0) date.setDate(date.getDate() + 1);
  for (let left = day; left > 0;) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0) left--;
  }
  return date;
}

// 정수 일수를 비율대로 나눈다 (각 1일 이상, 합계 = total). 큰 나머지부터 하루씩 더한다.
export function splitDays(total, weights) {
  if (!weights.length) return [];
  const sum = weights.reduce((s, w) => s + w, 0) || weights.length;
  const raw = weights.map(w => (sum ? (w || 0) / sum : 1 / weights.length) * total);
  const out = raw.map(v => Math.max(1, Math.floor(v)));
  let left = total - out.reduce((s, v) => s + v, 0);
  // 최소 1일을 채우느라 넘친 만큼은 가장 긴 작업에서 뺀다.
  while (left < 0) {
    const i = out.indexOf(Math.max(...out));
    if (out[i] <= 1) break;
    out[i]--; left++;
  }
  const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; left > 0 && order.length; k = (k + 1) % order.length, left--) out[order[k][1]]++;
  return out;
}

const floorLabel = (storeys, idx) => storeys?.[idx - 1]?.name?.replace(/[,"\r\n]+/g, " ").trim() || `레벨 ${idx}`;

/**
 * @param classified IFC 부재 (expressID, category, storeyIndex, tons)
 * @param methodOf   부재 → 공법 키 (method-map.js elementMethod를 조합에 묶은 것), null이면 제외
 * @param storeys    IFC 층 목록 (이름)
 * @param totalDays  비교 결과 공기 (작업일). 없으면 30일로 가정한다.
 * @param start      착공일 (Date)
 */
export function demolitionSequence({ classified, methodOf, storeys = [], totalDays, start = new Date() }) {
  const groups = new Map();
  const add = (key, make, el) => {
    if (!groups.has(key)) groups.set(key, { ...make(), elements: [] });
    groups.get(key).elements.push(el);
  };
  for (const el of classified ?? []) {
    const method = methodOf(el);
    if (!method) continue;
    if (PRE_KEYS.has(method)) {
      const index = PRE_STAGES.findIndex(stage => stage.key === method);
      add(`pre:${method}`, () => ({ phase: "pre", rank: index, label: PRE_STAGES[index].label, method }), el);
    } else if (method === "blast") {
      add("blast", () => ({ phase: "structure", rank: -1, label: "구조체 발파 해체", method }), el);
    } else {
      const idx = Number.isInteger(el.storeyIndex) && el.storeyIndex > 0 ? el.storeyIndex : 0;
      add(`floor:${idx}`, () => ({
        phase: "structure", rank: idx ? 1e6 - idx : 2e6, // 위층부터, 층이 없는 부재(기초 등)는 마지막
        label: idx ? `${floorLabel(storeys, idx)} 구조체 해체` : "기초·기타 부재 해체", floor: idx || null,
      }), el);
    }
  }
  const list = [...groups.values()].sort((a, b) =>
    (a.phase === b.phase ? 0 : a.phase === "pre" ? -1 : 1) || a.rank - b.rank);
  if (!list.length) return { tasks: [], byId: new Map(), totalDays: 0, assumedDays: false };

  const assumedDays = !(Number.isFinite(totalDays) && totalDays > 0);
  const days = Math.max(list.length, Math.round(assumedDays ? FALLBACK_DAYS : totalDays));
  const pre = list.filter(task => task.phase === "pre"), structure = list.filter(task => task.phase !== "pre");
  const preDays = !pre.length ? 0 : !structure.length ? days
    : Math.min(days - structure.length, Math.max(pre.length, Math.round(days * PRE_SHARE)));
  const tons = el => (Number.isFinite(el.tons) && el.tons > 0 ? el.tons : 0);
  const durations = [
    ...splitDays(preDays, pre.map(task => task.elements.length)),
    ...splitDays(days - preDays, structure.map(task => task.elements.reduce((s, el) => s + tons(el), 0))),
  ];

  const byId = new Map();
  let day = 0;
  const tasks = list.map((task, i) => {
    const id = `S${pad(i + 1)}`;
    const name = `${id} ${task.label}`;
    task.elements.sort((a, b) => (IN_FLOOR[a.category] ?? 7) - (IN_FLOOR[b.category] ?? 7) || (a.expressID - b.expressID));
    const ids = task.elements.map(el => el.expressID);
    ids.forEach((expressID, order) => byId.set(expressID, { task: i, order, count: ids.length, name }));
    const startDay = day, endDay = day + durations[i] - 1;
    day += durations[i];
    return {
      id, name, label: task.label, phase: task.phase, ids,
      tons: task.elements.reduce((s, el) => s + tons(el), 0),
      startDay, endDay, days: durations[i],
      start: isoDate(workdayDate(start, startDay)), end: isoDate(workdayDate(start, endDay)),
    };
  });
  return { tasks, byId, totalDays: days, assumedDays };
}

const csvCell = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);

// Navisworks TimeLiner ‘CSV에서 가져오기’용. 작업 이름이 부재의 RC_Stage 값과 같아서
// TimeLiner 규칙(열 이름 → 같은 속성값을 가진 항목)으로 부재를 자동 연결할 수 있다.
export function timelinerCsv(sequence) {
  const head = ["Task Name", "Display ID", "Planned Start", "Planned End", "Task Type", "Workdays", "Tons", "Elements"];
  const rows = sequence.tasks.map(task => [task.name, task.id, task.start, task.end, "Demolish",
    task.days, task.tons.toFixed(1), task.ids.length]);
  return [head, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// 재생 시간축: 작업마다 공기 비율로 시간을 주되, 짧은 작업도 보이도록 최소 몫을 둔다.
export function playbackTimeline(tasks, seconds) {
  const total = tasks.reduce((s, t) => s + t.days, 0) || 1;
  const floor = 0.6 / Math.max(1, tasks.length);
  const weights = tasks.map(t => floor + 0.4 * t.days / total);
  const sum = weights.reduce((s, w) => s + w, 0);
  let at = 0;
  return tasks.map((task, i) => {
    const length = seconds * weights[i] / sum;
    const span = { from: at, to: at + length };
    at += length;
    return span;
  });
}

// 재생 시점 t(초)에 부재가 어떤 상태인지: "done"(철거됨), "active"(지금 철거 중), "wait".
// 작업 구간 앞 20%는 대상 부재를 강조만 하고, 나머지 80% 동안 순서대로 사라진다.
export function elementStateAt(info, spans, t) {
  if (!info) return "wait";
  const span = spans[info.task];
  if (t >= span.to) return "done";
  if (t < span.from) return "wait";
  const p = (t - span.from) / (span.to - span.from);
  const n = info.count ?? 1;
  return p > 0.2 + 0.8 * (info.order + 1) / (n + 1) ? "done" : "active";
}
