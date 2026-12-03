# 인수인계: 부재별 처리 방식 조합 (plan-combinations 브랜치)

다른 AI나 사람이 이어서 수정할 때 먼저 읽을 문서. 기준 커밋: `b074162` (포크 main) → 변경 커밋 `5a2f46b`.

## 무엇이 바뀌었나
- 기존: 일괄 압쇄 vs 전면 분별해체, 2안 비교.
- 변경: 부재 그룹마다 분리/압쇄를 골라 만든 모든 조합(현재 3그룹 → 7조합)을 계산하고, 순비용이 가장 낮은 조합을 "추천 조합"으로 정한다. 비교 탭 아래쪽의 상세 내역·민감도·몬테카를로는 **추천 조합 vs 일괄 압쇄**로 계산한다.

## 핵심 코드 위치
| 파일 | 내용 |
|---|---|
| `assets/js/scenario.js` | `PLAN_GROUPS`(부재 그룹 정의), `planOf`, `planLabel`, `planExtra`(그룹별 추가 공수), `serviceInstalledTons`, `planOptions`(전 조합 계산·추천·파레토). `costScenario`는 `sel` 대신 `plan.finish / plan.services / plan.metal`로 분기. 반환값에 `plan`, `recovery`(고품질 회수율) 추가 |
| `assets/js/app.js` | `derive()`에서 `planOptions` 실행 → `q.plan = best.plan` → `compare()`. `planSection()`이 비교 탭 상단(결론·KPI·부재별 표·산점도·조합 표)을 그림 |
| `assets/js/charts.js` | `planScatter()` — 순비용 차이 × 회수율 산점도 |
| `assets/data/rates.json` | 가정 단가 2개 추가: `sel_service_pd_per_t`(4 인·일/t, 2~8), `sel_metal_pd_per_t`(0.05 인·일/t, 0.02~0.15) |
| `test/plan-options.test.js` | 조합 엔진 테스트 6개 |
| `test/engine.test.js` | 기존 전면 분별 세부 검증은 위 두 가정 단가를 0으로 두고 확인 |

## 그룹별 규칙
- **내장 마감재(finish)**: 보드·타일·목재·합성수지 분리 + 폐콘크리트 성상 80/18/2. 비용 = 기존 `selExtra`(분별 추가 품).
- **설비 배관·전선(services)**: 매립 구간 회수율 적용. 비용 = 설치 중량 × `sel_service_pd_per_t`.
- **철근·강재·비철(metal)**: 분별 고철·비철 회수율, 철골 절단은 분별 견적. 비용 = 금속 중량 × `sel_metal_pd_per_t`.
- 창호: 두 방식 공통 선철거(선택 항목 아님). 콘크리트 구조체: 모든 조합 압쇄.
- `q.plan`이 없으면 모든 그룹 분리(= 예전 전면 분별과 같은 계산) → 하위 호환.

## 그룹을 추가하려면
1. `PLAN_GROUPS`에 `{ key, label, on, off, detail }` 추가
2. `costScenario`에서 해당 자재의 분기를 `plan.<key>`로 바꾸기
3. `planExtra`에 추가 공수 넣기, `planOptions`의 `available`에 물량 유무 조건 넣기
4. 조합 수는 2^n − 1로 자동 증가

## 확인 방법
- 테스트: `node --test` (113개 통과)
- 로컬 실행: ES 모듈이라 파일 더블클릭(file://)으로는 안 열림. 폴더에서 `python -m http.server 8000` → http://localhost:8000
- 정적 파일 import에 `?v=plan-combo-20261203` 캐시 버전을 붙였다. scenario.js·charts.js를 다시 고치면 모든 import의 버전 문자열을 함께 바꿀 것

## 알려진 한계 / 다음 작업
- 가정 단가 2개는 근거 자료 없음(단가 탭에 "가정" 표시).
- 분별 추가 품을 "논문 표 차이 품"으로 바꾸면 내장재 분리 비용이 크게 늘어 추천 조합이 바뀜.
- 탄소 지표 미반영(배출계수 자료 없음).
- 인쇄 보고서(`report.js`)·내보내기에 "분별" 표현이 일부 남아 있음.
- 예시 IFC로는 브라우저 확인을 못 함(작업 환경에서 web-ifc CDN 차단). 면적 모드로만 확인.
