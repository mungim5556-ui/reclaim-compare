// ReClaim Compare AI 중계 서버 (Cloudflare Worker)
// 사이트 → 이 Worker → Gemini API 또는 Claude API. API 키는 Worker의 Secret에만 둔다.
// 설정: Settings → Variables and Secrets 에서
//   GEMINI_API_KEY    (Secret) — Google AI Studio 키. 있으면 Gemini 사용 가능
//   ANTHROPIC_API_KEY (Secret) — Claude Console 키. 있으면 Claude 사용 가능
//   GEMINI_MODEL      (Text, 선택) — 기본 gemini-4-hydrogen  (예전 이름 MODEL도 인식)
//   CLAUDE_MODEL      (Text, 선택) — 기본 claude-sonnet-5-5
//   ALLOWED_ORIGIN    (Text, 선택) — 기본 https://prettyapple03.github.io,https://mungim5556-ui.github.io (쉼표로 여러 개)

const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
const DEFAULT_CLAUDE_MODEL = "claude-sonnet-5-5";
const DEFAULT_ORIGINS = "https://prettyapple03.github.io,https://mungim5556-ui.github.io";
const MAX_BODY = 20_000_000;     // 요청 크기 상한(바이트) — 도면 이미지 포함
const MAX_OUTPUT_TOKENS = 32768; // 답 길이 상한 — 도면 판독 JSON이 길다

export default {
  async fetch(request, env) {
    const allowed = (env.ALLOWED_ORIGIN || DEFAULT_ORIGINS).split(",").map(s => s.trim()).filter(Boolean);
    const origin = request.headers.get("Origin") || "";
    const ok = allowed.includes(origin);
    const cors = {
      "Access-Control-Allow-Origin": ok ? origin : allowed[0],
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type",
      "Vary": "Origin",
    };
    const reply = (body, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body),
      { status, headers: { ...cors, "content-type": "application/json; charset=utf-8" } });
    const fail = (message, status) => reply({ error: { message } }, status);

    const geminiModel = env.GEMINI_MODEL || env.MODEL || DEFAULT_GEMINI_MODEL;
    const claudeModel = env.CLAUDE_MODEL || DEFAULT_CLAUDE_MODEL;
    const providers = {
      gemini: { ready: Boolean(env.GEMINI_API_KEY), model: geminiModel },
      claude: { ready: Boolean(env.ANTHROPIC_API_KEY), model: claudeModel },
    };

    if (request.method === "OPTIONS") return new Response(null, { status: ok ? 204 : 403, headers: cors });
    // 키 값은 절대 돌려주지 않고, 설정 여부만 알려준다.
    if (request.method === "GET") return reply({ ok: true, model: geminiModel, providers, maxBody: MAX_BODY });
    if (!ok) return fail("허용되지 않은 사이트에서 온 요청입니다.", 403);
    if (request.method !== "POST") return fail("POST만 받습니다.", 405);

    const raw = await request.text();
    if (raw.length > MAX_BODY) return fail("요청이 너무 큽니다.", 413);
    let body;
    try { body = JSON.parse(raw); } catch { return fail("JSON 형식이 아닙니다.", 400); }
    const provider = body.provider === "claude" ? "claude" : "gemini";
    if (!providers[provider].ready) return fail(`Worker에 ${provider === "claude" ? "ANTHROPIC_API_KEY" : "GEMINI_API_KEY"}가 설정되지 않았습니다.`, 500);

    if (provider === "claude") {
      if (!Array.isArray(body.messages) || !body.messages.length) return fail("messages가 비었습니다.", 400);
      const forward = {
        model: claudeModel,
        max_tokens: Math.min(Number(body.max_tokens) || 4096, MAX_OUTPUT_TOKENS),
        messages: body.messages,
      };
      if (typeof body.system === "string") forward.system = body.system;
      if (Array.isArray(body.tools)) forward.tools = body.tools;
      if (Number.isFinite(body.temperature)) forward.temperature = Math.max(0, Math.min(1, body.temperature));
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
        body: JSON.stringify(forward),
      });
      return reply(await upstream.text(), upstream.status);
    }

    // Gemini: 필요한 필드만 통과시키고 길이 상한을 건다(모델은 서버에서 고정).
    const generationConfig = { ...(body.generationConfig || {}) };
    generationConfig.maxOutputTokens = Math.min(Number(generationConfig.maxOutputTokens) || 4096, MAX_OUTPUT_TOKENS);
    const forward = { contents: body.contents, generationConfig };
    if (body.systemInstruction) forward.systemInstruction = body.systemInstruction;
    if (body.tools) forward.tools = body.tools;
    if (!Array.isArray(forward.contents) || !forward.contents.length) return fail("contents가 비었습니다.", 400);
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify(forward),
    });
    return reply(await upstream.text(), upstream.status);
  },
};
