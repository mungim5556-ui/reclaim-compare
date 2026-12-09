# AI 중계 서버 (Cloudflare Worker)

사이트의 **AI 추천** 탭이 Gemini를 부를 때 거치는 작은 서버입니다. API 키는 이 Worker에만 저장되고 GitHub 코드에는 들어가지 않습니다.

```
GitHub Pages 사이트  →  Cloudflare Worker (키 보관)  →  Gemini API
```

## 설정 (10분)

1. **Cloudflare 가입**: https://dash.cloudflare.com (무료 플랜으로 충분)
2. **Worker 만들기**: 왼쪽 메뉴 *Workers & Pages* → *Create* → *Start with Hello World* → 이름 `reclaim-ai` → *Deploy*
3. **코드 붙여넣기**: *Edit code* → 기존 코드를 모두 지우고 `reclaim-ai-worker.js` 내용을 붙여넣기 → *Deploy*
4. **키 등록**: Worker 화면 *Settings* → *Variables and Secrets* → *Add*
   - Type **Secret**, Name `GEMINI_API_KEY`, Value = Google AI Studio에서 받은 키 → *Deploy*
   - (선택) Type Text, `MODEL` = 다른 Gemini 모델 이름
   - (선택) Type Text, `ALLOWED_ORIGIN` = 사이트 주소 (기본 `https://prettyapple03.github.io`, 쉼표로 여러 개)
5. **확인**: 브라우저에서 `https://reclaim-ai.<계정>.workers.dev` 를 열어 `{"ok":true,...}` 가 보이면 성공
6. **사이트에 연결**: AI 추천 탭 → *AI 서버 설정* 에 Worker 주소를 넣고 저장.
   모든 방문자에게 기본으로 쓰게 하려면 `assets/data/ai-config.json` 의 `endpoint` 에 주소를 넣습니다.

## 안전장치

- 허용한 사이트(Origin)에서 온 요청만 받습니다.
- 모델은 서버에서 고정하고, 답 길이(8,192토큰)와 요청 크기(200KB)에 상한이 있습니다.
- 무료 등급 키를 쓰면 한도를 넘어도 요금이 나가지 않고 요청만 거절됩니다.
- 키가 노출되면 Google AI Studio에서 그 키를 삭제하고 새 키를 Worker Secret에 다시 넣으세요.
