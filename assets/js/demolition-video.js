// 해체 3D 시뮬레이션 영상: '해체 과정 재생'과 같은 규칙으로 한 장씩 그려 MJPEG .avi로 묶는다.
import { playbackAt } from "./demolition-playback.js?v=player-20261210";
import { createAviWriter } from "./avi.js?v=video-20261210";

export const VIDEO = { width: 1280, height: 720, fps: 24, intro: 2000, outro: 2500, quality: 0.85 };

export function drawVideoOverlay(ctx, { title, scenario, caption, step, time, total, legend, done }) {
  const { width: W, height: H } = ctx.canvas;
  const font = size => `700 ${size}px Pretendard, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`;
  ctx.fillStyle = "rgba(25,26,28,.86)";
  ctx.fillRect(0, 0, W, 58);
  ctx.fillStyle = "#ff6827"; ctx.fillRect(24, 17, 24, 24);
  ctx.fillStyle = "#fff"; ctx.font = font(22); ctx.textBaseline = "middle";
  ctx.fillText("ReClaim 해체 3D 시뮬레이션", 60, 29);
  ctx.font = font(16); ctx.fillStyle = "#d9dad6";
  const right = `${scenario} 기준 · ${title}`;
  ctx.fillText(right.length > 70 ? right.slice(0, 69) + "…" : right, W - 24 - Math.min(ctx.measureText(right).width, 620), 29);
  // 범례
  let x = 24;
  ctx.font = font(15);
  for (const { label, color } of legend) {
    ctx.fillStyle = color; ctx.fillRect(x, 74, 16, 16);
    ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 1; ctx.strokeRect(x + .5, 74.5, 15, 15);
    ctx.fillStyle = "#191a1c"; ctx.fillText(label, x + 22, 83);
    x += 22 + ctx.measureText(label).width + 22;
  }
  // 아래 자막과 진행 막대
  ctx.fillStyle = "rgba(250,250,248,.92)";
  ctx.fillRect(0, H - 78, W, 78);
  ctx.fillStyle = "#191a1c"; ctx.font = font(24);
  ctx.fillText(caption, 24, H - 46);
  ctx.font = font(16); ctx.fillStyle = "#565954";
  const clock = `${step}   ${(Math.max(0, time) / 1000).toFixed(1)}초 / ${(total / 1000).toFixed(1)}초`;
  ctx.fillText(clock, W - 24 - ctx.measureText(clock).width, H - 46);
  ctx.fillStyle = "#d3d4d0"; ctx.fillRect(24, H - 18, W - 48, 6);
  ctx.fillStyle = done ? "#248c73" : "#ff6827"; ctx.fillRect(24, H - 18, (W - 48) * Math.min(1, Math.max(0, time / total)), 6);
}

// viewer: { recolor(colorOf), demolitionFrame(motion, progress), drawTo(ctx) }
// colorOf(playback) → 부재 색 함수 (화면 재생의 mapColorOf와 같음)
export async function recordPlaybackVideo({ viewer, stages, stageById, methods, colorOf, legend, title, scenario,
  canvas, onStatus = () => {}, isCancelled = () => false, yieldEvery = 12, video = VIDEO }) {
  if (!stages.length) throw new Error("재생할 부재가 없어 영상을 만들 수 없습니다.");
  const { total } = playbackAt(stages, 0);
  const { width: W, height: H, fps } = video;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const writer = createAviWriter({ width: W, height: H, fps });
  const frames = Math.ceil((video.intro + total + video.outro) / 1000 * fps);
  let paintedKey = null, motion = null;
  for (let i = 0; i < frames; i++) {
    if (isCancelled()) throw new Error("영상 만들기를 취소했습니다.");
    const time = i * 1000 / fps - video.intro;
    const at = playbackAt(stages, time);
    const stage = at.stage;
    const shots = stage?.shots?.length ?? 0;
    const shotAt = shots ? Math.min(shots - 1, Math.floor(at.progress * shots)) : 0;
    const repeated = stage?.repeat;
    const repeatAt = repeated ? Math.min(repeated.length - 1, Math.floor(at.progress * repeated.length)) : 0;
    const key = `${at.frame}:${shotAt}:${repeatAt}`;
    if (key !== paintedKey) {
      paintedKey = key;
      const playback = at.frame === 0 ? null : {
        frame: at.frame, stage, stageById, preview: null, shotAt, repeatAt,
        shotOrder: new Map(stage?.shots?.map((id, index) => [id, index])),
        repeatOrder: new Map(stage?.repeat?.flatMap((row, index) => row.ids.map(id => [id, index]))),
      };
      viewer.recolor(colorOf(playback));
      const focus = stage?.shots?.[shotAt] ?? stage?.focus;
      const method = methods.get(focus);
      motion = focus !== undefined && method ? id => id === focus && (method === "together" ? "crush" : method) : null;
    }
    viewer.demolitionFrame(motion, shots ? at.progress * shots - shotAt : at.progress);
    ctx.fillStyle = "#f4f4f1";
    ctx.fillRect(0, 0, W, H);
    viewer.drawTo(ctx);
    const done = at.frame > stages.length;
    drawVideoOverlay(ctx, {
      title, scenario, legend, total, done, time: Math.min(time, total),
      caption: at.frame === 0 ? "해체 전 · 부재별 적용 공법" : done ? "해체 완료" : stage.label,
      step: at.frame === 0 ? "" : `${Math.min(at.frame, stages.length)} / ${stages.length}`,
    });
    writer.add(await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("프레임을 그림으로 바꾸지 못했습니다.")), "image/jpeg", video.quality)));
    if (i % yieldEvery === 0) {
      onStatus(`영상 만드는 중 ${Math.round(i / frames * 100)}% (${i} / ${frames} 프레임)`);
      await new Promise(resolve => setTimeout(resolve, 0)); // rAF는 탭이 뒤로 가면 멈춰서 쓰지 않는다.
    }
  }
  onStatus("파일로 묶는 중…");
  return { blob: writer.finish(), frames, seconds: frames / fps };
}
