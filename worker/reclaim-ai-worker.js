// ReClaim Compare AI 중계 서버 (Cloudflare Worker)
// 사이트 → 이 Worker → Gemini API. API 키는 Worker의 Secret(GEMINI_API_KEY)에만 둔다.
// 설정: Settings → Variables and Secrets 에서
//   GEMINI_API_KEY (Secret, 필수)  — Google AI Studio에서 받은 키
//   MODEL          (Text, 선택)    — 기본 gemini-4-hydrogen
//   ALLOWED_ORIGIN (Text, 선택)    — 기본 https://prettyapple03.github.io (쉼표로 여러 개)

const DEFAULT_MODEL = "gemini-4-hydrogen";
const DEFAULT_ORIGINS = "https://prettyapple03.github.io";
const MAX_BODY = 200_000;        // 요청 크기 상한(바이트)
const MAX_OUTPUT_TOKENS = 8192;  // 답 길이 상한

export default {
  async fetch(request, env) {
    const allowed = (env.ALLOWED_ORIGIN || DEFAULT_ORIGINS).split(",").map(s => s.trim()).filter(Boolean);
    const origin = request.headers.get("Origin") || "";
    const ok = allowed.includes(origin);
    const cors = {
      "Access-Control-Allow-Origin": ok ? origin : allowed[0],
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type",
      "Vary": "Origin",
    };
    const reply = (body, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body),
      { status, headers: { ...cors, "content-type": "application/json; charset=utf-8" } });

    if (request.method === "OPTIONS") return new Response(null, { status: ok ? 204 : 403, headers: cors });
    if (request.method === "GET") return reply({ ok: true, model: env.MODEL || DEFAULT_MODEL });
    if (!ok) return reply({ error: { message: "허용되지 않은 사이트에서 온 요청입니다." } }, 403);
    if (request.method !== "POST") return reply({ error: { message: "POST만 받습니다." } }, 405);
    if (!env.GEMINI_API_KEY) return reply({ error: { message: "Worker에 GEMINI_API_KEY가 설정되지 않았습니다." } }, 500);

    const raw = await request.text();
    if (raw.length > MAX_BODY) return reply({ error: { message: "요청이 너무 큽니다." } }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return reply({ error: { message: "JSON 형식이 아닙니다." } }, 400); }

    // 필요한 필드만 통과시키고 길이 상한을 건다(모델은 서버에서 고정).
    const generationConfig = { ...(body.generationConfig || {}) };
    generationConfig.maxOutputTokens = Math.min(Number(generationConfig.maxOutputTokens) || 4096, MAX_OUTPUT_TOKENS);
    const forward = { contents: body.contents, generationConfig };
    if (body.systemInstruction) forward.systemInstruction = body.systemInstruction;
    if (body.tools) forward.tools = body.tools;
    if (!Array.isArray(forward.contents) || !forward.contents.length) return reply({ error: { message: "contents가 비었습니다." } }, 400);

    const model = env.MODEL || DEFAULT_MODEL;
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify(forward),
    });
    return reply(await upstream.text(), upstream.status);
  },
};
