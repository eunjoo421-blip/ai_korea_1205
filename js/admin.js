/* 교수자 관리 화면
 * - 교과목 등록(단계별)·편집·공개, 과목별 수강생·신청·공지·출석·과제·AI 검토 관리
 * - 과목별 엑셀(.xlsx) 내보내기, 공개 콘텐츠 설정 파일 저장·불러오기
 * 관리자 여부는 서버가 판단합니다(운영: profiles.role = 'admin' + RLS). 브라우저에는 비밀번호·키가 없습니다. */
(function () {
  "use strict";
  const { $, $$, esc, toast, busy, fmtDT, fmtDate, hm, ymd, now, buildCourse, packCourse, DAYS } = App;
  const root = $("#adminApp");
  const TARGET = 3; // 이번 학기 등록 목표 교과목 수
  const S = { cid: null, tab: "overview", view: "course", wizard: null, reviewFilter: "pending", attSession: null, assignSel: null, importPreview: null, enFilter: "전체", lastSavedNew: null };
  const STEPS = ["기본 정보", "일정·신청·출석", "주차 계획", "과제·자가 점검", "참여·안내·AI", "검토·공개"];
  const db = () => App.db;
  const course = () => App.courseById(S.cid, true);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const lines = (s) => String(s || "").split("\n").map((x) => x.trim()).filter(Boolean);
  const splitBar = (s) => s.split("|").map((x) => x.trim());
  const dtLocal = (d) => (d ? `${ymd(d)}T${hm(d)}` : "");
  const fromLocal = (s) => (s ? s.replace("T", " ") : "");
  App.petals($(".admin-petals"), 14); // 대문과 같은 벚꽃잎 배경

  /* ---------- 상단 사용자 표시 ---------- */
  function renderUser() {
    const u = App.auth && App.auth.user();
    $("#adminUser").innerHTML = `${App.db && App.db.mode === "demo" ? '<span class="pill pill--warn">데모 모드</span>' : '<span class="pill pill--ok">운영 모드</span>'}
      ${u ? `<span class="small">${esc(u.email)} ${u.role === "admin" ? '<span class="pill pill--purple">관리자</span>' : ""}</span> <button class="link-btn" data-logout>로그아웃</button>` : ""}
      <a class="link-btn" href="index.html">사이트 보기 ↗</a>`;
  }
  document.addEventListener("click", async (e) => { if (e.target.closest("[data-logout]")) { await App.auth.signOut(); toast("로그아웃되었습니다."); } });

  /* ---------- 진입 ---------- */
  async function route() {
    renderUser();
    if (App.bootError) { root.innerHTML = `<div class="boot-error">⚠️ ${esc(App.bootError)}</div>`; return; }
    const u = App.auth.user();
    if (!u) {
      App.renderLogin(root, {
        title: "교수자 로그인", icon: "👩‍🏫",
        desc: "관리자 권한이 있는 계정의 이메일로 받은 인증 코드로 로그인합니다. 비밀번호는 사용하지 않습니다." +
          (App.db.mode === "demo" ? `<br/><small>데모 모드 관리자 이메일: <b>${esc(((App.C.demo || {}).adminEmails || [])[0] || "")}</b></small>` : ""),
      });
      return;
    }
    if (u.role !== "admin") {
      root.innerHTML = `<div class="class-login card"><div class="class-login__icon">🚫</div><h3>관리자 권한이 없습니다</h3>
        <p class="muted">${esc(u.email)} 계정은 관리자로 지정되어 있지 않습니다. 관리자 지정은 배포 안내서의 「관리자 계정 지정」을 따르세요.</p>
        <div class="apply-done__actions"><a class="btn btn--ghost" href="index.html">사이트로 돌아가기</a><button class="btn btn--primary" data-logout>다른 계정으로 로그인</button></div></div>`;
      return;
    }
    await App.loadCourses();
    if (!S.cid && App.allCourses[0] && !S.wizard) S.cid = App.allCourses[0].id;
    draw();
  }

  /* ---------- 상단 배너 (대문 히어로와 같은 모션 그래픽) ----------
   * key가 바뀔 때(다른 과목·다른 메뉴)만 등장 애니메이션을 재생합니다. */
  let heroKey = null;
  function adminHero(key, o) {
    const live = key !== heroKey;
    heroKey = key;
    const anim = (i) => `class="anim" style="--i:${i}"`;
    const viz = App.VIZ[o.visual] || App.VIZ.orbit;
    return `<div class="admin-hero ${live ? "is-live" : ""}">
      <div class="admin-hero__grid">
        <div class="admin-hero__text">
          <span ${anim(0)}>${o.badge ? `<span class="badge badge--sm">${o.badge}</span>` : ""} ${o.status || ""}</span>
          <h2 class="admin-hero__title anim" style="--i:1">${esc(o.title)}</h2>
          ${o.desc ? `<p class="admin-hero__desc anim" style="--i:2">${o.desc}</p>` : ""}
          ${o.chips && o.chips.length ? `<ul class="hslide__meta anim" style="--i:3">${o.chips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
          ${o.actions ? `<div class="admin-hero__actions anim" style="--i:4">${o.actions}</div>` : ""}
        </div>
        <div class="admin-hero__visual">${viz()}</div>
      </div>
    </div>`;
  }
  App.adminHero = adminHero;

  /* ---------- 전체 틀 ---------- */
  async function draw() {
    const list = App.allCourses;
    const pct = Math.min(100, Math.round((list.length / TARGET) * 100));
    root.innerHTML = `<div class="admin-layout">
      <aside class="admin-side card">
        <h3>교과목</h3>
        <div class="reg-progress"><div class="capacity__row"><span>등록 현황</span><b>${list.length >= TARGET ? `${list.length}개 · 목표 ${TARGET}개 달성` : `${list.length} / ${TARGET}개`}</b></div>
          <div class="capacity__bar"><span style="width:${pct}%"></span></div>
          <p class="field__hint">공개 ${list.filter((c) => c.published).length}개 · 비공개 ${list.filter((c) => !c.published).length}개</p></div>
        <ul class="side-list">${list.map((c) => `<li><button class="side-item ${S.view === "course" && !S.wizard && c.id === S.cid ? "is-active" : ""}" data-cid="${esc(c.id)}">
          <b>${esc(c.name)}</b><small>${esc(c.term || c.id)}</small>${c.published ? '<span class="pill pill--ok">공개</span>' : '<span class="pill pill--gray">비공개</span>'}</button></li>`).join("") || '<li class="muted small">등록된 교과목이 없습니다.</li>'}</ul>
        <button class="btn btn--primary btn--sm side-new" data-new>＋ 새 교과목 등록${list.length < TARGET ? ` (${list.length + 1}/${TARGET})` : ""}</button>
        <hr />
        <button class="side-item ${S.view === "members" ? "is-active" : ""}" data-view="members"><b>👥 회원 관리</b><small>전체 회원 명부</small></button>
        <button class="side-item ${S.view === "studio" ? "is-active" : ""}" data-view="studio"><b>🎨 AI 페이지 생성</b><small>API 연결 · 이미지 스타일</small></button>
        <button class="side-item ${S.view === "files" ? "is-active" : ""}" data-view="files"><b>📁 설정 파일</b><small>저장 · 불러오기</small></button>
      </aside>
      <section class="admin-content" id="adminContent"></section>
    </div>`;
    const box = $("#adminContent");
    try {
      if (S.view === "files") box.innerHTML = adminHero("files", { badge: "📁 설정 파일", title: "공개 콘텐츠 설정 파일", desc: "사이트 문구와 교과목의 공개 콘텐츠를 파일로 저장하거나 불러옵니다.", chips: ["저장", "불러오기", "미리보기 후 적용"], visual: "orbit" }) + filesView();
      else if (S.view === "members") {
        const html = await membersView();
        box.innerHTML = adminHero("members", { badge: "👥 회원 관리", title: "전체 회원 명부", desc: "회원가입·수강 신청을 한 회원을 한곳에서 확인하고 엑셀로 내려받습니다.", chips: [`회원 ${S.members.length}명`, `교과목 ${list.length}개`], visual: "chart" }) + html;
      }
      else if (S.view === "studio") { await App.AdminStudio.render(box); return; }
      else if (S.wizard) box.innerHTML = adminHero("wizard:" + (S.wizard.isNew ? "new" : S.wizard.raw.id), { badge: S.wizard.isNew ? "＋ 새 교과목 등록" : "✏️ 교과목 편집", title: S.wizard.raw.name || "새 교과목", desc: `${STEPS.length}단계로 기본 정보부터 공개까지 차례대로 설정합니다.`, chips: [`${S.wizard.step + 1} / ${STEPS.length} 단계`, STEPS[S.wizard.step]], visual: S.wizard.isNew ? "orbit" : App.courseVisual(S.wizard.raw.id) }) + wizardView();
      else if (course()) await courseView(box);
      else box.innerHTML = adminHero("empty", { badge: "🌸 시작하기", title: "교과목을 등록해 주세요", desc: "「새 교과목 등록」으로 첫 교과목을 등록하거나, 「설정 파일」에서 config.js의 기본 과목을 가져올 수 있습니다.", visual: "orbit", actions: `<button class="btn btn--primary btn--sm" data-new>＋ 새 교과목 등록</button>` });
    } catch (e) { box.innerHTML = `<div class="card"><p class="empty">불러오지 못했습니다: ${esc(e.message)}</p></div>`; }
    bindContent();
  }

  /* =====================================================================
   * 1) 교과목 등록·편집 (단계별)
   * ===================================================================== */
  function newRaw(n) {
    const start = App.addDays(now(), 30);
    return {
      id: "", name: "", term: "", summary: "", location: "", weeks: 15, classDays: ["화"], startDate: ymd(start), time: "14:00-16:45", holidays: [],
      application: { open: true, deadline: "", capacity: 30, autoApprove: false, emailDomain: "korea.ac.kr", studentIdPattern: "^\\d{10}$", studentIdHint: "학번 10자리 숫자" },
      attendance: { requireCode: true, openBeforeMin: 10, lateAfterMin: 10 },
      phases: [], weekPlan: [], assignments: [], polls: [],
      openingPopup: { enabled: false, badge: "개강 안내", title: "", message: "", buttonLabel: "커리큘럼 보기", buttonTarget: "curriculum" },
      welcomeEffect: { enabled: true, message: "" },
      aiSupport: { enabled: false, discussion: true, writing: true, papers: true, reviewRequired: true, dailyLimit: 30, topics: [], rubric: [], writingPrompts: [], paperQueries: [] },
      _n: n,
    };
  }
  async function startWizard(id) {
    S.view = "course";
    if (!id) { S.wizard = { raw: newRaw(App.allCourses.length + 1), step: 0, isNew: true, code: "", errors: {} }; draw(); return; }
    const c = App.courseById(id, true);
    const raw = Object.assign({ id: c.id }, clone(c.row.data));
    const sec = (await db().select("course_secrets", { course_id: id }))[0];
    S.wizard = { raw, step: 0, isNew: false, code: (sec && sec.data && sec.data.defaultCode) || "", sessionCodes: (sec && sec.data && sec.data.sessionCodes) || {}, errors: {} };
    draw();
  }

  const inp = (k, label, v, attrs = "", hint = "") => `<div class="field"><label>${label}</label><input data-k="${k}" value="${esc(v ?? "")}" ${attrs} />${hint ? `<p class="field__hint">${hint}</p>` : ""}</div>`;
  const area = (k, label, v, rows = 4, hint = "") => `<div class="field"><label>${label}</label><textarea data-k="${k}" rows="${rows}">${esc(v ?? "")}</textarea>${hint ? `<p class="field__hint">${hint}</p>` : ""}</div>`;
  const chk = (k, label, v) => `<label class="check"><input type="checkbox" data-k="${k}" ${v ? "checked" : ""} /><span>${label}</span></label>`;

  function stepHTML(w) {
    const r = w.raw, ap = r.application || {}, at = r.attendance || {}, ai = r.aiSupport || {};
    const [ts, te] = String(r.time || "14:00-16:45").split(/\s*[-~]\s*/);
    switch (w.step) {
      case 0: return `<div class="form-grid">
          ${inp("id", "과목 ID (영문 소문자·숫자·하이픈)", r.id, w.isNew ? 'placeholder="예: aielt-2027s"' : "readonly", w.isNew ? "주소와 데이터 구분에 쓰이며 등록 후에는 바꿀 수 없습니다." : "등록된 ID는 바꿀 수 없습니다.")}
          ${inp("name", "교과목명", r.name, 'placeholder="인공지능활용영어교수법"')}
          ${inp("term", "학기·프로그램", r.term, 'placeholder="2027 상반기 집중 프로그램"')}
          ${inp("location", "기본 강의실", r.location, 'placeholder="사범대학 본관 301호"')}
        </div>${area("summary", "한 줄 소개", r.summary, 2)}`;
      case 1: return `<h4 class="mini-title">🗓️ 수업 일정</h4><div class="form-grid">
          ${inp("startDate", "1주차 시작일", r.startDate, 'type="date"')}
          ${inp("weeks", "주차 수", r.weeks, 'type="number" min="1" max="52"', "기본 15주")}
          <div class="field"><label>수업 요일</label><div class="days">${["월", "화", "수", "목", "금", "토", "일"].map((d) => `<label class="check"><input type="checkbox" data-day="${d}" ${(r.classDays || []).includes(d) ? "checked" : ""} /><span>${d}</span></label>`).join("")}</div></div>
          <div class="field"><label>수업 시간</label><div class="time-row"><input type="time" data-k="_ts" value="${esc(ts)}" /> ~ <input type="time" data-k="_te" value="${esc(te)}" /></div></div>
        </div>
        ${area("_holidays", "휴강일 (한 줄에 하나: YYYY-MM-DD 사유)", (r.holidays || []).map((h) => `${h.date} ${h.name || ""}`).join("\n"), 3)}
        <h4 class="mini-title">📝 수강 신청</h4><div class="form-grid">
          ${inp("application.deadline", "신청 마감", dtLocal(App.parseDate(ap.deadline)), 'type="datetime-local"')}
          ${inp("application.capacity", "정원 (0=제한 없음)", ap.capacity, 'type="number" min="0"')}
          ${inp("application.emailDomain", "허용 이메일 도메인", ap.emailDomain, 'placeholder="korea.ac.kr"', "비워 두면 모든 이메일 허용")}
          ${inp("application.studentIdHint", "학번 안내 문구", ap.studentIdHint)}
        </div>
        <div class="check-row">${chk("application.open", "신청 받기", ap.open !== false)} ${chk("application.autoApprove", "정원 안에서 자동 승인 (끄면 교수자가 직접 승인)", ap.autoApprove)}</div>
        <h4 class="mini-title">✅ 출석</h4><div class="form-grid">
          ${inp("_code", "기본 출석 코드 (비공개 저장)", w.code, 'autocomplete="off"', "학생 화면·공개 설정 파일에는 포함되지 않습니다. 회차별 코드는 출석 탭에서 바꿀 수 있습니다.")}
          ${inp("attendance.openBeforeMin", "시작 몇 분 전부터 출석", at.openBeforeMin, 'type="number" min="0"')}
          ${inp("attendance.lateAfterMin", "시작 몇 분 후부터 지각", at.lateAfterMin, 'type="number" min="0"')}
        </div><div class="check-row">${chk("attendance.requireCode", "출석 코드 입력 필요", at.requireCode)}</div>`;
      case 2: {
        const weeks = Math.max(1, +r.weeks || 15);
        const plan = {}; (r.weekPlan || []).forEach((p) => (plan[p.week] = p));
        return `${area("_phases", "단계 구분 (한 줄에 하나: 이름 | 시작주-끝주)", (r.phases || []).map((p) => `${p.name} | ${p.weeks[0]}-${p.weeks[1]}`).join("\n"), 3, "예: Part 1. AI와 영어교육의 이해 | 1-3")}
          <div class="week-editor">${Array.from({ length: weeks }, (_, i) => {
            const p = plan[i + 1] || {};
            return `<details class="week-edit" ${i < 2 ? "open" : ""}><summary><b>${i + 1}주차</b> ${esc(p.title || "")}</summary>
              <div class="form-grid">
                <div class="field"><label>주제</label><input data-w="${i + 1}" data-f="title" value="${esc(p.title || "")}" /></div>
                <div class="field"><label>요약</label><input data-w="${i + 1}" data-f="desc" value="${esc(p.desc || "")}" /></div>
                <div class="field"><label>학습 내용 (한 줄에 하나)</label><textarea rows="3" data-w="${i + 1}" data-f="content">${esc((p.content || []).join("\n"))}</textarea></div>
                <div class="field"><label>참고 영상 (제목 | URL)</label><textarea rows="3" data-w="${i + 1}" data-f="videos">${esc((p.videos || []).map((v) => `${v.title} | ${v.url}`).join("\n"))}</textarea></div>
                <div class="field"><label>장소 (다를 때만)</label><input data-w="${i + 1}" data-f="location" value="${esc(p.location || "")}" /></div>
              </div></details>`;
          }).join("")}</div>`;
      }
      case 3: return `<div class="assign-editor">${(r.assignments || []).map((a, i) => `<div class="card assign-edit" data-ai="${i}">
          <div class="assign-edit__head"><b>과제 ${i + 1}</b><button class="link-btn danger" data-del-assign="${i}">삭제</button></div>
          <div class="form-grid">
            <div class="field"><label>과제 ID</label><input data-a="${i}" data-f="id" value="${esc(a.id)}" /></div>
            <div class="field"><label>표시 주차</label><input type="number" min="1" data-a="${i}" data-f="week" value="${esc(a.week)}" /></div>
            <div class="field"><label>과제명</label><input data-a="${i}" data-f="title" value="${esc(a.title)}" /></div>
            <div class="field"><label>마감 (비우면 주차 기준 자동)</label><input type="datetime-local" data-a="${i}" data-f="due" value="${esc(a.due ? a.due.replace(" ", "T") : "")}" /></div>
            <div class="field"><label>허용 형식</label><input data-a="${i}" data-f="accept" value="${esc(a.accept || "")}" placeholder=".pdf,.docx,.hwp" /></div>
            <div class="field"><label>최대 크기(MB)</label><input type="number" min="1" data-a="${i}" data-f="maxSizeMB" value="${esc(a.maxSizeMB || 20)}" /></div>
          </div>
          <div class="field"><label>설명</label><textarea rows="2" data-a="${i}" data-f="desc">${esc(a.desc || "")}</textarea></div>
          <div class="field"><label>자가 점검 기준 (한 줄에 하나, 필수 항목은 맨 앞에 *)</label><textarea rows="4" data-a="${i}" data-f="checklist">${esc((a.checklist || []).map((c) => (c.required ? "* " : "") + c.text).join("\n"))}</textarea>
            <p class="field__hint">필수(*) 기준을 모두 체크해야 제출됩니다. 서버도 같은 기준으로 확인합니다.</p></div>
          <label class="check"><input type="checkbox" data-a="${i}" data-f="allowLate" ${a.allowLate ? "checked" : ""} /><span>마감 후 지각 제출 허용</span></label>
        </div>`).join("") || '<p class="muted">등록된 과제가 없습니다.</p>'}
        <button class="btn btn--ghost btn--sm" data-add-assign>＋ 과제 추가</button></div>`;
      case 4: return `<h4 class="mini-title">📊 실시간 투표</h4>
        ${(r.polls || []).map((p, i) => `<div class="card assign-edit"><div class="assign-edit__head"><b>투표 ${i + 1}</b><button class="link-btn danger" data-del-poll="${i}">삭제</button></div>
          <div class="form-grid"><div class="field"><label>투표 ID</label><input data-p="${i}" data-f="id" value="${esc(p.id)}" /></div>
          <div class="field"><label>질문</label><input data-p="${i}" data-f="question" value="${esc(p.question)}" /></div></div>
          <div class="field"><label>선택지 (한 줄에 하나)</label><textarea rows="3" data-p="${i}" data-f="options">${esc((p.options || []).join("\n"))}</textarea></div>
          <label class="check"><input type="checkbox" data-p="${i}" data-f="open" ${p.open !== false ? "checked" : ""} /><span>투표 진행 중</span></label></div>`).join("")}
        <button class="btn btn--ghost btn--sm" data-add-poll>＋ 투표 추가</button>
        <h4 class="mini-title">📣 개강 안내 팝업 · 환영 효과</h4>
        <div class="check-row">${chk("openingPopup.enabled", "개강 안내 팝업 켜기", (r.openingPopup || {}).enabled)} ${chk("welcomeEffect.enabled", "첫 방문 환영 효과 켜기", (r.welcomeEffect || {}).enabled)}</div>
        <div class="form-grid">${inp("openingPopup.title", "팝업 제목", (r.openingPopup || {}).title)}${inp("welcomeEffect.message", "환영 문구", (r.welcomeEffect || {}).message)}</div>
        ${area("openingPopup.message", "팝업 내용", (r.openingPopup || {}).message, 2)}
        <h4 class="mini-title">🤖 AI 학습 지원</h4>
        <div class="check-row">${chk("aiSupport.enabled", "<b>이 과목에서 AI 학습 지원 사용</b>", ai.enabled)} ${chk("aiSupport.discussion", "토론 게시판", ai.discussion !== false)} ${chk("aiSupport.writing", "글쓰기", ai.writing !== false)} ${chk("aiSupport.papers", "논문 검색", ai.papers !== false)} ${chk("aiSupport.reviewRequired", "AI 평가·피드백은 교수자 검토 후 공개", ai.reviewRequired !== false)}</div>
        <div class="form-grid">${inp("aiSupport.dailyLimit", "학생 1명당 하루 AI 요청 수", ai.dailyLimit ?? 30, 'type="number" min="1"')}</div>
        ${area("_topics", "토론 분류 주제 (주제 | 키워드, 키워드)", (ai.topics || []).map((t) => `${t.name} | ${(t.keywords || []).join(", ")}`).join("\n"), 4)}
        ${area("_rubric", "평가 기준 (기준 | 설명 | 키워드, 키워드)", (ai.rubric || []).map((t) => `${t.name} | ${t.desc || ""} | ${(t.keywords || []).join(", ")}`).join("\n"), 4, "키워드는 데모 분석용입니다. 운영 모드에서는 Claude가 기준명과 설명을 읽고 평가합니다.")}
        ${area("_prompts", "글쓰기 과제 (ID | 제목 | 최소 단어 | 안내문)", (ai.writingPrompts || []).map((p) => `${p.id} | ${p.title} | ${p.minWords || 150} | ${p.instruction || ""}`).join("\n"), 3)}
        ${area("_queries", "추천 논문 검색어 (한 줄에 하나)", (ai.paperQueries || []).join("\n"), 2)}`;
      case 5: {
        let b; try { b = buildCourse(Object.assign({}, r)); } catch (e) { return `<p class="empty">일정 계산 오류: ${esc(e.message)}</p>`; }
        const warn = [];
        if (!b.assignments.length) warn.push("과제가 없습니다.");
        b.assignments.forEach((a) => { if (!a.checklist.some((c) => c.required)) warn.push(`「${a.title}」에 필수 자가 점검 기준이 없습니다.`); });
        const planned = (r.weekPlan || []).filter((p) => p.title).length;
        if (planned < b.weeks) warn.push(`주차 계획이 ${b.weeks - planned}개 주차에 비어 있습니다(「추후 공지」로 표시).`);
        if (b.aiSupport.enabled && !b.aiSupport.rubric.length) warn.push("AI 학습 지원이 켜져 있지만 평가 기준이 없습니다.");
        if (b.attendance.requireCode && !w.code) warn.push("출석 코드가 비어 있습니다.");
        return `<div class="review-grid">
          <div class="card mini-card"><h5>${esc(r.name || "(이름 없음)")}</h5><p class="muted small">${esc(r.id)} · ${esc(r.term || "")}</p>
            <ul class="bullet"><li>${fmtDate(b.firstDate)} ~ ${fmtDate(b.lastSession)}, 매주 ${b.dayText} ${b.timeText}</li><li>${b.weeks}주 · 수업 ${b.sessions.filter((s) => !s.cancelled).length}회 · 휴강 ${b.sessions.filter((s) => s.cancelled).length}회</li>
            <li>정원 ${b.application.capacity || "제한 없음"} · ${b.application.autoApprove ? "자동 승인" : "교수자 승인"}</li><li>AI 학습 지원 ${b.aiSupport.enabled ? "켜짐" : "꺼짐"} · 팝업 ${r.openingPopup && r.openingPopup.enabled ? "켜짐" : "꺼짐"}</li></ul></div>
          <div class="card mini-card"><h5>과제 마감</h5><ul class="bullet">${b.assignments.map((a) => `<li>${a.week}주차 ${esc(a.title)} — ${fmtDT(a.dueDate)} (필수 ${a.checklist.filter((c) => c.required).length}개)</li>`).join("") || "<li>없음</li>"}</ul></div>
        </div>
        ${warn.length ? `<div class="warn-box">⚠️ 확인할 점<ul class="bullet">${warn.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : '<div class="ok-box">✅ 공개할 준비가 되었습니다.</div>'}
        <div class="apply-done__actions"><button class="btn btn--ghost" data-save="draft">비공개로 저장</button><button class="btn btn--primary" data-save="publish">저장하고 공개</button></div>`;
      }
    }
  }

  function wizardView() {
    const w = S.wizard;
    const errs = Object.values(w.errors || {});
    return `<div class="card wizard">
      <div class="wizard__head"><div><span class="badge badge--sm">${w.isNew ? (App.allCourses.length < TARGET ? `새 교과목 등록 ${App.allCourses.length + 1}/${TARGET}` : `새 교과목 등록 (${App.allCourses.length + 1}번째)`) : "교과목 편집"}</span>
        <h3>${esc(w.raw.name || "새 교과목")}</h3></div><button class="link-btn" data-cancel-wizard>닫기</button></div>
      <ol class="steps-bar">${STEPS.map((s, i) => `<li><button class="${i === w.step ? "is-active" : i < w.step ? "is-done" : ""}" data-step="${i}" ${w.isNew && i > w.step ? "disabled" : ""}>${i + 1}. ${s}</button></li>`).join("")}</ol>
      ${errs.length ? `<div class="warn-box">${errs.map((x) => `<p>• ${esc(x)}</p>`).join("")}</div>` : ""}
      <form class="wizard__body" id="wizForm" novalidate>${stepHTML(w)}</form>
      <div class="wizard__foot">
        <button class="btn btn--ghost btn--sm" data-prev ${w.step === 0 ? "disabled" : ""}>← 이전</button>
        ${!w.isNew && w.step < 5 ? '<button class="btn btn--ghost btn--sm" data-save="keep">변경 내용 저장</button>' : ""}
        ${w.step < 5 ? '<button class="btn btn--primary btn--sm" data-next>다음 →</button>' : ""}
      </div></div>`;
  }

  const setPath = (o, path, v) => { const ks = path.split("."); let x = o; ks.slice(0, -1).forEach((k) => (x = x[k] = x[k] || {})); x[ks[ks.length - 1]] = v; };
  function collect() {
    const w = S.wizard, r = w.raw, f = $("#wizForm");
    if (!f) return;
    $$("[data-k]", f).forEach((el) => {
      const k = el.dataset.k, v = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : +el.value) : el.value.trim();
      if (k === "_ts" || k === "_te") return;
      if (k === "_code") { w.code = v; return; }
      if (k === "_holidays") { r.holidays = lines(v).map((l) => { const [d, ...rest] = l.split(/\s+/); return { date: d, name: rest.join(" ") || "휴강" }; }); return; }
      if (k === "_phases") { r.phases = lines(v).map((l) => { const [n, wk] = splitBar(l); const [a, b] = String(wk || "").split("-").map(Number); return { name: n, weeks: [a || 1, b || a || 1] }; }); return; }
      if (k === "_topics") { r.aiSupport.topics = lines(v).map((l) => { const [n, k2] = splitBar(l); return { name: n, keywords: (k2 || "").split(",").map((x) => x.trim()).filter(Boolean) }; }); return; }
      if (k === "_rubric") { r.aiSupport.rubric = lines(v).map((l) => { const [n, d, k2] = splitBar(l); return { name: n, desc: d || "", keywords: (k2 || "").split(",").map((x) => x.trim()).filter(Boolean) }; }); return; }
      if (k === "_prompts") { r.aiSupport.writingPrompts = lines(v).map((l) => { const [id, t, m, ...ins] = splitBar(l); return { id, title: t || id, minWords: +m || 150, instruction: ins.join(" | ") }; }); return; }
      if (k === "_queries") { r.aiSupport.paperQueries = lines(v); return; }
      if (k === "application.deadline") { setPath(r, k, fromLocal(v)); return; }
      setPath(r, k, v);
    });
    if ($("[data-k=_ts]", f)) r.time = `${$("[data-k=_ts]", f).value}-${$("[data-k=_te]", f).value}`;
    const days = $$("[data-day]", f);
    if (days.length) r.classDays = days.filter((x) => x.checked).map((x) => x.dataset.day);
    const wkEls = $$("[data-w]", f);
    if (wkEls.length) {
      const plan = {};
      (r.weekPlan || []).forEach((p) => (plan[p.week] = p));
      wkEls.forEach((el) => {
        const n = +el.dataset.w, p = (plan[n] = plan[n] || { week: n });
        const v = el.value.trim();
        if (el.dataset.f === "content") p.content = lines(v);
        else if (el.dataset.f === "videos") p.videos = lines(v).map((l) => { const [t, u] = splitBar(l); return { title: t, url: u || t }; });
        else p[el.dataset.f] = v;
      });
      r.weekPlan = Object.values(plan).filter((p) => p.week <= (+r.weeks || 15) && (p.title || p.desc || (p.content || []).length || (p.videos || []).length)).sort((a, b) => a.week - b.week);
    }
    $$("[data-a]", f).forEach((el) => {
      const a = r.assignments[+el.dataset.a], k = el.dataset.f;
      if (!a) return;
      if (k === "checklist") a.checklist = lines(el.value).map((l) => ({ text: l.replace(/^\*\s*/, ""), required: l.startsWith("*") }));
      else if (k === "allowLate") a.allowLate = el.checked;
      else if (k === "week" || k === "maxSizeMB") a[k] = +el.value || 1;
      else if (k === "due") { if (el.value) a.due = fromLocal(el.value); else delete a.due; }
      else a[k] = el.value.trim();
    });
    $$("[data-p]", f).forEach((el) => {
      const p = r.polls[+el.dataset.p], k = el.dataset.f;
      if (!p) return;
      if (k === "options") p.options = lines(el.value); else if (k === "open") p.open = el.checked; else p[k] = el.value.trim();
    });
  }

  function validateStep(i) {
    const w = S.wizard, r = w.raw, e = [];
    if (i === 0) {
      if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(r.id || "")) e.push("과목 ID는 영문 소문자·숫자·하이픈 3~40자로 입력해 주세요.");
      else if (w.isNew && App.allCourses.some((c) => c.id === r.id)) e.push("이미 있는 과목 ID입니다.");
      if (!r.name) e.push("교과목명을 입력해 주세요.");
    }
    if (i === 1) {
      if (!App.parseDate(r.startDate)) e.push("1주차 시작일을 입력해 주세요.");
      if (!(+r.weeks >= 1 && +r.weeks <= 52)) e.push("주차 수는 1~52 사이로 입력해 주세요.");
      if (!(r.classDays || []).length) e.push("수업 요일을 하나 이상 고르세요.");
      const [a, b] = String(r.time).split("-");
      if (!/^\d{2}:\d{2}$/.test(a || "") || !/^\d{2}:\d{2}$/.test(b || "") || a >= b) e.push("수업 시간(시작 < 끝)을 확인해 주세요.");
      if ((r.holidays || []).some((h) => !App.parseDate(h.date))) e.push("휴강일 날짜 형식(YYYY-MM-DD)을 확인해 주세요.");
      if (r.attendance.requireCode && !w.code) e.push("출석 코드를 입력하거나 「출석 코드 입력 필요」를 끄세요.");
    }
    if (i === 3) {
      const ids = new Set();
      (r.assignments || []).forEach((a, k) => {
        if (!/^[A-Za-z0-9_-]{1,30}$/.test(a.id || "")) e.push(`과제 ${k + 1}: ID를 영문·숫자로 입력해 주세요.`);
        else if (ids.has(a.id)) e.push(`과제 ID 「${a.id}」가 중복됩니다.`);
        ids.add(a.id);
        if (!a.title) e.push(`과제 ${k + 1}: 과제명을 입력해 주세요.`);
        if (!(a.week >= 1 && a.week <= +r.weeks)) e.push(`과제 ${k + 1}: 표시 주차가 범위를 벗어납니다.`);
      });
    }
    if (i === 4) {
      const ids = new Set();
      (r.polls || []).forEach((p, k) => {
        if (!p.id || ids.has(p.id)) e.push(`투표 ${k + 1}: ID가 비었거나 중복됩니다.`);
        ids.add(p.id);
        if (!p.question || (p.options || []).length < 2) e.push(`투표 ${k + 1}: 질문과 선택지 2개 이상이 필요합니다.`);
      });
      (r.aiSupport.writingPrompts || []).forEach((p) => { if (!p.id) e.push("글쓰기 과제의 ID가 비어 있습니다."); });
    }
    w.errors = e.length ? { [i]: e.join(" / ") } : {};
    return !e.length;
  }

  async function saveWizard(mode, btn) {
    collect();
    const w = S.wizard;
    for (let i = 0; i < 5; i++) if (!validateStep(i)) { w.step = i; draw(); toast("입력 내용을 확인해 주세요.", "error"); return; }
    const r = clone(w.raw); delete r._n;
    const existing = App.courseById(r.id, true);
    const published = mode === "publish" ? true : mode === "draft" ? false : existing ? existing.published : false;
    const sort = existing ? existing.sort : Math.max(0, ...App.allCourses.map((c) => c.sort || 0)) + 1;
    const pk = packCourse(r, sort, published);
    await busy(btn, async () => {
      await db().upsert("courses", pk.course, ["id"]);
      const prev = ((await db().select("course_secrets", { course_id: r.id }))[0] || {}).data || {}; // 퀴즈 정답 등 다른 비공개 값 유지
      await db().upsert("course_secrets", { course_id: r.id, data: Object.assign({}, prev, { defaultCode: w.code || "", sessionCodes: w.sessionCodes || {} }) }, ["course_id"]);
      await App.loadCourses();
    }).then(() => {
      toast(`「${r.name}」 ${published ? "저장·공개" : "저장"} 완료`, "success");
      if (w.isNew) S.lastSavedNew = r.id;
      S.wizard = null; S.cid = r.id; S.tab = "overview"; draw();
    }).catch(() => {});
  }

  /* =====================================================================
   * 2) 과목별 관리
   * ===================================================================== */
  async function loadAll(cid) {
    const q = (t, m = {}) => db().select(t, Object.assign({ course_id: cid }, m)).catch(() => []);
    const [enrollments, notices, attendance, submissions, posts, writings, reviews, secrets] = await Promise.all([
      q("enrollments"), q("notices"), q("attendance"), q("submissions"), q("posts"), q("writings"), q("ai_reviews"), q("course_secrets"),
    ]);
    enrollments.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    return { enrollments, notices, attendance, submissions, posts, writings, reviews, secret: (secrets[0] && secrets[0].data) || { defaultCode: "", sessionCodes: {} } };
  }

  const TABS = [["overview", "개요"], ["students", "수강생·신청"], ["notices", "공지"], ["attendance", "출석"], ["assign", "과제"], ["ai", "AI 검토"], ["analysis", "📊 AI 분석"], ["ebook", "📘 eBook"], ["quiz", "🎮 실시간 퀴즈"], ["export", "내보내기"]];

  async function courseView(box) {
    const c = course();
    const D = await loadAll(c.id);
    S.data = D;
    const pending = D.reviews.filter((r) => r.status === "pending").length;
    const waiting = D.enrollments.filter((e) => e.status === "대기").length;
    let body = "";
    if (S.tab === "overview") body = overviewTab(c, D);
    if (S.tab === "students") body = studentsTab(c, D);
    if (S.tab === "notices") body = noticesTab(c, D);
    if (S.tab === "attendance") body = attendanceTab(c, D);
    if (S.tab === "assign") body = assignTab(c, D);
    if (S.tab === "ai") body = aiTab(c, D);
    if (S.tab === "export") body = exportTab(c, D);
    if (S.tab === "analysis") body = '<div id="anaRoot"><p class="empty"><span class="spin"></span> 불러오는 중…</p></div>';
    if (S.tab === "ebook") body = '<div id="aebRoot"><p class="empty"><span class="spin"></span> 불러오는 중…</p></div>';
    if (S.tab === "quiz") body = '<div id="aqzRoot"><p class="empty"><span class="spin"></span> 불러오는 중…</p></div>';
    const live = c.sessions.filter((s) => !s.cancelled);
    const done = live.filter((s) => s.end <= now()).length;
    box.innerHTML = `${adminHero("course:" + c.id, {
        badge: esc(c.term || "교과목"),
        status: c.published ? '<span class="pill pill--ok">공개</span>' : '<span class="pill pill--gray">비공개</span>',
        title: c.name,
        desc: `<code>${esc(c.id)}</code>${c.summary ? " · " + esc(c.summary) : ""}`,
        chips: [`🗓️ 매주 ${c.dayText} ${c.timeText}`, `📍 ${c.location || "추후 공지"}`, `📚 ${c.weeks}주 · 진행 ${done}/${live.length}회`],
        visual: App.courseVisual(c.id),
        actions: `<button class="btn btn--ghost btn--sm" data-edit>✏️ 편집</button>
          <button class="btn ${c.published ? "btn--ghost" : "btn--primary"} btn--sm" data-publish="${c.published ? 0 : 1}">${c.published ? "비공개로 전환" : "🌸 공개하기"}</button>
          <a class="btn btn--ghost btn--sm" href="index.html?course=${encodeURIComponent(c.id)}#curriculum" target="_blank" rel="noopener">사이트에서 보기 ↗</a>`,
      })}
      <div class="tabs">${TABS.map(([id, l]) => `<button class="tab ${S.tab === id ? "is-active" : ""}" data-atab="${id}">${l}${id === "ai" && pending ? ` <span class="tab__badge">${pending}</span>` : ""}${id === "students" && waiting ? ` <span class="tab__badge">${waiting}</span>` : ""}</button>`).join("")}</div>
      <div class="card tab-panel">${body}</div>`;
    if (S.tab === "analysis") await App.AdminAnalysis.mount($("#anaRoot"), c, D);
    if (S.tab === "ebook") await App.AdminEbook.mount($("#aebRoot"), c);
    if (S.tab === "quiz") await App.AdminQuiz.mount($("#aqzRoot"), c);
  }

  function overviewTab(c, D) {
    const ok = D.enrollments.filter((e) => e.status === "승인");
    const held = c.sessions.filter((s) => !s.cancelled && s.start <= now());
    const attRate = held.length && ok.length ? Math.round((D.attendance.filter((a) => a.status !== "결석" && held.some((s) => s.key === a.session_key)).length / (held.length * ok.length)) * 100) : null;
    const next = S.lastSavedNew === c.id && App.allCourses.length < TARGET;
    return `${next ? `<div class="ok-box">✅ 교과목을 등록했습니다. <button class="btn btn--primary btn--sm" data-new>다음 교과목 등록 (${App.allCourses.length + 1}/${TARGET}) →</button></div>` : ""}
      <div class="stat-grid">
        <div><span>신청</span><b>${D.enrollments.length}</b><small>승인 ${ok.length} · 대기 ${D.enrollments.filter((e) => e.status === "대기").length}</small></div>
        <div><span>출석률</span><b>${attRate === null ? "-" : attRate + "%"}</b><small>진행 ${held.length}/${c.sessions.filter((s) => !s.cancelled).length}회</small></div>
        <div><span>과제 제출</span><b>${D.submissions.length}</b><small>${c.assignments.length}개 과제</small></div>
        <div><span>AI 검토 대기</span><b>${D.reviews.filter((r) => r.status === "pending").length}</b><small>전체 ${D.reviews.length}</small></div>
      </div>
      <p class="small">공개 주소: <a class="text-link" href="index.html?course=${encodeURIComponent(c.id)}" target="_blank">index.html?course=${esc(c.id)}</a></p>
      <p class="muted small">AI 학습 지원 ${c.aiSupport.enabled ? "켜짐" : "꺼짐"} · 개강 팝업 ${c.openingPopup && c.openingPopup.enabled ? "켜짐" : "꺼짐"} · 환영 효과 ${c.welcomeEffect && c.welcomeEffect.enabled ? "켜짐" : "꺼짐"}</p>
      <details class="danger-zone"><summary>교과목 삭제</summary><p class="small">교과목 정보만 지웁니다. 운영 모드에서는 수강·제출 기록이 함께 삭제됩니다(복구 불가). 확인을 위해 과목 ID를 입력하세요.</p>
        <input id="delConfirm" placeholder="${esc(c.id)}" /> <button class="btn btn--ghost btn--sm danger" data-del-course>삭제</button></details>`;
  }

  function studentsTab(c, D) {
    const f = S.enFilter;
    const rows = D.enrollments.filter((e) => f === "전체" || e.status === f);
    const cap = +c.application.capacity || 0, ok = D.enrollments.filter((e) => e.status === "승인").length;
    return `<div class="toolbar">${["전체", "대기", "승인", "거절"].map((s) => `<button class="chip ${f === s ? "is-active" : ""}" data-enf="${s}">${s} <small>${s === "전체" ? D.enrollments.length : D.enrollments.filter((e) => e.status === s).length}</small></button>`).join("")}
        <span class="muted small">정원 ${cap || "제한 없음"} · 승인 ${ok}명</span>
        <button class="btn btn--ghost btn--sm" data-approve-all ${D.enrollments.some((e) => e.status === "대기") ? "" : "disabled"}>대기자 승인${cap ? "(정원 내)" : ""}</button></div>
      <div class="table-wrap"><table class="admin-table"><thead><tr><th>신청일</th><th>이름</th><th>학번</th><th>대학</th><th>학과·학년</th><th>이메일</th><th>연락처</th><th>수강 동기</th><th>상태</th></tr></thead><tbody>
      ${rows.map((e) => `<tr><td>${esc(String(e.created_at).slice(0, 10))}</td><td><b>${esc(e.name)}</b></td><td>${esc(e.sid)}</td><td>${esc(e.university || "")}</td><td>${esc(e.dept)} ${esc(e.grade)}</td><td>${esc(e.email)}</td><td>${esc(e.phone)}</td>
        <td><details><summary>보기</summary>${esc(e.motive)}</details></td>
        <td><select data-en="${esc(e.id)}">${["대기", "승인", "거절"].map((s) => `<option ${e.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td></tr>`).join("") || '<tr><td colspan="9" class="muted">신청 내역이 없습니다.</td></tr>'}
      </tbody></table></div>
      <p class="muted small">승인된 학생만 내 강의실(출석·과제)과 AI 학습 지원을 이용할 수 있습니다. 상태 변경은 즉시 반영됩니다.</p>`;
  }

  function noticesTab(c, D) {
    const list = D.notices.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.date).localeCompare(String(a.date)));
    const ed = S.noticeEdit ? D.notices.find((n) => n.id === S.noticeEdit) : null;
    return `<form class="notice-form" id="noticeForm" data-id="${ed ? esc(ed.id) : ""}">
        <h4>${ed ? "공지 수정" : "새 공지"}</h4>
        <div class="form-grid"><div class="field"><label>게시일</label><input type="date" name="date" value="${esc(ed ? ed.date : ymd(now()))}" required /></div>
        <div class="field"><label>제목</label><input name="title" value="${esc(ed ? ed.title : "")}" required /></div></div>
        <div class="field"><label>내용</label><textarea name="body" rows="3" required>${esc(ed ? ed.body : "")}</textarea></div>
        <label class="check"><input type="checkbox" name="pinned" ${ed && ed.pinned ? "checked" : ""} /><span>상단 고정</span></label>
        <div class="apply-done__actions"><button class="btn btn--primary btn--sm" type="submit">${ed ? "수정 저장" : "공지 등록"}</button>${ed ? '<button class="btn btn--ghost btn--sm" type="button" data-notice-cancel>취소</button>' : ""}</div>
      </form>
      <ul class="admin-list">${list.map((n) => `<li>${n.pinned ? '<span class="pill pill--purple">고정</span>' : ""}<b>${esc(n.title)}</b><small class="muted">${esc(n.date)}</small>
        <span class="admin-list__actions"><button class="link-btn" data-notice-edit="${esc(n.id)}">수정</button><button class="link-btn danger" data-notice-del="${esc(n.id)}">삭제</button></span>
        <p class="small muted">${esc(n.body)}</p></li>`).join("") || '<li class="muted">공지가 없습니다.</li>'}</ul>`;
  }

  function attendanceTab(c, D) {
    const ok = D.enrollments.filter((e) => e.status === "승인");
    const sessions = c.sessions;
    if (!S.attSession || !sessions.some((s) => s.key === S.attSession)) {
      const t = now(); const cur = sessions.find((s) => ymd(s.date) >= ymd(t)) || sessions[sessions.length - 1];
      S.attSession = cur ? cur.key : null;
    }
    const s = sessions.find((x) => x.key === S.attSession);
    const att = {}; D.attendance.forEach((a) => (att[a.user_id + "|" + a.session_key] = a));
    const code = (D.secret.sessionCodes || {})[S.attSession] || "";
    return `<div class="toolbar"><label class="small">회차 <select data-att-session>${sessions.map((x) => `<option value="${x.key}" ${x.key === S.attSession ? "selected" : ""}>${x.week}주차 ${fmtDate(x.date)}${x.cancelled ? " (휴강)" : ""}</option>`).join("")}</select></label>
        ${s ? `<form class="inline-form" id="codeForm"><label class="small">이 회차 출석 코드 <input name="code" value="${esc(code)}" placeholder="기본: ${esc(D.secret.defaultCode || "없음")}" autocomplete="off" /></label><button class="btn btn--ghost btn--sm">저장</button></form>` : ""}</div>
      ${s ? `<p class="muted small">${s.week}주차 ${fmtDate(s.date)} ${hm(s.start)}~${hm(s.end)} · 코드는 비공개 저장소에만 저장되며 학생 화면에 노출되지 않습니다.</p>` : ""}
      <div class="table-wrap"><table class="admin-table att-matrix"><thead><tr><th>이름</th><th>학번</th>${sessions.map((x) => `<th class="${x.key === S.attSession ? "is-cur" : ""}" title="${fmtDate(x.date)}">${x.week}${c.classDays.length > 1 ? "-" + DAYS[x.date.getDay()] : ""}</th>`).join("")}<th>출석률</th></tr></thead><tbody>
      ${ok.map((e) => {
        const held = sessions.filter((x) => !x.cancelled && x.start <= now());
        const n = held.filter((x) => att[e.user_id + "|" + x.key] && att[e.user_id + "|" + x.key].status !== "결석").length;
        return `<tr><td>${esc(e.name)}</td><td>${esc(e.sid)}</td>${sessions.map((x) => {
          const a = att[e.user_id + "|" + x.key];
          if (x.cancelled) return '<td class="muted">휴</td>';
          return `<td class="${x.key === S.attSession ? "is-cur" : ""}"><select class="att-cell st-${a ? a.status : "none"}" data-att="${esc(e.user_id)}|${x.key}"><option value="">-</option>${["출석", "지각", "결석", "공결"].map((st) => `<option ${a && a.status === st ? "selected" : ""}>${st}</option>`).join("")}</select></td>`;
        }).join("")}<td>${held.length ? Math.round((n / held.length) * 100) + "%" : "-"}</td></tr>`;
      }).join("") || `<tr><td colspan="${sessions.length + 3}" class="muted">승인된 수강생이 없습니다.</td></tr>`}
      </tbody></table></div>`;
  }

  function assignTab(c, D) {
    const ok = D.enrollments.filter((e) => e.status === "승인");
    if (!c.assignments.length) return '<p class="empty">등록된 과제가 없습니다. 「편집」에서 과제를 추가하세요.</p>';
    if (!S.assignSel || !c.assignments.some((a) => a.id === S.assignSel)) S.assignSel = c.assignments[0].id;
    const a = c.assignments.find((x) => x.id === S.assignSel);
    const subs = D.submissions.filter((s) => s.assignment_id === a.id);
    return `<div class="chips-row">${c.assignments.map((x) => `<button class="chip ${x.id === a.id ? "is-active" : ""}" data-asel="${esc(x.id)}">${x.week}주차 ${esc(x.title)} <small>${D.submissions.filter((s) => s.assignment_id === x.id).length}/${ok.length}</small></button>`).join("")}</div>
      <p class="small">마감 ${fmtDT(a.dueDate)} · 필수 자가 점검 ${a.checklist.filter((x) => x.required).length}개 · 제출 ${subs.length}/${ok.length}명</p>
      <div class="table-wrap"><table class="admin-table"><thead><tr><th>이름</th><th>학번</th><th>상태</th><th>파일</th><th>제출 시각</th><th>점검 항목</th><th>제출 횟수</th></tr></thead><tbody>
      ${ok.map((e) => { const s = subs.find((x) => x.user_id === e.user_id);
        return `<tr><td>${esc(e.name)}</td><td>${esc(e.sid)}</td><td>${s ? `<span class="pill ${s.late ? "pill--warn" : "pill--ok"}">${s.late ? "지각 제출" : "제출"}</span>` : '<span class="pill pill--gray">미제출</span>'}</td>
          <td>${s ? `<button class="link-btn" data-file="${esc(s.file_path)}">${esc(s.file_name)}</button> <small class="muted">${App.fmtSize(s.size)}</small>` : "-"}</td>
          <td>${s ? fmtDT(new Date(s.at)) : "-"}</td><td>${s ? `${(s.checks || []).length}/${a.checklist.length}` : "-"}</td><td>${s ? s.count || 1 : "-"}</td></tr>`; }).join("") || '<tr><td colspan="7" class="muted">승인된 수강생이 없습니다.</td></tr>'}
      </tbody></table></div>`;
  }

  /* ---------- AI 검토 ---------- */
  function aiTab(c, D) {
    const names = {}; D.enrollments.forEach((e) => (names[e.user_id] = e.name));
    const posts = {}; D.posts.forEach((p) => (posts[p.id] = p));
    const writings = {}; D.writings.forEach((w) => (writings[w.id] = w));
    const f = S.reviewFilter;
    const list = D.reviews.filter((r) => f === "all" || r.status === f).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const topics = [...c.aiSupport.topics.map((t) => t.name), "기타"];
    return `${!c.aiSupport.enabled ? '<div class="warn-box">이 과목은 AI 학습 지원이 꺼져 있습니다. 「편집 → 참여·안내·AI」에서 켤 수 있습니다.</div>' : ""}
      <div class="toolbar">${[["pending", "검토 대기"], ["approved", "공개됨"], ["rejected", "반려"], ["all", "전체"]].map(([k, l]) => `<button class="chip ${f === k ? "is-active" : ""}" data-rf="${k}">${l} <small>${k === "all" ? D.reviews.length : D.reviews.filter((r) => r.status === k).length}</small></button>`).join("")}
        ${c.aiSupport.enabled ? `<button class="btn btn--ghost btn--sm" data-run-ai="discussion_classify">🏷️ 주제 분류 실행</button><button class="btn btn--ghost btn--sm" data-run-ai="discussion_summary">🧩 쟁점 요약 실행</button>` : ""}</div>
      <div class="review-list">${list.map((r) => {
        const o = r.final_output || r.ai_output || {};
        const target = r.kind === "discussion_rubric" ? posts[r.target_id] : r.kind === "writing_feedback" ? writings[r.target_id] : null;
        const editable = r.kind === "discussion_rubric" || r.kind === "writing_feedback";
        return `<div class="review card" data-rid="${esc(r.id)}">
          <div class="review__meta"><b>${esc(App.aiView.KIND[r.kind] || r.kind)}</b> ${r.owner_id ? `· 학생 ${esc(names[r.owner_id] || "알 수 없음")}` : "· 수업 전체"} · 요청 ${esc(fmtDT(new Date(r.created_at)))} ${App.aiView.statusHTML(r)}</div>
          ${target ? `<details class="review__target"><summary>원문 보기: ${esc(target.title || "")}</summary><p class="post__body">${esc(target.body)}</p></details>` : ""}
          ${App.aiView.scopeHTML(r)}
          ${editable ? `<form class="review-form" data-review="${esc(r.id)}">
              <table class="rubric-table"><thead><tr><th>기준</th><th>점수</th><th>근거·의견 (수정 가능)</th></tr></thead><tbody>
              ${(o.criteria || []).map((cr, i) => `<tr><td><b>${esc(cr.name)}</b></td><td><select name="score${i}">${[1, 2, 3, 4].map((n) => `<option ${+cr.score === n ? "selected" : ""}>${n}</option>`).join("")}</select></td>
                <td>${cr.evidence ? `<q class="small">${esc(cr.evidence)}</q>` : ""}<textarea name="comment${i}" rows="2">${esc(cr.comment || "")}</textarea></td></tr>`).join("")}</tbody></table>
              <div class="field"><label>종합</label><input name="overall" value="${esc(o.overall || "")}" /></div>
              ${r.kind === "writing_feedback" ? `<div class="form-grid"><div class="field"><label>잘한 점 (한 줄에 하나)</label><textarea name="strengths" rows="3">${esc((o.strengths || []).join("\n"))}</textarea></div>
                <div class="field"><label>고칠 점 (한 줄에 하나)</label><textarea name="improvements" rows="3">${esc((o.improvements || []).join("\n"))}</textarea></div></div>`
                : `<div class="field"><label>제안 (한 줄에 하나)</label><textarea name="suggestions" rows="2">${esc((o.suggestions || []).join("\n"))}</textarea></div>`}
              <div class="field"><label>교수자 의견 (학생에게 함께 표시)</label><textarea name="instructor_comment" rows="2">${esc(o.instructor_comment || "")}</textarea></div>
              <div class="apply-done__actions"><button class="btn btn--primary btn--sm" data-rv="approve">수정 반영하고 공개</button><button class="btn btn--ghost btn--sm" data-rv="reject">반려</button><button class="btn btn--ghost btn--sm" data-rv="rerun">AI 다시 실행</button>${r.status === "approved" ? '<button class="btn btn--ghost btn--sm" data-rv="hide">비공개로 되돌리기</button>' : ""}</div>
            </form>`
          : `<div class="ai-card__body">${App.aiView.bodyHTML(r, { posts })}</div>
            ${r.kind === "discussion_summary" ? `<form class="review-form" data-review="${esc(r.id)}"><div class="field"><label>개요 수정</label><textarea name="overview" rows="2">${esc(o.overview || "")}</textarea></div>
              <div class="apply-done__actions"><button class="btn btn--primary btn--sm" data-rv="approve">수정 반영하고 공개</button><button class="btn btn--ghost btn--sm" data-rv="${r.status === "approved" ? "hide" : "reject"}">${r.status === "approved" ? "비공개로 되돌리기" : "반려"}</button></div></form>` : ""}`}
        </div>`;
      }).join("") || '<p class="empty">해당하는 AI 결과가 없습니다.</p>'}</div>
      <h4 class="mini-title">💬 토론 글 관리 (${D.posts.length})</h4>
      <div class="table-wrap"><table class="admin-table"><thead><tr><th>작성</th><th>제목</th><th>주제 (수정 시 교수자 지정)</th><th></th></tr></thead><tbody>
      ${D.posts.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).map((p) => `<tr><td>${esc(p.author)}<br/><small class="muted">${esc(String(p.created_at).slice(0, 10))}</small></td><td>${esc(p.title)}</td>
        <td><select data-post-topic="${esc(p.id)}"><option value="">미분류</option>${topics.map((t) => `<option ${p.topic === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select> ${p.topic_source === "ai" ? '<small class="muted">AI</small>' : p.topic_source === "manual" ? '<small class="muted">교수자</small>' : ""}</td>
        <td><button class="link-btn danger" data-post-del="${esc(p.id)}">삭제</button></td></tr>`).join("") || '<tr><td colspan="4" class="muted">게시글이 없습니다.</td></tr>'}
      </tbody></table></div>`;
  }

  /* ---------- 내보내기 ---------- */
  function exportTab(c) {
    return `<h4>📥 엑셀(.xlsx)로 내보내기</h4>
      <p class="muted">「${esc(c.name)}」 과목의 데이터만 담깁니다. 시트: 수강생 명단 · 신청 내역 · 출석부 · 과제 제출 · 공지 · 토론 글 · 글쓰기 · AI 검토</p>
      <button class="btn btn--primary" data-export>엑셀 파일 내려받기</button>
      <p class="muted small">개인정보가 들어 있으니 학기 종료 후 파기하고, 외부로 공유하지 마세요.</p>`;
  }
  function exportCourse(c, D) {
    const name = {}; D.enrollments.forEach((e) => (name[e.user_id] = e));
    const who = (uid) => (name[uid] ? [name[uid].name, name[uid].sid] : ["(알 수 없음)", ""]);
    const ok = D.enrollments.filter((e) => e.status === "승인");
    const att = {}; D.attendance.forEach((a) => (att[a.user_id + "|" + a.session_key] = a.status));
    const sheets = [
      { name: "수강생 명단", rows: [["번호", "이름", "학번", "대학", "학과", "학년", "이메일", "연락처"], ...ok.map((e, i) => [i + 1, e.name, e.sid, e.university || "", e.dept, e.grade, e.email, e.phone])] },
      { name: "신청 내역", rows: [["신청일시", "이름", "학번", "대학", "학과", "학년", "이메일", "연락처", "수강 동기", "상태"], ...D.enrollments.map((e) => [stamp(e.created_at), e.name, e.sid, e.university || "", e.dept, e.grade, e.email, e.phone, e.motive, e.status])] },
      { name: "출석부", rows: [["이름", "학번", ...c.sessions.map((s) => `${s.week}주 ${s.key}`), "출석", "지각", "결석"], ...ok.map((e) => {
        const cells = c.sessions.map((s) => (s.cancelled ? "휴강" : att[e.user_id + "|" + s.key] || (s.end < now() ? "결석" : "")));
        return [e.name, e.sid, ...cells, cells.filter((x) => x === "출석").length, cells.filter((x) => x === "지각").length, cells.filter((x) => x === "결석").length];
      })] },
      { name: "과제 제출", rows: [["이름", "학번", "과제", "주차", "마감", "제출 여부", "파일명", "크기(KB)", "제출 시각", "지각", "점검 항목", "제출 횟수"], ...ok.flatMap((e) => c.assignments.map((a) => {
        const s = D.submissions.find((x) => x.user_id === e.user_id && x.assignment_id === a.id);
        return [e.name, e.sid, a.title, a.week, fmtDT(a.dueDate), s ? "제출" : "미제출", s ? s.file_name : "", s ? Math.round(s.size / 1024) : "", s ? String(s.at).replace("T", " ").slice(0, 16) : "", s && s.late ? "Y" : "", s ? `${(s.checks || []).length}/${a.checklist.length}` : "", s ? s.count || 1 : ""];
      }))] },
      { name: "공지", rows: [["게시일", "고정", "제목", "내용"], ...D.notices.map((n) => [n.date, n.pinned ? "Y" : "", n.title, n.body])] },
      { name: "토론 글", rows: [["작성일", "작성자", "학번", "주제", "분류 방식", "제목", "본문"], ...D.posts.map((p) => [String(p.created_at).slice(0, 16).replace("T", " "), ...who(p.user_id), p.topic || "", p.topic_source || "", p.title, p.body])] },
      { name: "글쓰기", rows: [["작성일", "작성자", "학번", "과제", "제목", "본문"], ...D.writings.map((w) => [String(w.created_at).slice(0, 16).replace("T", " "), ...who(w.user_id), w.prompt_id, w.title, w.body])] },
      { name: "AI 검토", rows: [["생성일", "종류", "대상 학생", "상태", "교수자 수정", "분석 범위", "결과(JSON)"], ...D.reviews.map((r) => [String(r.created_at).slice(0, 16).replace("T", " "), App.aiView.KIND[r.kind] || r.kind, r.owner_id ? who(r.owner_id)[0] : "수업 전체", r.status, r.final_output ? "Y" : "", `${(r.scope || {}).source || ""} ${(r.scope || {}).items || ""}건`, JSON.stringify(r.final_output || r.ai_output)])] },
    ];
    App.xlsx.download(`${c.id}_${ymd(now())}.xlsx`, sheets);
  }

  /* =====================================================================
   * 회원 관리 (전체 과목 공통 회원 명부)
   * ===================================================================== */
  const stamp = (s) => { const d = new Date(s); return isNaN(d) ? "" : `${ymd(d)} ${hm(d)}`; };
  async function loadMembers() {
    const [members, enrollments] = await Promise.all([db().select("members"), db().select("enrollments")]);
    const byUser = {};
    enrollments.forEach((e) => (byUser[e.user_id] = byUser[e.user_id] || []).push(e));
    return members
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .map((m) => Object.assign({}, m, { courses: (byUser[m.user_id] || []).map((e) => ({ name: (App.courseById(e.course_id, true) || { name: e.course_id }).name, status: e.status })) }));
  }
  async function membersView() {
    const list = await loadMembers();
    S.members = list;
    const pill = (s) => (s === "승인" ? "pill--ok" : s === "대기" ? "pill--warn" : "pill--gray");
    return `<div class="card">
      <div class="members-head"><div><h3>👥 회원 관리</h3><p class="muted small">수강 신청을 한 회원 명부입니다. 인적 사항은 가장 최근 신청서 기준이며, 일시는 최초 가입(신청) 일시입니다.</p></div>
        <div class="members-tools"><input type="search" id="memberSearch" placeholder="성명·대학·학과·학번·휴대폰 검색" aria-label="회원 검색" />
          <button class="btn btn--primary btn--sm" data-members-export ${list.length ? "" : "disabled"}>엑셀 내려받기</button></div></div>
      <p class="small" id="memberCount">전체 <b>${list.length}</b>명</p>
      <div class="table-wrap"><table class="admin-table members-table"><thead><tr><th>번호</th><th>일시</th><th>성명</th><th>대학</th><th>학과</th><th>학번</th><th>휴대폰 번호</th><th>신청 과목</th></tr></thead><tbody>
      ${list.map((m, i) => `<tr data-search="${esc([m.name, m.university, m.dept, m.sid, m.phone, m.phone.replace(/-/g, "")].join(" ").toLowerCase())}">
        <td>${list.length - i}</td><td>${esc(stamp(m.created_at))}</td><td><b>${esc(m.name)}</b></td><td>${esc(m.university)}</td><td>${esc(m.dept)}</td><td>${esc(m.sid)}</td><td>${esc(m.phone)}</td>
        <td class="wrap">${m.courses.map((c) => `<span class="pill ${pill(c.status)}" title="${esc(c.status)}">${esc(c.name)}</span>`).join(" ") || "-"}</td></tr>`).join("")
        || '<tr><td colspan="8" class="muted">아직 회원이 없습니다. 학생이 수강 신청을 하면 자동으로 등록됩니다.</td></tr>'}
      </tbody></table></div>
      <p class="muted small">개인정보가 들어 있으니 운영 목적 외로 사용하거나 외부에 공유하지 마세요.</p></div>`;
  }
  function exportMembers() {
    const rows = (S.members || []).map((m, i) => [i + 1, stamp(m.created_at), m.name, m.university, m.dept, m.sid, m.phone, m.courses.map((c) => `${c.name}(${c.status})`).join(", ")]);
    App.xlsx.download(`회원명부_${ymd(now())}.xlsx`, [{ name: "회원 명부", rows: [["번호", "일시", "성명", "대학", "학과", "학번", "휴대폰 번호", "신청 과목"], ...rows] }]);
  }

  /* =====================================================================
   * 3) 공개 콘텐츠 설정 파일 저장·불러오기
   * ===================================================================== */
  function filesView() {
    const P = S.importPreview;
    return `<div class="card">
      <h3>📁 공개 콘텐츠 설정 파일</h3>
      <p class="muted">사이트 문구와 교과목의 <b>공개 콘텐츠</b>(일정·주차 계획·과제·자가 점검 기준·투표·팝업·AI 설정·공지)를 파일로 저장하거나 불러옵니다.
        수강생 정보·제출물·출석 코드·서비스 키는 포함되지 않습니다.</p>
      <div class="file-actions">
        <button class="btn btn--primary btn--sm" data-dl="json">site-content.json 저장</button>
        <button class="btn btn--ghost btn--sm" data-dl="js">config.js 형식으로 저장</button>
      </div>
      <p class="field__hint">config.js 형식 파일은 그대로 사이트 폴더의 config.js와 바꿔 배포할 수 있습니다.</p>
      <h4 class="mini-title">불러오기</h4>
      <label class="dropzone"><input type="file" id="importFile" accept=".json,.js" /><span class="dropzone__icon">📤</span><span class="dropzone__text">site-content.json 또는 이 화면에서 저장한 config.js 선택</span></label>
      ${P ? `<div class="import-preview">
        <p><b>${esc(P.fileName)}</b> · 교과목 ${P.courses.length}개 (새로 추가 ${P.courses.filter((c) => !App.courseById(c.id, true)).length} · 덮어쓰기 ${P.courses.filter((c) => App.courseById(c.id, true)).length}) · 공지 ${P.noticeCount}개</p>
        <ul class="bullet">${P.courses.map((c) => `<li>${esc(c.name)} <small class="muted">(${esc(c.id)}) ${c.published === false ? "비공개" : "공개"} ${App.courseById(c.id, true) ? "· 덮어쓰기" : "· 새 과목"}</small></li>`).join("")}</ul>
        <label class="check"><input type="checkbox" id="impNotices" checked /><span>공지도 불러오기 (같은 과목의 기존 공지는 대체)</span></label>
        <div class="apply-done__actions"><button class="btn btn--primary btn--sm" data-import-apply>불러오기 적용</button><button class="btn btn--ghost btn--sm" data-import-cancel>취소</button></div></div>` : ""}
      <h4 class="mini-title">config.js 기본 과목 가져오기</h4>
      <p class="muted small">현재 사이트의 config.js에 적힌 교과목(${(App.C.courses || []).length}개)을 데이터베이스로 가져옵니다. 운영 모드를 처음 설정할 때 사용합니다.</p>
      <button class="btn btn--ghost btn--sm" data-import-config>config.js 과목 가져오기</button>
    </div>`;
  }

  async function buildExport() {
    const site = clone(App.C);
    delete site.courses; delete site.backend; delete site.demo;
    const notices = await db().select("notices");
    const courses = App.allCourses.map((c) => {
      const d = clone(c.row.data);
      (d.assignments || []).forEach((a) => delete a.dueAt);
      if (d.attendance) delete d.attendance.code;
      return Object.assign({ id: c.id, published: c.published, sort: c.sort }, d, {
        notices: notices.filter((n) => n.course_id === c.id).map((n) => ({ date: n.date, title: n.title, body: n.body, pinned: !!n.pinned })),
      });
    });
    return { format: "aiet-site-content", version: 1, exported_at: now().toISOString(), site, courses };
  }
  async function download(kind) {
    const data = await buildExport();
    let blob, fname;
    if (kind === "json") { blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }); fname = "site-content.json"; }
    else {
      const cfg = Object.assign({}, data.site, { backend: App.C.backend || { supabaseUrl: "", supabaseAnonKey: "" }, demo: App.C.demo || {}, courses: data.courses });
      const text = `/* 관리자 화면에서 내보낸 사이트 설정 파일 (${data.exported_at})\n * 이 파일을 config.js로 바꿔 배포할 수 있습니다. 출석 코드·수강생 정보·비밀 키는 들어 있지 않습니다. */\nwindow.SITE_CONFIG = ${JSON.stringify(cfg, null, 2)};\n`;
      blob = new Blob([text], { type: "text/javascript" }); fname = "config.js";
    }
    App.xlsx.save(blob, fname);
    toast(`${fname} 저장`, "success");
  }
  function parseImport(text, fileName) {
    let obj;
    const t = text.trim();
    if (t.startsWith("{")) obj = JSON.parse(t);
    else {
      const i = t.indexOf("=", t.indexOf("SITE_CONFIG"));
      const j = t.lastIndexOf("}");
      if (i < 0 || j < 0) throw new Error("설정 파일 형식을 알 수 없습니다.");
      try { obj = JSON.parse(t.slice(i + 1, j + 1)); } catch (e) { throw new Error("이 화면에서 저장한 config.js만 불러올 수 있습니다. (직접 편집한 config.js는 「config.js 과목 가져오기」를 쓰세요)"); }
    }
    const courses = obj.courses || [];
    if (!Array.isArray(courses)) throw new Error("교과목 목록이 없습니다.");
    courses.forEach((c, k) => { if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(c.id || "") || !c.name) throw new Error(`교과목 ${k + 1}의 ID 또는 이름이 올바르지 않습니다.`); });
    return { fileName, courses, noticeCount: courses.reduce((n, c) => n + (c.notices || []).length, 0) };
  }
  async function applyImport(courses, withNotices, btn) {
    await busy(btn, async () => {
      for (let i = 0; i < courses.length; i++) {
        const raw = clone(courses[i]);
        const pub = raw.published !== false;
        const sort = raw.sort ?? i;
        const notices = raw.notices || [];
        delete raw.published; delete raw.sort;
        const existing = App.courseById(raw.id, true);
        const pk = packCourse(raw, existing ? existing.sort : sort, pub);
        await db().upsert("courses", pk.course, ["id"]);
        const sec = (await db().select("course_secrets", { course_id: raw.id }))[0];
        if (!sec) await db().upsert("course_secrets", pk.secret, ["course_id"]);
        else if (courses[i].attendance && courses[i].attendance.code) await db().upsert("course_secrets", { course_id: raw.id, data: Object.assign({}, sec.data, { defaultCode: courses[i].attendance.code }) }, ["course_id"]);
        if (withNotices) {
          await db().remove("notices", { course_id: raw.id });
          for (const n of notices) await db().insert("notices", { course_id: raw.id, date: n.date, title: n.title, body: n.body, pinned: !!n.pinned });
        }
      }
      await App.loadCourses();
    });
    toast(`교과목 ${courses.length}개를 불러왔습니다.`, "success");
  }

  /* =====================================================================
   * 이벤트
   * ===================================================================== */
  function bindContent() {
    const nf = $("#noticeForm");
    if (nf) nf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = { date: nf.date.value, title: nf.title.value.trim(), body: nf.body.value.trim(), pinned: nf.pinned.checked };
      if (!v.date || !v.title || !v.body) return toast("게시일·제목·내용을 모두 입력해 주세요.", "error");
      await busy(nf.querySelector("button[type=submit]"), () => nf.dataset.id ? db().update("notices", { id: nf.dataset.id }, v) : db().insert("notices", Object.assign({ course_id: S.cid }, v)))
        .then(() => { S.noticeEdit = null; toast("공지를 저장했습니다.", "success"); draw(); }).catch(() => {});
    });
    const cf = $("#codeForm");
    if (cf) cf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const sec = Object.assign({ defaultCode: "", sessionCodes: {} }, S.data.secret);
      sec.sessionCodes = Object.assign({}, sec.sessionCodes, { [S.attSession]: cf.code.value.trim() });
      if (!cf.code.value.trim()) delete sec.sessionCodes[S.attSession];
      await busy(cf.querySelector("button"), () => db().upsert("course_secrets", { course_id: S.cid, data: sec }, ["course_id"])).then(() => { toast("출석 코드를 저장했습니다.", "success"); draw(); }).catch(() => {});
    });
    const ms = $("#memberSearch");
    if (ms) ms.addEventListener("input", () => {
      const q = ms.value.trim().toLowerCase().replace(/-/g, "");
      let n = 0;
      $$(".members-table tbody tr[data-search]").forEach((tr) => { const hit = !q || tr.dataset.search.replace(/-/g, "").includes(q); tr.hidden = !hit; if (hit) n++; });
      $("#memberCount").innerHTML = q ? `검색 결과 <b>${n}</b>명` : `전체 <b>${n}</b>명`;
    });
    const imp = $("#importFile");
    if (imp) imp.addEventListener("change", async () => {
      const f = imp.files[0]; if (!f) return;
      try { S.importPreview = parseImport(await f.text(), f.name); } catch (e) { toast(e.message, "error"); S.importPreview = null; }
      draw();
    });
  }

  root.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.matches("[data-en]")) {
      await busy(null, () => db().update("enrollments", { id: t.dataset.en }, { status: t.value })).then(() => { toast(`상태를 「${t.value}」(으)로 바꿨습니다.`, "success"); draw(); }).catch(() => draw());
    } else if (t.matches("[data-att]")) {
      const [uid, key] = t.dataset.att.split("|");
      const job = t.value ? db().upsert("attendance", { course_id: S.cid, user_id: uid, session_key: key, status: t.value, at: now().toISOString() }, ["course_id", "user_id", "session_key"]) : db().remove("attendance", { course_id: S.cid, user_id: uid, session_key: key });
      await busy(null, () => job).then(() => { t.className = `att-cell st-${t.value || "none"}`; }).catch(() => draw());
    } else if (t.matches("[data-att-session]")) { S.attSession = t.value; draw(); }
    else if (t.matches("[data-post-topic]")) {
      await busy(null, () => db().update("posts", { id: t.dataset.postTopic }, { topic: t.value || null, topic_source: t.value ? "manual" : null })).then(() => toast("주제를 지정했습니다.", "success")).catch(() => draw());
    }
  });

  root.addEventListener("click", async (e) => {
    const b = (s) => e.target.closest(s);
    if (b("[data-cid]")) { S.cid = b("[data-cid]").dataset.cid; S.view = "course"; S.wizard = null; S.tab = "overview"; S.lastSavedNew = null; await draw(); toContent(); return; }
    if (b("[data-new]")) { await startWizard(null); toContent(); return; }
    if (b("[data-view]")) { S.view = b("[data-view]").dataset.view; S.wizard = null; await draw(); toContent(); return; }
    if (b("[data-edit]")) { await startWizard(S.cid); toContent(); return; }
    if (b("[data-cancel-wizard]")) { if (confirm("저장하지 않은 내용은 사라집니다. 닫을까요?")) { S.wizard = null; draw(); } return; }
    // 로그인 상자의 data-step 과 구분 (마법사가 열려 있을 때만)
    if (S.wizard && b("[data-step]")) { collect(); if (S.wizard.isNew && !validateStep(S.wizard.step) && +b("[data-step]").dataset.step > S.wizard.step) { draw(); return; } S.wizard.step = +b("[data-step]").dataset.step; draw(); return; }
    if (b("[data-prev]")) { e.preventDefault(); collect(); S.wizard.step--; S.wizard.errors = {}; draw(); return; }
    if (b("[data-next]")) { e.preventDefault(); collect(); if (validateStep(S.wizard.step)) S.wizard.step++; draw(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (b("[data-add-assign]")) { e.preventDefault(); collect(); const r = S.wizard.raw; r.assignments.push({ id: "a" + (r.assignments.length + 1), week: 1, title: "", desc: "", accept: ".pdf,.docx,.hwp", maxSizeMB: 20, checklist: [{ text: "AI 사용 내역을 밝혔다", required: true }] }); draw(); return; }
    if (b("[data-del-assign]")) { e.preventDefault(); collect(); S.wizard.raw.assignments.splice(+b("[data-del-assign]").dataset.delAssign, 1); draw(); return; }
    if (b("[data-add-poll]")) { e.preventDefault(); collect(); const r = S.wizard.raw; r.polls.push({ id: "p" + (r.polls.length + 1), question: "", options: [], open: true }); draw(); return; }
    if (b("[data-del-poll]")) { e.preventDefault(); collect(); S.wizard.raw.polls.splice(+b("[data-del-poll]").dataset.delPoll, 1); draw(); return; }
    if (b("[data-save]")) { e.preventDefault(); saveWizard(b("[data-save]").dataset.save, b("[data-save]")); return; }
    if (b("[data-atab]")) { S.tab = b("[data-atab]").dataset.atab; draw(); return; }
    if (b("[data-publish]")) {
      const c = course(), on = b("[data-publish]").dataset.publish === "1";
      await busy(b("[data-publish]"), () => db().update("courses", { id: c.id }, { published: on, updated_at: now().toISOString() })).then(async () => { await App.loadCourses(); toast(on ? "공개했습니다. 사이트에 바로 표시됩니다." : "비공개로 전환했습니다.", "success"); draw(); }).catch(() => {});
      return;
    }
    if (b("[data-del-course]")) {
      const c = course();
      if ($("#delConfirm").value.trim() !== c.id) return toast("과목 ID를 정확히 입력해 주세요.", "error");
      await busy(b("[data-del-course]"), async () => { await db().remove("courses", { id: c.id }); await db().remove("course_secrets", { course_id: c.id }).catch(() => {}); await App.loadCourses(); })
        .then(() => { S.cid = App.allCourses[0] ? App.allCourses[0].id : null; toast("교과목을 삭제했습니다.", "success"); draw(); }).catch(() => {});
      return;
    }
    if (b("[data-enf]")) { S.enFilter = b("[data-enf]").dataset.enf; draw(); return; }
    if (b("[data-approve-all]")) {
      const c = course(), D = S.data, cap = +c.application.capacity || 0;
      let room = cap ? cap - D.enrollments.filter((x) => x.status === "승인").length : Infinity;
      const targets = D.enrollments.filter((x) => x.status === "대기").filter(() => room-- > 0);
      await busy(b("[data-approve-all]"), async () => { for (const t of targets) await db().update("enrollments", { id: t.id }, { status: "승인" }); }).then(() => { toast(`${targets.length}명을 승인했습니다.`, "success"); draw(); }).catch(() => {});
      return;
    }
    if (b("[data-notice-edit]")) { S.noticeEdit = b("[data-notice-edit]").dataset.noticeEdit; draw(); return; }
    if (b("[data-notice-cancel]")) { S.noticeEdit = null; draw(); return; }
    if (b("[data-notice-del]")) { if (!confirm("이 공지를 삭제할까요?")) return; await busy(null, () => db().remove("notices", { id: b("[data-notice-del]").dataset.noticeDel })).then(() => draw()).catch(() => {}); return; }
    if (b("[data-asel]")) { S.assignSel = b("[data-asel]").dataset.asel; draw(); return; }
    if (b("[data-file]")) { const url = await db().fileUrl(b("[data-file]").dataset.file).catch((x) => toast(x.message, "error")); if (url) window.open(url, "_blank", "noopener"); else toast("파일을 찾을 수 없습니다. (데모 모드에서는 이 브라우저에서 올린 파일만 열립니다)", "error"); return; }
    if (b("[data-rf]")) { S.reviewFilter = b("[data-rf]").dataset.rf; draw(); return; }
    if (b("[data-run-ai]")) { await busy(b("[data-run-ai]"), () => db().ai({ course_id: S.cid, kind: b("[data-run-ai]").dataset.runAi })).then(() => { toast("AI 분석을 실행했습니다.", "success"); draw(); }).catch(() => {}); return; }
    if (b("[data-rv]")) { e.preventDefault(); reviewAction(b("[data-rv]")); return; }
    if (b("[data-post-del]")) { if (!confirm("이 글을 삭제할까요?")) return; await busy(null, () => db().remove("posts", { id: b("[data-post-del]").dataset.postDel })).then(() => draw()).catch(() => {}); return; }
    if (b("[data-members-export]")) { exportMembers(); toast("회원 명부 엑셀 파일을 만들었습니다.", "success"); return; }
    if (b("[data-export]")) { exportCourse(course(), S.data); toast("엑셀 파일을 만들었습니다.", "success"); return; }
    if (b("[data-dl]")) { download(b("[data-dl]").dataset.dl); return; }
    if (b("[data-import-cancel]")) { S.importPreview = null; draw(); return; }
    if (b("[data-import-apply]")) { await applyImport(S.importPreview.courses, $("#impNotices").checked, b("[data-import-apply]")).catch(() => {}); S.importPreview = null; draw(); return; }
    if (b("[data-import-config]")) {
      if (!confirm(`config.js의 교과목 ${(App.C.courses || []).length}개를 가져옵니다. 같은 ID의 과목은 덮어씁니다. 계속할까요?`)) return;
      await applyImport((App.C.courses || []).map((c, i) => Object.assign({ published: true, sort: i }, c)), true, b("[data-import-config]")).catch(() => {});
      draw();
    }
  });

  // 좁은 화면에서는 목록 아래에 있는 내용 영역으로 이동
  function toContent() {
    if (window.innerWidth > 960) return;
    const el = $("#adminContent");
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 76, behavior: "smooth" });
  }

  async function reviewAction(btn) {
    const form = btn.closest("[data-review]");
    const r = S.data.reviews.find((x) => x.id === form.dataset.review);
    const act = btn.dataset.rv;
    const u = App.auth.user();
    if (act === "rerun") {
      await busy(btn, () => db().ai({ course_id: S.cid, kind: r.kind, target_id: r.target_id })).then(async () => { await db().update("ai_reviews", { id: r.id }, { status: "rejected", reviewed_at: now().toISOString(), reviewer: u.email }); toast("AI를 다시 실행했습니다. 새 결과가 검토 대기에 추가되었습니다.", "success"); draw(); }).catch(() => {});
      return;
    }
    if (act === "reject" || act === "hide") {
      await busy(btn, () => db().update("ai_reviews", { id: r.id }, { status: act === "hide" ? "pending" : "rejected", reviewed_at: now().toISOString(), reviewer: u.email })).then(() => { toast(act === "hide" ? "학생 화면에서 숨겼습니다." : "반려했습니다.", "success"); draw(); }).catch(() => {});
      return;
    }
    const base = clone(r.final_output || r.ai_output || {});
    const f = form.elements;
    if (r.kind === "discussion_summary") base.overview = f.overview.value.trim();
    else {
      (base.criteria || []).forEach((c, i) => { c.score = +f["score" + i].value; c.comment = f["comment" + i].value.trim(); });
      base.overall = f.overall.value.trim();
      if (f.strengths) base.strengths = lines(f.strengths.value);
      if (f.improvements) base.improvements = lines(f.improvements.value);
      if (f.suggestions) base.suggestions = lines(f.suggestions.value);
      base.instructor_comment = f.instructor_comment.value.trim();
    }
    const changed = JSON.stringify(base) !== JSON.stringify(r.ai_output);
    await busy(btn, () => db().update("ai_reviews", { id: r.id }, { final_output: changed ? base : null, status: "approved", reviewed_at: now().toISOString(), reviewer: u.email }))
      .then(() => { toast(changed ? "수정 내용을 반영해 학생에게 공개했습니다." : "검토 완료 — 학생에게 공개했습니다.", "success"); draw(); }).catch(() => {});
  }

  App.on("auth", () => { S.wizard = null; route(); });
  App.ready.then(route).catch(() => route());
})();
