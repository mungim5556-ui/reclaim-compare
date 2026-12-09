const EARLY_STAGES = new Map([
  ["opening", "창호와 문을 먼저 떼어냅니다"],
  ["services", "배관과 전선을 분리합니다"],
  ["metal", "매각할 금속을 분리합니다"],
  ["finish", "내장 마감재를 분리합니다"],
]);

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
      if (!levels.has(level)) {
        const name = storeys[level - 1]?.name?.trim() || `레벨 ${level}`;
        levels.set(level, { label: `${name} 부재를 해체합니다`, ids: [] });
      }
      levels.get(level).ids.push(id);
    } else unknown.ids.push(id);
  }
  const byLevel = [...levels.keys()].sort((a, b) => b - a).map(level => levels.get(level));
  const stages = [...early.values(), ...byLevel, ...whole.values(), unknown, foundation].filter(stage => stage.ids.length);
  const stageById = new Map(stages.flatMap((stage, index) => stage.ids.map(id => [id, index + 1])));
  return { stages, stageById };
}

export function mountDemolitionPlayback(controls, { stages, stageById }, onFrame) {
  const play = controls.querySelector("[data-playback-play]");
  const reset = controls.querySelector("[data-playback-reset]");
  const slider = controls.querySelector("[data-playback-position]");
  const caption = controls.querySelector("[data-playback-caption]");
  const end = stages.length + 1;
  const delay = Math.min(1800, Math.max(450, 24000 / end));
  let frame = 0, timer = null;

  function show() {
    const text = frame === 0 ? "해체 전 · 재생을 누르면 공법별 순서를 볼 수 있습니다."
      : frame === end ? "시연 완료" : `${frame} / ${stages.length} · ${stages[frame - 1].label}`;
    play.textContent = timer !== null ? "일시정지" : frame === end ? "다시 재생" : "해체 과정 재생";
    reset.disabled = frame === 0 && timer === null;
    slider.value = frame;
    slider.setAttribute("aria-valuetext", text);
    caption.textContent = text;
    onFrame({ frame, stageById });
  }
  function stop() {
    clearTimeout(timer);
    timer = null;
  }
  function advance() {
    frame++;
    timer = frame < end ? setTimeout(advance, delay) : null;
    show();
  }

  if (!stages.length) {
    caption.textContent = "이 공법 지도에는 재생할 부재가 없습니다.";
    return stop;
  }
  slider.max = end;
  play.disabled = slider.disabled = false;
  play.addEventListener("click", () => {
    if (timer !== null) { stop(); show(); return; }
    if (frame === end) frame = 0;
    if (frame === 0) advance();
    else { timer = setTimeout(advance, delay); show(); }
  });
  reset.addEventListener("click", () => { stop(); frame = 0; show(); });
  slider.addEventListener("input", () => { stop(); frame = Number(slider.value); show(); });
  show();
  return stop;
}
