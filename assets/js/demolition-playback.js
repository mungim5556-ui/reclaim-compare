const EARLY_STAGES = new Map([
  ["opening", "창호와 문을 먼저 떼어냅니다"],
  ["services", "배관과 전선을 분리합니다"],
  ["metal", "매각할 금속을 분리합니다"],
  ["finish", "내장 마감재를 분리합니다"],
]);
const LEVEL_ACTION = { cut: "절단", crush: "압쇄", mech: "기계·특수 공법" };
export const DEMOLITION_COLORS = { cut: "#278fdb", crush: "#d97530", together: "#d97530", opening: "#248c73" };

export function demolitionTimeline(elements, methods, meshes, storeys) {
  const drawable = new Set(meshes.map(mesh => mesh.expressID));
  const early = new Map([...EARLY_STAGES].map(([key, label]) => [key, { label, ids: [] }]));
  const levels = new Map();
  const whole = new Map([
    ["topple", { label: "전도 공법 대상 구조체를 해체합니다", ids: [] }],
    ["blast", { label: "발파 공법 대상 구조체를 해체합니다", ids: [] }],
  ]);
  const unknown = { label: "층 정보가 없는 부재를 해체합니다", ids: [] };
  const foundation = { label: "기초를 해체합니다", ids: [] };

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
      return ids ? [{ label: `${name} 부재 · ${action}`, ids }] : [];
    });
  });
  const stages = [...early.values(), ...byLevel, ...whole.values(), unknown, foundation].filter(stage => stage.ids.length);
  const stageById = new Map(stages.flatMap((stage, index) => stage.ids.map(id => [id, index + 1])));
  return { stages, stageById };
}

export function mountDemolitionPlayback(controls, { stages, stageById }, { onFrame, onProgress, demos }) {
  const play = controls.querySelector("[data-playback-play]");
  const reset = controls.querySelector("[data-playback-reset]");
  const slider = controls.querySelector("[data-playback-position]");
  const caption = controls.querySelector("[data-playback-caption]");
  const end = stages.length + 1;
  const duration = Math.min(2800, Math.max(850, 30000 / end));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0, raf = null, elapsed = 0, previousTime = null, preview = null;
  const delay = () => preview ? 3400 : duration;

  function show() {
    const text = preview ? `${preview.label} · 동작 미리보기`
      : frame === 0 ? "해체 전 · 재생을 누르면 공법별 순서를 볼 수 있습니다."
        : frame === end ? "시연 완료" : `${frame} / ${stages.length} · ${stages[frame - 1].label}`;
    play.textContent = raf !== null && !preview ? "일시정지" : frame === end ? "다시 재생" : "해체 과정 재생";
    reset.disabled = frame === 0 && !preview;
    slider.value = frame;
    slider.setAttribute("aria-valuetext", text);
    if (caption.textContent !== text) caption.textContent = text;
    onFrame({ frame, stageById, preview });
    onProgress(reduceMotion ? 0 : elapsed / delay());
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = null;
    previousTime = null;
  }
  function tick(time) {
    elapsed += previousTime === null ? 0 : Math.min(time - previousTime, 100);
    previousTime = time;
    let changed = false;
    if (elapsed >= delay()) {
      elapsed = 0;
      if (preview) { preview = null; stop(); }
      else if (++frame === end) stop();
      changed = true;
    }
    if (raf !== null) raf = requestAnimationFrame(tick);
    if (changed) show();
    else if (!reduceMotion) onProgress(elapsed / delay());
  }

  if (!stages.length) {
    caption.textContent = "이 공법 지도에는 재생할 부재가 없습니다.";
    return stop;
  }
  slider.max = end;
  play.disabled = slider.disabled = false;
  play.addEventListener("click", () => {
    if (raf !== null && !preview) { stop(); show(); return; }
    stop();
    if (preview || frame === 0 || frame === end) { frame = 1; elapsed = 0; }
    preview = null;
    raf = requestAnimationFrame(tick);
    show();
  });
  reset.addEventListener("click", () => { stop(); frame = 0; elapsed = 0; preview = null; show(); });
  slider.addEventListener("input", () => { stop(); frame = Number(slider.value); elapsed = 0; preview = null; show(); });
  for (const button of controls.querySelectorAll("[data-playback-demo]")) {
    const demo = demos.get(button.dataset.playbackDemo);
    if (!demo) continue;
    button.disabled = false;
    button.addEventListener("click", () => {
      stop();
      frame = elapsed = 0;
      preview = demo;
      raf = requestAnimationFrame(tick);
      show();
    });
  }
  show();
  return stop;
}
