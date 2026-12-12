# AI 중계 서버 (Cloudflare Worker)

사이트의 **AI 추천** 탭이 Gemini 또는 Claude를 부를 때 거치는 작은 서버입니다. API 키는 이 Worker에만 저장되고 GitHub 코드에는 들어가지 않습니다.

```
GitHub Pages 사이트  →  Cloudflare Worker (키 보관)  →  Gemini API 또는 Claude API
```

## 설정 (10분)

1. **Cloudflare 가입**: https://dash.cloudflare.com (무료 플랜으로 충분)
2. **Worker 만들기**: 왼쪽 메뉴 *Workers & Pages* → *Create* → *Start with Hello World* → 이름 `reclaim-ai` → *Deploy*
3. **코드 붙여넣기**: *Edit code* → 기존 코드를 모두 지우고 `reclaim-ai-worker.js` 내용을 붙여넣기 → *Deploy*
4. **키 등록**: Worker 화면 *Settings* → *Variables and Secrets* → *Add*
   - Type **Secret**, Name `GEMINI_API_KEY`, Value = Google AI Studio에서 받은 키 → *Deploy*
   - Type **Secret**, Name `ANTHROPIC_API_KEY`, Value = Claude Console에서 받은 키 → *Deploy*
   - 둘 중 하나만 넣어도 됩니다. 넣은 쪽만 사이트의 모델 선택 버튼이 켜집니다.
   - (선택) Type Text, `GEMINI_MODEL` / `CLAUDE_MODEL` = 다른 모델 이름 (기본 gemini-4-hydrogen / claude-sonnet-5-5)
   - (선택) Type Text, `ALLOWED_ORIGIN` = 사이트 주소 (기본 `https://prettyapple03.github.io,https://mungim5556-ui.github.io` — 개인 포크와 팀 사이트, 쉼표로 여러 개)
5. **확인**: 브라우저에서 `https://reclaim-ai.<계정>.workers.dev` 를 열어 `{"ok":true,...,"providers":{"gemini":{"ready":true...},"claude":{"ready":true...}}}` 가 보이면 성공 (ready가 true인 모델만 사용 가능)
6. **사이트에 연결**: AI 추천 탭 → *AI 서버 설정* 에 Worker 주소를 넣고 저장.
   모든 방문자에게 기본으로 쓰게 하려면 `assets/data/ai-config.json` 의 `endpoint` 에 주소를 넣습니다.

## 안전장치

- 허용한 사이트(Origin)에서 온 요청만 받습니다.
- 모델은 서버에서 고정하고, 답 길이(32,768토큰)와 요청 크기(20MB, 도면 이미지 포함)에 상한이 있습니다.
- 무료 등급 키를 쓰면 한도를 넘어도 요금이 나가지 않고 요청만 거절됩니다.
- 키가 노출되면 Google AI Studio에서 그 키를 삭제하고 새 키를 Worker Secret에 다시 넣으세요.

## "User location is not supported" 오류가 날 때

한국 요청이 Cloudflare 홍콩 데이터센터로 가면 Gemini·Claude API가 위치를 이유로 거절합니다. Worker 실행 지역을 미국으로 고정하면 해결됩니다. `wrangler.toml`의 `[placement] region = "gcp:us-central1"`이 그 설정이고, 대시보드 편집기로는 지정할 수 없어 GitHub Actions(`.github/workflows/deploy-worker.yml`)로 배포합니다.

1. Cloudflare → 오른쪽 위 프로필 → **My Profile → API Tokens → Create Token → "Edit Cloudflare Workers" 템플릿** → Create → 토큰 복사
2. GitHub 저장소 → **Settings → Secrets and variables → Actions → New repository secret**
   - `CLOUDFLARE_API_TOKEN` = 1번 토큰
   - `CLOUDFLARE_ACCOUNT_ID` = Cloudflare Workers & Pages 화면 오른쪽의 Account ID
3. GitHub 저장소 → **Actions → Deploy AI Worker → Run workflow**
4. 이후 `worker/` 폴더가 바뀌면 자동으로 배포됩니다. 대시보드의 Secret(API 키)은 그대로 유지됩니다.
