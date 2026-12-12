// 해체계획서 초안: 국토안전관리원 「해체계획서 작성 표준서식」의 항목 순서와 표 형식을 따라
// 사이트 분석 결과로 채운 A4 문서를 만든다. 사이트가 알 수 없는 값(지번, 시공사, 매설물 등)은
// 노란 칸으로 남겨 사용자가 새 창에서 직접 고친 뒤 인쇄·PDF로 저장한다.

const esc = v => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const num = (v, d = 0) => Number.isFinite(v) ? v.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d }) : "-";
const ck = (on, label) => `<span class="ck${on ? " on" : ""}">${esc(label)}</span>`;
const fill = (text = "현장 확인 후 작성") => `<span class="fill">${esc(text)}</span>`;
const auto = text => `<span class="auto">${text}</span>`;

export const STANDARD_FORM = "국토안전관리원 「해체계획서 작성 표준서식」";

// 허가·신고 구분 (건축물관리법 제30조: 연면적 500㎡ 미만·높이 12m 미만·지상지하 3개 층 이하면 신고)
export function permitKind({ area, height, floors, basement = 0 }) {
  if (!(area > 0) || !(height > 0) || !(floors > 0)) return { key: "unknown", label: "허가·신고 구분 확인 필요" };
  return area < 500 && height < 12 && floors + basement <= 3
    ? { key: "report", label: "신고대상" }
    : { key: "permit", label: "허가대상" };
}

// 공법 → 장비 계획 행 (규격·수량은 업체 선정 후 확정)
export function equipmentRows({ methods, mounted, wasteTons, structureDays }) {
  const rows = [];
  if (methods.has("crush") || methods.has("topple") || !methods.size)
    rows.push(["굴착기 + 압쇄기", mounted ? "소형(탑재용)" : "0.7㎥급 이상", "1대", "구조물 압쇄 해체·잔재물 상차"]);
  if (methods.has("mech")) rows.push(["굴착기 + 대형 브레이커", "1.0㎥급", "1대", "구조체 기계 해체"]);
  if (methods.has("cut")) {
    rows.push(["와이어쏘·다이아몬드 커터", "-", "1조", "구조 부재 블록 절단"]);
    rows.push(["크레인", "절단 블록 중량 검토 후 결정", "1대", "절단 부재 인양"]);
  }
  if (methods.has("blast")) rows.push(["발파 장비·화약류", "화약류 사용 허가 후 결정", "-", "지지 부재 발파 (전문업체)"]);
  if (mounted && !methods.has("cut")) rows.push(["크레인", "탑재 장비 양중용", "1대", "장비 상층 양중·하강"]);
  const trucks = wasteTons > 0 && structureDays > 0 ? Math.max(1, Math.ceil(wasteTons / 15 / structureDays)) : null;
  rows.push(["덤프트럭", "25.5t 이하", trucks ? `일일 최대 ${trucks}대` : "-", "폐기물 반출"]);
  rows.push(["살수 설비", "살수기·호스", "1식", "비산먼지 저감"]);
  return rows;
}

// IFC 부재 순서가 없을 때(면적 모드) 표준 작업 순서로 공기를 나눈다.
export function fallbackSequence({ floors = 1, plan = {}, totalDays = 30 }) {
  const pre = [["가시설 설치", 0.06], ["배관 차단·설비 철거", plan.services ? 0.06 : 0.03], ["내부 마감재 해체", plan.finish ? 0.12 : 0.06]];
  if (plan.metal) pre.push(["금속·비철 선행 분리", 0.05]);
  const post = [["해체잔재물 분리·반출", 0.08], ["부지 정리·가시설 해체", 0.05]];
  const preShare = pre.reduce((s, [, w]) => s + w, 0), postShare = post.reduce((s, [, w]) => s + w, 0);
  const structure = Math.max(0.3, 1 - preShare - postShare);
  const rows = [...pre, [`구조물 해체 (지상 ${floors}층 → 1층)`, structure], ...post];
  const days = Math.max(rows.length, Math.round(totalDays));
  let day = 0;
  return rows.map(([name, w], i) => {
    const d = i === rows.length - 1 ? Math.max(1, days - day) : Math.max(1, Math.round(days * w));
    const row = { name, startDay: day, days: d };
    day += d;
    return row;
  });
}

function gantt(tasks, totalDays) {
  const span = Math.max(1, totalDays);
  const cols = Math.min(span, 20), per = span / cols;
  const head = Array.from({ length: cols }, (_, i) => `<th class="g">${Math.round((i + 1) * per)}</th>`).join("");
  const rows = tasks.map(t => {
    const cells = Array.from({ length: cols }, (_, i) => {
      const a = i * per, b = (i + 1) * per;
      const on = t.startDay < b && t.startDay + t.days > a;
      return `<td class="g${on ? " gon" : ""}"></td>`;
    }).join("");
    return `<tr><td class="l">${esc(t.name)}</td><td class="c">${num(t.days)}</td>${cells}</tr>`;
  }).join("");
  return `<table class="form gantt"><thead><tr><th class="l">공정</th><th>일수</th>${head}</tr></thead><tbody>${rows}</tbody></table>
    <p class="note">※ 단위: 작업일 (총 ${num(span)}일, 일요일 제외). 날씨·폐기물 업체 배차 등에 따라 변경될 수 있음</p>`;
}

const section = (no, title, body) => `<h2>${no}. ${esc(title)}</h2>${body}`;
const sub = title => `<h3>○ ${esc(title)}</h3>`;

export function planDocument(x) {
  const b = x.building, kind = permitKind(b);
  const methods = new Set(Object.values(x.plan.structure));
  const has = k => methods.has(k);
  const tight = x.site === "tight" || x.site === "restricted";
  const total = x.waste.reduce((s, r) => s + r.tons, 0);
  const asb = x.asbestos;
  const today = x.date;

  const dw = x.drawings;
  const sheetName = n => ({ "RC-01": "경제성 비교 (공법 조합 vs 일괄 압쇄)", "RC-04": "부재별 해체 공법 3D · 범례" })[n] ?? "";
  const drawingList = dw?.list?.length ? `<section class="page">
    <h2 class="plain">별첨 도면 목록</h2>
    <table class="form"><thead><tr><th>도면번호</th><th>도면명</th><th>규격</th><th>관련 항목</th></tr></thead><tbody>
    ${dw.list.map(s => `<tr><td class="c">${esc(s.number)}</td><td>${esc(s.heading)}${sheetName(s.number) ? ` <small>${esc(sheetName(s.number))}</small>` : ""}</td><td class="c">A1 ${s.portrait ? "세로" : "가로"}</td><td>${
      s.number === "RC-01" ? "1. 공사 개요 · 종합 의견" : s.number === "RC-02" || s.number === "RC-03" ? "7. 해체공법 · 13. 폐기물 처리계획" : s.number === "RC-04" ? "7. 해체공법 · 10. 해체작업 순서" : "7. 해체공법 · 10. 해체작업 순서 (층별)"}</td></tr>`).join("")}
    </tbody></table>
    <p class="note">※ 사이트 내보내기의 ‘PDF (A1)’와 같은 도면입니다. 인쇄 시 A1 규격으로 출력되며, 화면에는 축소해서 보여줍니다. Revit에서도 같은 번호의 시트로 만들어집니다.</p>
    ${fill("건축물대장 · 배치도(대지 경계·인접 건물) · 조직도는 별도 첨부")}
  </section>` : "";
  const attach = dw?.html ? `${drawingList}<div class="rc-attach">${dw.html}</div>` : "";
  const ref = dw?.list?.length ? dw.list.filter(s => /^RC-(0[4-9]|[1-9]\d)$/.test(s.number)).map(s => s.number) : [];
  const refText = ref.length ? `별첨 도면 ${ref[0]}${ref.length > 1 ? `~${ref[ref.length - 1]}` : ""} 참조` : "별첨 도면 참조";

  const checklistRows = [
    ["(1) 일반사항", "(가) 건축물 개요", true], ["", "(나) 공사 개요", true], ["", "(다) 시공업체 정보", false],
    ["(2) 건축물 주변조사", "", true], ["(3) 지하매설물 조사 및 조치계획", "", true], ["(4) 지하건축물 조사 및 조치계획", "", b.basement > 0],
    ["(5) 해체 대상건축물 조사", "(가) 기본 조사", true], ["", "(나) (필요시)추가 조사", false],
    ["(6) 유해물질 및 환경공해 조사", "(가) 기관석면조사", true], ["", "(나) 유해물질 및 환경공해 유무", true], ["", "(다) 소음, 진동, 비산먼지 및 인근지역 피해 가능성 등 조사", true],
    ["(7) 해체공법", "", true], ["(8) 장비사용계획", "", true], ["(9) 가시설물 설치계획", "", true], ["(10) 해체작업 순서", "", true],
    ["(11) 구조안전계획", "(가) 구조안전성 검토 및 보강 필요 여부", true], ["", "(나) (필요시)구조보강계획", x.mounted],
    ["(12) 안전관리계획", "(가) 안전관리 대상별 조치계획", true], ["", "(나) 안전시설물 등 설치계획", true],
    ["(13) 환경관리계획", "(가) 소음·진동 등의 관리", true], ["", "(나) 폐기물 처리계획", true], ["(14) 부지정리", "", true],
  ];

  const cover = `<section class="page cover">
    <p class="addr">${x.location ? esc(x.location) : fill("대지위치")}</p>
    <h1 contenteditable="true">${esc(x.title)}<br>해체공사</h1>
    <p class="date">${esc(today.slice(0, 7).replace("-", ". "))}.</p>
    <div class="cover-kind"><b>${kind.key === "report" ? "소규모 해체공사(신고대상) 해체계획서" : kind.key === "permit" ? "해체공사(허가대상) 해체계획서" : "해체계획서"}</b>
      <p>「본 해체계획서는 ${STANDARD_FORM}${kind.key === "report" ? "(신고용)" : kind.key === "permit" ? "(허가용)" : ""}을 참고하여 작성하였음」</p></div>
    <p class="maker">작성 도구: ReClaim (BIM 기반 해체 공법 분석) · 초안 작성일 ${esc(today)}</p>
  </section>`;

  const check = `<section class="page">
    <h2 class="plain">■ 해체계획서 작성항목 점검표</h2>
    <table class="form compact"><thead><tr><th colspan="2">작성항목</th><th>작성</th><th>해당없음</th><th>비고</th></tr></thead><tbody>
    ${checklistRows.map(([a, s, on]) => `<tr><td class="l">${esc(a)}</td><td class="l">${esc(s)}</td><td class="c">${ck(on, "")}</td><td class="c">${ck(!on, "")}</td><td></td></tr>`).join("")}
    </tbody></table>
    <table class="form compact"><thead><tr><th>별첨 서류</th><th>작성</th><th>해당없음</th><th>비고</th></tr></thead><tbody>
      <tr><td class="l">1. 건축물 대장</td><td class="c">${ck(true, "")}</td><td class="c">${ck(false, "")}</td><td>${fill("발급 후 첨부")}</td></tr>
      <tr><td class="l">2. 해체계획서 검토자 자격증 사본</td><td class="c">${ck(kind.key !== "report", "")}</td><td class="c">${ck(kind.key === "report", "")}</td><td></td></tr>
      <tr><td class="l">3. 석면조사 결과서</td><td class="c">${ck(asb !== "absent", "")}</td><td class="c">${ck(asb === "absent", "")}</td><td></td></tr>
      <tr><td class="l">4. 구조안전성 검토 보고서</td><td class="c">${ck(x.mounted, "")}</td><td class="c">${ck(!x.mounted, "")}</td><td>${x.mounted ? "장비 탑재" : ""}</td></tr>
      <tr><td class="l">5. 해체공법 분석 결과 (ReClaim)</td><td class="c">${ck(true, "")}</td><td class="c">${ck(false, "")}</td><td>별첨</td></tr>
    </tbody></table>
  </section>`;

  const general = section(1, "일반사항", `${sub("건축물 개요")}
    <table class="form kv"><tbody>
      <tr><th>현장 소재지</th><td colspan="3">${x.location ? esc(x.location) + " " : ""}${fill("지번 입력")}</td></tr>
      <tr><th>연 면 적</th><td>${auto(b.area ? num(b.area, 2) + "㎡" : "-")}</td><th>구조형식</th><td>${auto(esc(b.structureLabel))}</td></tr>
      <tr><th>건축물 높이</th><td>${b.height ? auto(num(b.height, 1) + "m") : fill("높이 입력")}</td><th>주 용 도</th><td>${auto(esc(b.usage || "-"))}</td></tr>
      <tr><th>규 모<br>(층수, 건물 수)</th><td>${auto(`지상 ${b.floors ?? "-"}층${b.basement ? ` / 지하 ${b.basement}층` : ""}`)}, ${fill("1개 동")}</td><th>기 타</th><td>${auto(`콘크리트 약 ${num(b.concreteM3)}㎥ (${x.source})`)}</td></tr>
    </tbody></table>
    ${sub("공사 개요")}
    <table class="form kv"><tbody>
      <tr><th>공사기간</th><td>${auto(`약 ${num(x.days)}작업일`)} ${fill("착공일 입력")}</td><th>공사금액</th><td>${auto(`약 ${num(x.costManwon)}만 원`)}<br><small>ReClaim 산정 순비용(처리비·매각수익 포함, 석면 제외)</small></td></tr>
      <tr><th>해체범위</th><td>${ck(true, "전체")} ${ck(false, "일부")}<br>(해체 연면적: ${auto(b.area ? num(b.area, 2) + "㎡" : "-")})</td><th>해체공법</th><td>${auto(esc(x.plan.methodText))}</td></tr>
    </tbody></table>
    ${sub("시공업체 정보(선정되었을 경우)")}
    <table class="form kv"><tbody>
      <tr><th>회 사 명</th><td>${fill("시공사 선정 후 작성")}</td><th>사업자 번호</th><td>${fill("시공사 선정 후 작성")}</td></tr>
      <tr><th>대 표 자</th><td colspan="3">${fill("시공사 선정 후 작성")}</td></tr>
    </tbody></table>
    ${sub("예정공정표")}
    ${gantt(x.sequence, x.days)}`);

  const surround = section(2, "건축물 주변조사", `${sub("조사 현황")}
    <table class="form"><thead><tr><th>구 분</th><th>조사 결과</th><th>조치 필요 여부</th></tr></thead><tbody>
      <tr><td>인접건축물</td><td class="c">${ck(tight, "유")} ${ck(!tight, "무")}</td><td>${ck(tight, "필요")} ${ck(false, "불필요")} ${ck(false, "해당없음")}<br>(사유: ${tight ? auto("협소·도심 대지로 입력됨 — 인접 건물 측 가시설·계측 검토") : fill()})</td></tr>
      <tr><td>차량 및 보행자 도로,<br>공공이용시설물</td><td class="c">${ck(true, "유")} ${ck(false, "무")}</td><td>${ck(true, "필요")} ${ck(false, "불필요")} ${ck(false, "해당없음")}<br>(사유: ${auto("장비 진·출입 시 신호수 안전 통제")})</td></tr>
      <tr><td>옹벽이나 사면</td><td class="c">${ck(false, "유")} ${ck(false, "무")}</td><td>${ck(false, "필요")} ${ck(false, "불필요")} ${ck(false, "해당없음")}<br>(사유: ${fill()})</td></tr>
      <tr><td>가공선(전기,통신 등)</td><td class="c">${ck(false, "유")} ${ck(false, "무")}</td><td>${ck(false, "필요")} ${ck(false, "불필요")} ${ck(false, "해당없음")}<br>(사유: ${fill()})</td></tr>
    </tbody></table>
    ${sub("인접건축물 현황")}
    <table class="form"><thead><tr><th>No.</th><th>지번</th><th>층수</th><th>구조</th><th>용도</th><th>이격거리</th></tr></thead><tbody>
      <tr><td class="c">1</td><td>${fill("")}</td><td>${fill("")}</td><td>${fill("")}</td><td>${fill("")}</td><td>${fill("")}</td></tr>
    </tbody></table>`);

  const utilities = ["상수관", "우/오수관", "도시가스", "난방배관", "통신관", "전력관", "CCTV 등 각종 케이블"];
  const under = section(3, "지하매설물 조사 및 조치 계획", `${sub("조사 현황 및 조치 계획")}
    <table class="form"><thead><tr><th>구분</th><th>조사 결과</th><th>관계기관 사전협의</th><th>조치 계획</th><th>조치 여부</th></tr></thead><tbody>
    ${utilities.map((u, i) => `<tr><td>${u}</td><td class="c">${ck(false, "유")} ${ck(false, "무")}</td><td class="c">${ck(false, "완료")} ${ck(false, "미완료")}</td>${i === 0 ? `<td rowspan="${utilities.length}">${auto("해체 착수 전 각 관리기관과 협의하여 인입 배관·선로를 차단·철거한다.")}<br>${fill("현장 조사 결과 입력")}</td>` : ""}<td class="c">${ck(false, "완료")} ${ck(false, "미완료")}</td></tr>`).join("")}
    </tbody></table>`)
    + section(4, "지하건축물 조사 및 조치 계획", `${sub("조사 현황 및 조치")}
    <table class="form kv"><tbody><tr><th>지하층 해체 여부</th><td>${b.basement > 0 ? auto(`지하 ${b.basement}개 층 해체 — 흙막이·되메우기, 인접 지반 침하·지하수 처리 계획 필요`) : auto("지하층 해체 공사 예정 없음")}</td></tr>
    <tr><th>5.0m 이내 지하건축물<br>(하수박스·지하철·공동구 등)</th><td>${fill()}</td></tr></tbody></table>`);

  const target = section(5, "해체 대상건축물 조사", `${sub("기본 조사")}
    <table class="form"><thead><tr><th>조사 항목</th><th>조사 결과</th><th>조치 계획</th></tr></thead><tbody>
      <tr><td>설계도서와 현장 조사 결과와의 일치 여부</td><td>${auto(x.source.includes("IFC") ? "BIM(IFC) 모델의 부재·물량으로 검토함" : "연면적 원단위로 물량을 추정함")} ${fill("현장 대조 결과")}</td><td>${fill("")}</td></tr>
      <tr><td>이종재료 접합부 등 구조적 취약부</td><td>${fill()}</td><td>${fill("")}</td></tr>
      <tr><td>해체 시 박락 우려가 있는 내·외장재 유무</td><td>${auto(`내장 마감재 약 ${num(x.finishTons, 1)}t (모델·원단위 산정)`)}</td><td>${auto(x.plan.finish ? "구조체 해체 전 인력으로 선행 해체·분리 반출" : "구조체 해체 시 함께 압쇄")}</td></tr>
      <tr><td>전기, 소방 및 설비계통의 상세</td><td>${fill()}</td><td>${auto(x.plan.services ? "설비 배관·전선 선행 분리 회수" : "인입 차단 후 구조체와 함께 해체")}</td></tr>
      <tr><td>그 밖에 추가적으로 조치가 필요한 사항</td><td colspan="2">${x.must.length ? auto(esc(x.must.join(" / "))) : fill("특이사항 없음")}</td></tr>
    </tbody></table>
    ${sub("추가 조사(설계도서가 없는 건축물에 대해 구조안전성 검토를 하는 경우)")}
    <p>${ck(!x.mounted, "해당없음")} ${x.mounted ? auto("장비 탑재 해체로 구조안전성 검토 대상 — 변위·변형, 구조체 강도, 철근배근 상태 조사 필요") : ""}</p>`);

  const hazard = section(6, "유해물질 및 환경공해 조사", `${sub("기관석면조사")}
    <table class="form kv"><tbody>
      <tr><th>조사 대상</th><td>${ck(true, "대상(석면조사결과 별첨)")} ${ck(false, "비대상(조사생략 대상 증빙 별첨)")}</td></tr>
      <tr><th>석면 검출 여부</th><td>${ck(asb === "present", "검출")} ${ck(asb === "absent", "미검출")} ${asb == null || asb === "unknown" ? fill("조사 결과 입력") : ""}</td></tr>
      <tr><th>석면 해체·제거 여부</th><td>${ck(false, "완료 (석면해체·제거 완료보고서 별첨)")} ${ck(asb === "present", "미완료")}${asb === "present" ? auto(" — 본 해체 착수 전 석면해체·제거업자가 선행 제거") : ""}</td></tr>
    </tbody></table>
    ${sub("유해물질 및 환경공해 유·무")}
    <table class="form"><thead><tr><th>구 분</th><th>유</th><th>무</th><th>조치 계획</th></tr></thead><tbody>
    ${["설비시설 등의 폐수", "독성화학물질", "가연성 물질", "폭발 위험물질", "지하유류탱크", "오염토"].map((t, i) => `<tr><td>${t}</td><td class="c">${ck(false, "")}</td><td class="c">${ck(false, "")}</td>${i === 0 ? `<td rowspan="6">${fill("현장조사 결과 입력")}</td>` : ""}</tr>`).join("")}
    </tbody></table>
    ${sub("소음, 진동, 비산먼지 및 인근지역 피해 가능성 등 조사")}
    <table class="form kv"><tbody>
      <tr><th>피해 가능성 유무</th><td>${ck(true, "유")} ${ck(false, "무")}</td></tr>
      <tr><th>피해 종류</th><td>${ck(true, "소음")} ${ck(has("crush") || has("mech") || has("blast") || has("topple"), "진동")} ${ck(true, "비산먼지")}</td></tr>
      <tr><th>조치 계획</th><td>${auto(`해체 작업 중 살수를 충분히 실시하고 가설울타리·방진막을 설치한다.${has("cut") ? " 절단공법 적용 부재는 저소음·저진동으로 해체한다." : ""}${has("blast") ? " 발파 시 진동 영향 평가와 대피·통제 계획을 수립한다." : ""}${tight ? " 인접 건물 측은 소음·진동을 계측한다." : ""}`)}</td></tr>
    </tbody></table>`);

  const methodRows = x.plan.groups.map(g => `<tr><td>${esc(g.label)}</td><td>${auto(esc(g.method))}</td><td>${esc(g.detail)}</td></tr>`).join("");
  const method = section(7, "해체공법", `${sub("해체대상별 해체공법 및 방법")}
    <table class="form kv"><tbody>
      <tr><th>내부 마감재</th><td>${ck(x.plan.finish, "인력해체")} ${ck(!x.plan.finish, "장비해체")} ${ck(false, "기타")}</td></tr>
      <tr><th>외부 마감재</th><td>${ck(false, "인력해체")} ${ck(true, "장비해체")} ${ck(false, "기타")}</td></tr>
      <tr><th>구조체</th><td>${ck(has("crush"), "압쇄공법")} ${ck(has("cut"), "절단공법")} ${ck(false, "인력해체")} ${ck(has("mech") || has("topple") || has("blast"), `기타 (${["mech", "topple", "blast"].filter(has).map(k => x.methodLabel(k)).join("·") || "  "})`)}</td></tr>
      <tr><th>그 외</th><td>${x.plan.metal ? auto("철근·강재·비철 선행 분리 후 매각") : "-"}</td></tr>
    </tbody></table>
    ${sub("부재별 적용 공법 (BIM 분석 결과)")}
    <table class="form"><thead><tr><th>부재 그룹</th><th>적용 공법</th><th>방법</th></tr></thead><tbody>${methodRows}</tbody></table>
    <p class="note">※ 부재별 공법 3D·층별 평면도는 ${refText}, 부재별 처리 결과는 RC-02·RC-03 참조</p>
    <p class="note">※ 조합 선정 기준: ${esc(x.plan.basis)} · 일괄 압쇄 대비 ${esc(x.plan.delta)}</p>`);

  const equip = section(8, "장비사용 계획", `${sub("장비사용 개요 및 동선계획")}
    <table class="form"><thead><tr><th>사용장비</th><th>규격(기종명)</th><th>수량</th><th>용도</th><th>비고</th></tr></thead><tbody>
    ${x.equipment.map(([a, s, n, u]) => `<tr><td>${esc(a)}</td><td>${auto(esc(s))}</td><td class="c">${auto(esc(n))}</td><td>${esc(u)}</td><td>${fill("")}</td></tr>`).join("")}
    </tbody></table>
    <table class="form kv"><tbody><tr><th>장비 이동동선 계획</th><td>${x.mounted ? auto("크레인으로 장비를 옥상층에 양중한 뒤 상층부터 해체하며 하강한다.") : auto("지상 장비가 건물 외곽을 따라 이동하며 상층부터 해체한다.")} ${fill("진·출입구 위치 입력")}</td></tr></tbody></table>`);

  const temp = section(9, "가시설물 설치계획", `${sub("설치계획")}
    <table class="form kv"><tbody><tr><th>가시설물<br>(해당경우 √)</th><td>
      ${ck(true, "방진막 (패널, 항공마대 등)")}<br>${ck(x.scaffold, "비계 (외줄비계)")}<br>${ck(true, "가설울타리 (EGI, RPP 등)")}<br>
      ${ck(b.floors >= 3 || tight, "낙하물 방지시설")}<br>${ck(tight, "보행자 보호시설")}<br>${ck(x.plan.finish && b.floors >= 3, "잔재물 낙하슈트")}<br>${ck(b.basement > 0, "흙막이")}
    </td></tr><tr><th>설치 위치도</th><td>${fill("배치도 첨부")}</td></tr></tbody></table>`);

  const order = section(10, "해체작업 순서", `${sub("해체 공정 및 순서도")}
    <table class="form kv"><tbody><tr><th>대상 공정<br>(해당경우 √)</th><td>
      ${ck(true, "가시설 설치")}<br>${ck(true, "수도 등 배관 차단")}<br>${ck(true, "내부 마감재 해체")}<br>${ck(true, "외부 마감재 해체")}<br>
      ${ck(x.mounted, "구조 보강")}<br>${ck(true, "구조물 해체")}<br>${ck(true, "해체잔재물 분리·배출")}<br>${ck(true, "부지 정리")}<br>${ck(true, "가시설 해체")}
    </td></tr></tbody></table>
    <table class="form"><thead><tr><th>순서</th><th>작업</th><th>작업일</th>${x.sequenceDates ? "<th>시작</th><th>종료</th>" : ""}</tr></thead><tbody>
    ${x.sequence.map((t, i) => `<tr><td class="c">${i + 1}</td><td>${esc(t.name)}</td><td class="c">${num(t.days)}</td>${x.sequenceDates ? `<td class="c">${esc(t.start)}</td><td class="c">${esc(t.end)}</td>` : ""}</tr>`).join("")}
    </tbody></table>
    <p class="note">※ 구조체는 상층부터 하층으로, 각 층은 슬래브 → 보 → 벽체 → 기둥 순으로 수평부재를 먼저 해체한다. 공법별 부재 위치는 ${refText}</p>`);

  const safety = section(11, "구조안전계획", `${sub("구조안전성 검토")}
    <table class="form kv"><tbody><tr><th>구조안전성 검토</th><td>${ck(x.mounted, "검토")} ${ck(!x.mounted, "미검토")}<br>사유: ${auto(x.mounted
      ? "장비를 상층 슬래브에 탑재하므로 「건축물 해체계획서의 작성 및 감리업무 등에 관한 기준」 제13조에 따라 구조안전성 검토 보고서를 첨부한다."
      : "장비 탑재 현장이 아니므로 「건축물 해체계획서의 작성 및 감리업무 등에 관한 기준」 제13조제2항에 따라 구조안전성 검토 대상이 아님")}</td></tr></tbody></table>
    ${sub("구조보강 계획")}
    <table class="form kv"><tbody><tr><th>보강 부재<br>(해당경우 √)</th><td>${ck(x.mounted, "잭서포트")} ${ck(x.mounted, "동바리")} ${ck(false, "H 형강")} ${ck(!x.mounted, "해당없음")}</td></tr>
    <tr><th>보강 계획</th><td>${x.mounted ? auto("장비 하중이 실리는 하부 2개 층 이상에 동바리·잭서포트를 설치한다.") + " " + fill("구조 검토 결과 반영") : "-"}</td></tr></tbody></table>`);

  const safe = section(12, "안전관리대책", `${sub("안전관리 대상별 조치 계획")}
    <table class="form kv"><tbody>
      <tr><th>해체작업자</th><td>${ck(true, "해체잔재물 낙하구간 출입통제 또는 방호시설 설치")}<br>${ck(b.floors >= 2, "작업자 추락 방지 시설 설치")}<br>${ck(true, "해체공사 중 건축물 내부 이동을 위한 안전통로 확보")}<br>${ck(true, "작업자 대상의 안전보호구 지급")}<br>${ck(true, "장비운전원 등 작업자 대상의 안전교육")}</td></tr>
      <tr><th>인접 건축물</th><td>${ck(tight, "인접 건축물 측 가시설 설치")}<br>${ck(tight || has("blast"), "인접 건축물 계측관리 실시")}<br>${ck(b.basement > 0, "(지하층 해체 시) 주변 지반 영향에 대한 안전성 검토 및 조치")}<br>${ck(tight, "(해체잔재물 외부 낙하 시) 잔재물 파편 방호시설 설치")}</td></tr>
      <tr><th>주변 통행·보행자</th><td>${ck(true, "유도원 및 교통 안내원 배치")}<br>${ck(true, "보행자 및 차량 통행을 위한 안전시설물 설치")}<br>${ck(false, "주변 버스정류장 등 공공이용시설물의 이동 또는 안전시설물 설치")}</td></tr>
      <tr><th>화재 및 폭발물</th><td>${ck(true, "소화기, 방화사, 방화수 등 배치")}<br>${ck(has("cut"), "화재감시자 배치")}<br>${ck(has("blast"), "위험물저장소 설치")}</td></tr>
    </tbody></table>
    ${sub("안전시설물 등 설치계획")}
    <p>${ck(true, "안전통로")} ${ck(b.floors >= 3 || tight, "낙하물방지망")} ${ck(b.floors >= 2, "추락방지망")} ${ck(b.floors >= 2, "안전대부착설비")} ${ck(true, "라바콘")} ${ck(true, "신호수")} ${ck(true, "표지판")} ${ck(tight || has("blast"), "계측기")} ${ck(true, "소화기")} ${ck(has("blast"), "위험물저장소")}</p>`);

  const wasteRows = x.waste.map(r => `<tr><td>${esc(r.label)}</td><td class="r">${num(r.tons, 1)}</td><td>${auto(esc(r.route))}</td></tr>`).join("");
  const env = section(13, "환경관리계획", `${sub("소음·진동 등의 관리")}
    <table class="form kv"><tbody>
      <tr><th>소음·진동<br>방지대책</th><td>${ck(has("cut"), "저소음, 저진동 장비 사용 (절단공법)")}<br>${ck(false, "해체 잔재물 투하에 의한 소음·진동 저감 시설 설치")}<br>${ck(true, "가설울타리(방음벽) 설치")}<br>${ck(true, "작업시간 준수(공휴일, 주말 및 평일 오후 5시 이후, 오전 8시 전 작업 금지)")}</td></tr>
      <tr><th>비산먼지<br>방지대책</th><td>${ck(true, "건축물 해체 작업 시 살수 실시")}<br>${ck(total >= 100, "세륜기 설치")}<br>${ck(true, "가설비계 및 방진막 등 설치")}</td></tr>
      <tr><th>폐수로 인한 수질 및<br>토양오염 방지대책</th><td>${ck(false, "가배수로(임시 측구 등) 설치")}<br>${ck(false, "침사 및 응집시설 설치")}</td></tr>
      <tr><th>민원관리</th><td>${ck(tight, "착공 전 주민대상 사전 설명회 실시")}<br>${ck(true, "피해발생 시 원상복구 등 보상")}</td></tr>
    </tbody></table>
    ${sub("폐기물 처리계획")}
    <table class="form kv"><tbody>
      <tr><th>건설폐기물 배출<br>신고 대상 여부</th><td>${ck(total >= 5, "대상(5톤 이상)")} ${ck(total < 5, "비대상")} — ${auto(`발생량 약 ${num(total, 0)}t`)}</td></tr>
      <tr><th>폐기물 배출계획</th><td>${ck(total < 5, "자가 처리")}<br>${ck(total >= 5, "건설폐기물 처리업체에 위탁하여 처리")}</td></tr>
      <tr><th>폐기물 적치장소</th><td>${ck(true, "현장 부지 내")} ${ck(false, "타 대지")}<br>${x.plan.finish || x.plan.metal ? auto("성상별 분리 적치 공간을 확보하고 방진덮개를 설치한다.") : auto("방진덮개 설치 및 살수")}</td></tr>
    </tbody></table>
    <table class="form"><thead><tr><th>성상</th><th>발생량(t)</th><th>처리 방법</th></tr></thead><tbody>${wasteRows}
      <tr class="sum"><td>합계</td><td class="r">${num(total, 1)}</td><td>${auto(`고품질 회수율 ${num(x.recoveryPct, 1)}% · 순수 폐콘크리트 ${num(x.purePct, 0)}%`)}</td></tr></tbody></table>
    <p class="note">※ 발생량은 ${esc(x.source)} 기준 산정값이며, 실제 계근량은 늘어날 수 있으므로 처리 용역 물량에 여유를 둔다 (사례: 설계 550t → 실적 792t).</p>`);

  const site = section(14, "부지정리", `${sub("조치 계획")}
    <p>${ck(true, "전체 부지에 해체 폐기물 유·무 확인")}<br>${ck(true, "평탄작업 및 배수로 정비")}<br>${ck(tight, "보도, 통행로, 기타 인접건물 접근로 등 복구")}</p>`);

  const opinion = `<h2 class="plain">※ 작성자 종합 의견</h2>
    ${[["인접건축물 영향", tight ? "협소·도심 대지이므로 인접 건물 측 가시설을 설치하고 소음·진동을 계측하며, 지속적으로 살수하여 피해를 최소화한다." : "가설울타리 설치와 지속적인 살수로 인접건축물 피해를 최소화한다."],
      ["주변 보행자 및 차량 통행 시 영향", "장비 진·출입 시 신호수를 배치하고 보행자 통로를 분리한다."],
      ["진동·소음 및 분진 발생 영향", `가설울타리·방진막을 설치하고 살수를 실시한다.${has("cut") ? " 절단공법 부재는 저진동으로 해체한다." : ""}`],
      ["해체 공법 선정 의견", x.opinion]].map(([t, v]) => `${sub(t)}<table class="form kv"><tbody><tr><th>관리방안</th><td>${auto(esc(v))}</td></tr></tbody></table>`).join("")}
    ${x.checks.length ? `${sub("착공 전 확인 사항 (AI 체크리스트)")}<ul class="checks">${x.checks.map(c => `<li><b>${esc(c.title)}</b> — ${esc(c.detail)} <small>(${esc(c.basis)})</small></li>`).join("")}</ul>` : ""}`;

  const body = `${cover}${check}
    <section class="page">${general}</section>
    <section class="page">${surround}${under}</section>
    <section class="page">${target}${hazard}</section>
    <section class="page">${method}${equip}</section>
    <section class="page">${temp}${order}</section>
    <section class="page">${safety}${safe}</section>
    <section class="page">${env}${site}</section>
    <section class="page">${opinion}</section>${attach}`;

  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(x.title)} 해체계획서 (초안)</title>${dw?.css ? `<link rel="stylesheet" href="${esc(dw.css)}">` : ""}<style>${CSS}</style></head>
  <body><div class="topbar no-print"><b>해체계획서 초안</b><span>${STANDARD_FORM} 항목 순서 · <i class="fill">노란 칸</i>은 현장 확인 후 직접 입력, <i class="auto">파란 글자</i>는 ReClaim 분석값입니다. 글자를 눌러 고치고, 체크 칸은 눌러서 바꿉니다.</span>
    <button onclick="window.print()">인쇄 · PDF 저장</button><button id="save">HTML로 저장</button></div>
  <main contenteditable="true" spellcheck="false">${body}</main>
  <script>
    document.addEventListener("click", e => { const c = e.target.closest(".ck"); if (c) { e.preventDefault(); c.classList.toggle("on"); } });
    document.getElementById("save").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["<!DOCTYPE html>" + document.documentElement.outerHTML], { type: "text/html" })); a.download = document.title + ".html"; a.click(); };
  </script></body></html>`;
}

const CSS = `
@page a4doc { size: A4; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; background: #e9e9e7; font-family: "맑은 고딕", "Malgun Gothic", "Noto Sans KR", sans-serif; color: #111; font-size: 10pt; }
.topbar { position: sticky; top: 0; z-index: 5; display: flex; gap: 12px; align-items: center; padding: 10px 16px; background: #1d2026; color: #fff; font-size: 13px; }
.topbar span { flex: 1; color: #cfd3d8; }
.topbar button { border: 0; border-radius: 6px; padding: 8px 14px; background: #e8641e; color: #fff; font-weight: 700; cursor: pointer; }
.topbar button#save { background: #4a505a; }
main { outline: none; }
.page { page: a4doc; width: 210mm; min-height: 297mm; margin: 12px auto; padding: 16mm 15mm; background: #fff; box-shadow: 0 1px 6px rgba(0,0,0,.15); page-break-after: always; break-after: page; }
.cover { display: flex; flex-direction: column; justify-content: center; text-align: center; }
.cover .addr { font-size: 16pt; margin: 0 0 6mm; }
.cover h1 { font-size: 30pt; line-height: 1.35; margin: 0 0 30mm; }
.cover .date { font-size: 16pt; margin: 0 0 40mm; }
.cover-kind { border: 1.5px solid #111; padding: 8mm; }
.cover-kind b { font-size: 16pt; }
.cover-kind p { margin: 4mm 0 0; font-size: 9.5pt; }
.cover .maker { margin-top: 20mm; font-size: 9pt; color: #555; }
h2 { font-size: 14pt; margin: 0 0 3mm; padding-top: 2mm; }
h2 + h3, h2.plain { margin-top: 0; }
section h2:not(:first-child) { margin-top: 8mm; }
h3 { font-size: 11pt; margin: 5mm 0 2mm; }
table.form { width: 100%; border-collapse: collapse; margin: 0 0 3mm; }
table.form th, table.form td { border: 1px solid #555; padding: 1.6mm 2mm; vertical-align: middle; line-height: 1.5; }
table.form th { background: #f0f0f0; font-weight: 700; text-align: center; }
table.kv th { width: 27%; }
table.compact th, table.compact td { padding: 1mm 2mm; line-height: 1.35; }
td.c { text-align: center; white-space: nowrap; }
td.r { text-align: right; }
td.l, th.l { text-align: left; }
tr.sum td { font-weight: 700; background: #fafafa; }
table.gantt th.g, table.gantt td.g { width: auto; padding: 0; font-size: 7pt; text-align: center; }
table.gantt td.g { height: 6mm; }
table.gantt td.gon { background: #e8641e; }
table.gantt td.l { white-space: nowrap; font-size: 9pt; }
.ck { cursor: pointer; white-space: nowrap; margin-right: 3mm; }
.ck::before { content: "☐"; margin-right: 1mm; font-size: 11pt; }
.ck.on::before { content: "☑"; }
.fill { background: #fff3a6; padding: 0 1mm; }
.auto { color: #0b4f9c; }
.note { font-size: 8.5pt; color: #444; margin: 1mm 0 3mm; }
ul.checks { margin: 0; padding-left: 5mm; line-height: 1.6; }
ul.checks small { color: #666; }
figure { margin: 4mm 0; text-align: center; }
figure img { max-width: 100%; max-height: 230mm; border: 1px solid #ccc; }
figure.plan svg { width: 100%; height: auto; max-height: 240mm; }
figcaption { font-size: 9pt; color: #444; margin-top: 2mm; }
small { font-size: 8pt; color: #555; }
.rc-attach { display: block; }
@media screen { .rc-attach .rp-sheet { zoom: 0.25; margin: 12px auto; box-shadow: 0 1px 6px rgba(0,0,0,.15); } }
@media print {
  body { background: #fff; }
  .no-print { display: none !important; }
  .page { margin: 0; box-shadow: none; min-height: 0; }
  .cover { min-height: 297mm; }
  table.form tr, h3, figure { break-inside: avoid; }
  h3 { break-after: avoid; }
  .fill { background: none; border-bottom: 1px dotted #999; }
  .auto { color: inherit; }
}`;
