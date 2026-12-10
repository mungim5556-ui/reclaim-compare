const EARLY_STAGES = new Map([
  ["opening", "창호와 문을 먼저 떼어냅니다"],
  ["services", "배관과 전선을 분리합니다"],
  ["metal", "매각할 금속을 분리합니다"],
  ["finish", "내장 마감재를 분리합니다"],
]);
const LEVEL_ACTION = { cut: "절단", crush: "압쇄", mech: "기계·특수 공법" };
export const DEMOLITION_COLORS = { cut: "#278fdb", crush: "#d97530", together: "#d97530", opening: "#248c73", mech: "#bb9330" };

export function demolitionTimeline(elements, methods, meshes, storeys) {
  const drawable = new Set(meshes.map(mesh => mesh.expressID));
  const early = new Map([...EARLY_STAGES].map(([method, label]) => [method, { method, label, ids: [] }]));
  const levels = new Map();
  const whole = new Map([
    ["topple", { label: "전도 공법 대상 구조체를 해체합니다", chapter: "전도", ids: [] }],
    ["blast", { label: "발파 공법 대상 구조체를 해체합니다", chapter: "발파", ids: [] }],
  ]);
  const unknown = { label: "층 정보가 없는 부재를 해체합니다", chapter: "층 미지정", ids: [] };
  const foundation = { label: "기초를 해체합니다", chapter: "기초", ids: [] };

  for (const el of elements) {
    const id = el.expressID, method = methods.get(id);
    if (!drawable.has(id) || !method || el.removeInPlan === false) continue;
    const level = el.storeyIndex;
    if (early.has(method)) early.get(method).ids.push(id);
    else if (el.category === "footing") foundation.ids.push(id);
    else if (whole.has(method)) whole.get(method).ids.push(id);
    else if (Number.isInteger(level) && level > 0) {
      if (!levels.has(level)) levels.set(level, new Map());
      const methodsOnLevel = levels.get(level);
      const key = method === "together" ? "crush" : method;
      const ids = methodsOnLevel.get(key) ?? [];
      ids.push(id);
      methodsOnLevel.set(key, ids);
    } else unknown.ids.push(id);
  }
  const byLevel = [...levels.keys()].sort((a, b) => b - a).flatMap(level => {
    const name = storeys[level - 1]?.name?.trim() || `레벨 ${level}`;
    return Object.entries(LEVEL_ACTION).flatMap(([key, action]) => {
      const ids = levels.get(level).get(key);
      return ids ? [{ label: `${name} 부재 · ${action}`, level, method: key, ids }] : [];
    });
  });
  const stages = [...early.values(), ...byLevel, ...whole.values(), unknown, foundation].filter(stage => stage.ids.length);
  const stageById = new Map(stages.flatMap((stage, index) => stage.ids.map(id => [id, index + 1])));
  return { stages, stageById };
}

const STRUCTURAL_PARTS = { slab: "슬래브", roof: "슬래브", wall: "벽체", beam: "보·기둥", column: "보·기둥" };
const PREVIEW_DURATION = 3400;
const FALLBACK_DURATION = 1800;
const OVERVIEW_DURATION = 60_000;

function timeOverview(stages, levelOf, methods) {
  if (!stages.length) return stages;
  const repeated = stages.reduce((total, stage) => total + (stage.repeat ? stage.duration : 0), 0);
  const detailed = stages.reduce((total, stage) => total + (stage.repeat ? 0 : stage.duration), 0);
  const repeatBudget = detailed ? Math.min(repeated, 18_000) : OVERVIEW_DURATION;
  const detailBudget = OVERVIEW_DURATION - repeatBudget;
  let repeatElapsed = 0, detailElapsed = 0;
  return stages.map(stage => {
    if (stage.repeat) {
      const start = Math.round(repeatElapsed * repeatBudget / repeated);
      repeatElapsed += stage.duration;
      return { ...stage, duration: Math.round(repeatElapsed * repeatBudget / repeated) - start };
    }
    const start = Math.round(detailElapsed * detailBudget / detailed);
    detailElapsed += stage.duration;
    const duration = Math.round(detailElapsed * detailBudget / detailed) - start;
    const sameMethod = id => (methods.get(id) === "together" ? "crush" : methods.get(id));
    const candidates = stage.ids.filter(id => id !== stage.focus && levelOf(id) === stage.level && sameMethod(id) === sameMethod(stage.focus));
    const shots = [stage.focus, ...candidates].slice(0, Math.max(1, Math.ceil(duration / 2650)));
    return { ...stage, duration, shots };
  });
}

export function guidedDemolitionTimeline(elements, methods, meshes, storeys) {
  const { stages } = demolitionTimeline(elements, methods, meshes, storeys);
  const byId = new Map(elements.map(el => [el.expressID, el]));
  const floorName = level => storeys[level - 1]?.name?.trim() || `레벨 ${level}`;
  const levelOf = id => byId.get(id)?.storeyIndex;
  const partOf = id => STRUCTURAL_PARTS[byId.get(id)?.category] ?? "기타 부재";
  const byFloor = new Map();
  for (const stage of stages) {
    if (!stage.level) continue;
    const floorStages = byFloor.get(stage.level) ?? [];
    floorStages.push(stage);
    byFloor.set(stage.level, floorStages);
  }
  const levels = [...byFloor.keys()];
  const modeledLevels = new Set(stages.flatMap(stage => stage.ids.map(levelOf)));
  const representative = levels.find(level => !storeys[level - 1]?.roof && !storeys[level - 1]?.basement)
    ?? levels[0] ?? Math.max(0, ...[...modeledLevels].filter(Number.isInteger));

  function closeup(stage, preferredLevel, part = "") {
    const order = (id, el) => (levelOf(id) === preferredLevel ? 8 : 0) + (methods.get(id) === stage.method ? 4 : 0)
      + (el?.category === "window" ? 2 : 0) + (el?.category === "wall" ? 1 : 0);
    const id = stage.ids.reduce((best, candidate) => order(candidate, byId.get(candidate)) > order(best, byId.get(best)) ? candidate : best);
    const level = levelOf(id);
    const headline = part ? `${floorName(level)} ${part} · ${LEVEL_ACTION[stage.method]}` : stage.label;
    const chapter = part ? { key: `floor:${level}`, label: floorName(level) }
      : { key: stage.chapter ?? "early", label: stage.chapter ?? "선철거·분리" };
    return { ...stage, label: headline, level, focus: id, chapter, duration: part ? 2100 : FALLBACK_DURATION };
  }
  const early = stages.filter(stage => EARLY_STAGES.has(stage.method));
  const guided = early.map(stage => closeup(stage, representative));
  const earlyByLevel = new Map();
  for (const stage of early) for (const id of stage.ids) {
    const level = levelOf(id);
    if (!earlyByLevel.has(level)) earlyByLevel.set(level, new Set());
    earlyByLevel.get(level).add(stage.method);
  }
  const signature = level => [Boolean(storeys[level - 1]?.basement), Boolean(storeys[level - 1]?.roof), [...(earlyByLevel.get(level) ?? [])],
    ...byFloor.get(level).map(stage => [stage.method, [...new Set(stage.ids.map(partOf))].sort()])];

  for (let index = 0; index < levels.length; index++) {
    const level = levels[index];
    for (const stage of byFloor.get(level)) {
      const byPart = new Map();
      for (const id of stage.ids) {
        const part = partOf(id);
        const ids = byPart.get(part) ?? [];
        ids.push(id);
        byPart.set(part, ids);
      }
      for (const part of ["슬래브", "벽체", "보·기둥", "기타 부재"]) {
        const ids = byPart.get(part);
        if (ids) guided.push(closeup({ ...stage, ids }, level, part));
      }
    }

    const repeat = [], pattern = JSON.stringify(signature(level));
    while (levels[index + 1] === levels[index] - 1 && levels[index + 1] !== representative
      && JSON.stringify(signature(levels[index + 1])) === pattern) {
      const next = levels[++index];
      repeat.push({ level: next, name: floorName(next), ids: byFloor.get(next).flatMap(stage => stage.ids) });
    }
    if (repeat.length) {
      const span = repeat.length === 1 ? repeat[0].name : `${repeat[0].name} → ${repeat.at(-1).name}`;
      guided.push({ label: `${span} · ${floorName(level)}와 같은 공법 반복`, ids: repeat.flatMap(floor => floor.ids), repeat,
        duration: Math.max(1150, repeat.length * 850) });
    }
  }
  guided.push(...stages.filter(stage => !stage.level && !EARLY_STAGES.has(stage.method)).map(stage => closeup(stage)));
  const timed = timeOverview(guided, levelOf, methods);
  const stageById = new Map(timed.flatMap((stage, index) => stage.ids.map(id => [id, index + 1])));
  return { stages: timed, stageById, representative };
}

export function floorDemolitionTimeline(timeline, floorIds, methods, meshes, labelOf) {
  const coordinates = new Map();
  for (const mesh of meshes) {
    if (!floorIds.has(mesh.expressID) || coordinates.has(mesh.expressID)) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i], z = mesh.positions[i + 2];
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    if (Number.isFinite(minX) && Number.isFinite(minZ)) coordinates.set(mesh.expressID, [(minX + maxX) / 2, (minZ + maxZ) / 2]);
  }
  const compare = (a, b) => {
    const [ax, az] = coordinates.get(a) ?? [0, 0], [bx, bz] = coordinates.get(b) ?? [0, 0];
    return ax - bx || bz - az || a - b;
  };
  const stages = timeline.stages.flatMap(stage => {
    const ids = stage.ids.filter(id => floorIds.has(id)).sort(compare);
    return ids.map(id => {
      const method = methods.get(id);
      const structural = Object.hasOwn(LEVEL_ACTION, method) || method === "together";
      const duration = structural ? (ids.length > 12 ? 235 : 390)
        : method === "opening" ? 325 : ids.length > 12 ? 130 : 260;
      return { ids: [id], focus: id, label: labelOf(id, method), duration };
    });
  });
  const stageById = new Map(stages.map((stage, index) => [stage.focus, index + 1]));
  return { stages, stageById };
}

export function demolitionPlaybackTiming(stages) {
  const starts = [0], chapters = [];
  function append(key, label, start, end) {
    const previous = chapters.at(-1);
    if (previous?.key === key) previous.end = end;
    else chapters.push({ key, label, start, end });
  }
  for (const stage of stages) {
    const start = starts.at(-1), duration = stage.duration ?? FALLBACK_DURATION;
    starts.push(start + duration);
    if (stage.repeat?.length) stage.repeat.forEach(({ level, name }, i, floors) => {
      append(`floor:${level}`, name, start + Math.ceil(duration * i / floors.length), start + Math.ceil(duration * (i + 1) / floors.length));
    });
    else if (stage.chapter) append(stage.chapter.key, stage.chapter.label, start, start + duration);
  }
  return { starts, chapters, total: starts.at(-1) };
}

// 재생 시각(ms)에서의 단계와 단계 안 진행률. 화면 재생(mountDemolitionPlayback)과 같은 규칙으로, 영상 내보내기에 쓴다.
export function playbackAt(stages, time) {
  const { starts, total } = demolitionPlaybackTiming(stages);
  const end = stages.length + 1;
  if (!stages.length) return { frame: 0, stage: undefined, progress: 0, total };
  if (time < 0) return { frame: 0, stage: undefined, progress: 0, total };
  if (time >= total) return { frame: end, stage: undefined, progress: 0, total };
  const frame = starts.findIndex(start => start > time);
  return { frame, stage: stages[frame - 1], progress: (time - starts[frame - 1]) / (starts[frame] - starts[frame - 1]), total };
}

export function mountDemolitionPlayback(controls, { stages, stageById }, { onFrame, onProgress, demos, playLabel = "해체 과정 재생" }) {
  const play = controls.querySelector("[data-playback-play]");
  const reset = controls.querySelector("[data-playback-reset]");
  const slider = controls.querySelector("[data-playback-position]");
  const caption = controls.querySelector("[data-playback-caption]");
  const timeLabel = controls.querySelector("[data-playback-time]");
  const chapterList = controls.querySelector("[data-playback-chapters]");
  const { starts, chapters, total } = demolitionPlaybackTiming(stages);
  const end = stages.length + 1;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let frame = 0, raf = null, elapsed = 0, previewElapsed = 0, previousTime = null, preview = null;
  let chapterActive = -1;
  const seconds = value => `${(value / 1000).toFixed(1)}초`;
  const frameAt = time => time >= total ? end : starts.findIndex(start => start > time);
  const buttons = chapterList ? chapters.map(chapter => {
    const button = document.createElement("button");
    const name = document.createElement("span"), timestamp = document.createElement("small");
    name.textContent = chapter.label;
    timestamp.textContent = seconds(chapter.start);
    button.type = "button";
    button.style.flexGrow = String(chapter.end - chapter.start);
    button.setAttribute("aria-label", `${chapter.label}, ${seconds(chapter.start)}로 이동`);
    button.append(name, timestamp);
    button.addEventListener("click", () => seek(chapter.start, true), options);
    return button;
  }) : [];
  chapterList?.replaceChildren(...buttons);

  function paintProgress() {
    slider.value = Math.round(elapsed);
    const timeText = `${seconds(elapsed)} / ${seconds(total)}`;
    if (timeLabel.textContent !== timeText) {
      timeLabel.textContent = timeText;
      slider.setAttribute("aria-valuetext", timeText);
    }
    if (buttons.length) {
      const active = frame > 0 && !preview ? chapters.findIndex(chapter => chapter.start <= elapsed && elapsed < chapter.end) : -1;
      if (active !== chapterActive) {
        buttons[chapterActive]?.removeAttribute("aria-current");
        buttons[active]?.setAttribute("aria-current", "step");
        chapterActive = active;
      }
    }
    let progress = 0;
    if (preview) progress = previewElapsed / PREVIEW_DURATION;
    else if (frame > 0 && frame < end) progress = (elapsed - starts[frame - 1]) / (starts[frame] - starts[frame - 1]);
    onProgress(progress, reduceMotion);
  }

  function show() {
    const text = preview ? `${preview.label} · 동작 미리보기`
      : frame === 0 ? "해체 전 · 재생을 누르면 공법별 순서를 볼 수 있습니다."
        : frame === end ? "시연 완료" : `${frame} / ${stages.length} · ${stages[frame - 1].label}`;
    play.textContent = raf !== null && !preview ? "일시정지" : frame === end ? "다시 재생" : playLabel;
    reset.disabled = frame === 0 && !preview;
    if (caption.textContent !== text) caption.textContent = text;
    onFrame({ frame, stage: stages[frame - 1], stageById, preview });
    paintProgress();
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = null;
    previousTime = null;
  }
  function dispose() {
    stop();
    listeners.abort();
  }
  function seek(time, enterChapter = false) {
    stop();
    const hadPreview = Boolean(preview);
    preview = null;
    elapsed = Math.max(0, Math.min(total, time));
    const next = elapsed === 0 && !enterChapter ? 0 : frameAt(elapsed);
    const changed = next !== frame || enterChapter || hadPreview;
    frame = next;
    if (changed) show();
    else {
      play.textContent = frame === end ? "다시 재생" : playLabel;
      paintProgress();
    }
  }
  function tick(time) {
    const delta = previousTime === null ? 0 : Math.min(time - previousTime, 250);
    previousTime = time;
    let changed = false;
    if (preview) {
      previewElapsed += delta;
      if (previewElapsed >= PREVIEW_DURATION) { preview = null; stop(); changed = true; }
    } else {
      elapsed = Math.min(total, elapsed + delta);
      const next = frameAt(elapsed);
      changed = next !== frame;
      frame = next;
      if (frame === end) stop();
    }
    if (raf !== null) raf = requestAnimationFrame(tick);
    if (changed) show();
    else paintProgress();
  }

  if (!stages.length) {
    caption.textContent = "이 공법 지도에는 재생할 부재가 없습니다.";
    play.disabled = reset.disabled = slider.disabled = true;
    onFrame({ frame, stageById, preview });
    paintProgress();
    return dispose;
  }
  slider.max = total;
  play.disabled = slider.disabled = false;
  play.addEventListener("click", () => {
    if (raf !== null && !preview) { stop(); show(); return; }
    stop();
    if (preview || frame === 0 || frame === end) { frame = 1; elapsed = 0; }
    preview = null;
    raf = requestAnimationFrame(tick);
    show();
  }, options);
  reset.addEventListener("click", () => seek(0), options);
  slider.addEventListener("input", () => seek(Number(slider.value)), options);
  slider.addEventListener("keydown", event => {
    const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    seek(elapsed + direction * 500);
  }, options);
  document.addEventListener("visibilitychange", () => { previousTime = null; }, options);
  for (const button of controls.querySelectorAll("[data-playback-demo]")) {
    const demo = demos.get(button.dataset.playbackDemo);
    if (!demo) continue;
    button.disabled = false;
    button.addEventListener("click", () => {
      stop();
      frame = elapsed = previewElapsed = 0;
      preview = demo;
      raf = requestAnimationFrame(tick);
      show();
    }, options);
  }
  show();
  return dispose;
}
