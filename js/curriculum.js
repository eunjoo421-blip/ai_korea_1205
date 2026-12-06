/* 과목별 커리큘럼: 주차별 펼침 화면 (수업 일시·장소·학습 내용·참고 영상·과제) */
(function () {
  "use strict";
  const { $, esc, fmtDate, fmtFull, hm, now, course, currentWeek, on, emit, dueHTML, startOfDay } = App;
  const submission = (c, user, aid) => (user ? App.my.subs[aid] || null : null);
  const root = $("#curriculumApp");
  if (!root) return;
  let openSet = new Set();
  let shownCourse = null;

  const ytId = (url) => { const m = String(url || "").match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : null; };

  function videoHTML(v) {
    const id = ytId(v.url);
    if (id) {
      return `<button class="video video--embed" data-yt="${id}" aria-label="${esc(v.title)} 재생">
        <img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" />
        <span class="video__play">▶</span><span class="video__title">${esc(v.title)}</span></button>`;
    }
    return `<a class="video video--link" href="${esc(v.url)}" target="_blank" rel="noopener">
      <span class="video__icon">▶</span><span><b>${esc(v.title)}</b><small>${esc(v.note || "영상 보러 가기")} ↗</small></span></a>`;
  }

  function statusPill(c, a, user) {
    const r = App.remaining(a.dueDate);
    if (submission(c, user, a.id)) return `<span class="pill pill--ok">제출 완료</span>`;
    if (r.past) return `<span class="pill pill--gray">${user ? "미제출 · 마감" : "마감"}</span>`;
    return `<span class="pill ${r.urgent ? "pill--hot" : "pill--pink"}">${r.dday}</span>`;
  }

  function assignHTML(c, a, user) {
    const sub = submission(c, user, a.id);
    const past = App.remaining(a.dueDate).past;
    const label = sub ? "제출 내역 보기" : past && !a.allowLate ? "과제 확인" : "제출하기";
    return `<div class="assign-card">
      <div class="assign-card__top"><span class="pill pill--purple">과제</span>${statusPill(c, a, user)}</div>
      <h5 class="assign-card__title">${esc(a.title)}</h5>
      <p class="assign-card__desc">${esc(a.desc || "")}</p>
      <dl class="assign-card__meta">
        <div><dt>마감</dt><dd>${fmtFull(a.dueDate)} ${hm(a.dueDate)}</dd></div>
        <div><dt>남은 시간</dt><dd>${dueHTML(a.dueDate)}</dd></div>
      </dl>
      <button class="btn btn--primary btn--sm" data-submit="${esc(a.id)}">${label} →</button>
    </div>`;
  }

  function weekHTML(c, w, cw, user) {
    const open = openSet.has(w.no);
    const dates = w.sessions.map((s) => fmtDate(s.date)).join(", ") || "수업 없음";
    const hasCancel = w.sessions.some((s) => s.cancelled);
    return `<div class="acc ${open ? "is-open" : ""} ${cw === w.no ? "is-current" : ""}" id="week-${w.no}" data-week="${w.no}">
      <button class="acc__head" aria-expanded="${open}" aria-controls="week-body-${w.no}">
        <span class="week__no"><span><b>${w.no}</b>주차</span></span>
        <span class="acc__main">
          <span class="acc__title">${esc(w.title)}</span>
          <span class="acc__meta">${esc(dates)}
            ${cw === w.no ? '<span class="pill pill--pink">이번 주</span>' : ""}
            ${w.assignments.length ? `<span class="pill pill--purple">과제 ${w.assignments.length}</span>` : ""}
            ${hasCancel ? '<span class="pill pill--gray">휴강 있음</span>' : ""}</span>
        </span>
        <span class="acc__chev" aria-hidden="true">⌄</span>
      </button>
      <div class="acc__body" id="week-body-${w.no}" role="region"><div class="acc__inner"><div class="acc__content">
        <div class="week-grid">
          <div>
            <h4 class="mini-title">🗓️ 수업 일시</h4>
            <ul class="session-list">${w.sessions.length ? w.sessions.map((s) => `
              <li class="${s.cancelled ? "is-cancelled" : ""}"><b>${fmtDate(s.date)}</b> ${hm(s.start)}~${hm(s.end)}
                ${s.cancelled ? `<span class="pill pill--gray">휴강 · ${esc(s.cancelled)}</span>` : ""}</li>`).join("") : "<li>이 주에는 수업이 없습니다.</li>"}</ul>
            <h4 class="mini-title">📍 장소</h4>
            <p>${esc(w.location || "추후 공지")}</p>
            <h4 class="mini-title">📖 학습 내용</h4>
            ${w.desc ? `<p class="muted">${esc(w.desc)}</p>` : ""}
            ${w.content.length ? `<ul class="bullet">${w.content.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : w.desc ? "" : '<p class="muted">추후 공지됩니다.</p>'}
          </div>
          <div>
            <h4 class="mini-title">🎬 참고 영상</h4>
            ${w.videos.length ? `<div class="videos">${w.videos.map(videoHTML).join("")}</div>` : '<p class="muted">등록된 영상이 없습니다.</p>'}
          </div>
        </div>
        ${w.assignments.length ? `<h4 class="mini-title">📝 과제</h4><div class="assign-list">${w.assignments.map((a) => assignHTML(c, a, user)).join("")}</div>` : ""}
      </div></div></div>
    </div>`;
  }

  function render() {
    const c = course();
    if (!c) { root.innerHTML = '<p class="empty">등록된 과목이 없습니다. config.js의 courses를 확인하세요.</p>'; return; }
    const cw = currentWeek(c);
    const fresh = shownCourse !== c.id; // 과목이 바뀔 때만 등장 애니메이션
    if (fresh) { openSet = new Set([cw || 1]); shownCourse = c.id; }
    const user = App.approved();
    const live = c.sessions.filter((s) => !s.cancelled);
    const held = live.length;
    const done = live.filter((s) => s.end <= now()).length;
    const pct = held ? Math.round((done / held) * 100) : 0;
    const status = now() < c.firstDate ? `개강 D-${Math.ceil((startOfDay(c.firstDate) - startOfDay(now())) / 864e5)}` : done >= held ? "종강" : cw ? `${cw}주차 진행 중` : "진행 중";
    const visual = App.courseVisual(c.id);
    const anim = (i) => `class="anim" style="--i:${i}"`;
    root.innerHTML = `
      <div class="course-hero course-hero--${visual} ${fresh ? "is-live" : ""}">
        <div class="petals" aria-hidden="true"></div>
        <div class="course-hero__grid">
          <div class="course-hero__text">
            <span ${anim(0)}><span class="badge badge--sm">${esc(c.term || "개설 교과목")}</span> <span class="course-hero__status">${esc(status)}</span></span>
            <h3 class="course-hero__title anim" style="--i:1">${esc(c.name)}</h3>
            ${c.summary ? `<p class="course-hero__desc anim" style="--i:2">${esc(c.summary)}</p>` : ""}
            <ul class="hslide__meta anim" style="--i:3">
              <li>📅 ${fmtFull(c.firstDate)} ~ ${fmtDate(c.lastSession)}</li>
              <li>🗓️ 매주 ${c.dayText} ${c.timeText}</li>
              <li>📍 ${esc(c.location || "추후 공지")}</li>
            </ul>
            <ul class="course-hero__stats anim" style="--i:4">
              <li><b>${c.weeks}</b><small>주차</small></li>
              <li><b>${held}</b><small>수업</small></li>
              <li><b>${c.assignments.length}</b><small>과제</small></li>
              <li class="course-hero__prog"><b>${pct}<em>%</em></b><small>진도</small><span class="course-hero__bar"><i style="width:${pct}%"></i></span></li>
            </ul>
            <div class="hero__actions hslide__actions anim" style="--i:5">
              <a class="btn btn--primary" href="#apply">수강 신청 →</a>
              <a class="btn btn--ghost" href="#classroom">내 강의실</a>
            </div>
          </div>
          <div class="course-hero__visual">${App.VIZ[visual]()}</div>
        </div>
      </div>
      <div class="week-tools">
        <button class="link-btn" data-act="current">이번 주로 이동</button>
        <button class="link-btn" data-act="expand">모두 펼치기</button>
        <button class="link-btn" data-act="collapse">모두 접기</button>
      </div>
      ${c.phases.map((ph) => {
        const ws = c.weekList.filter((w) => w.no >= ph.weeks[0] && w.no <= ph.weeks[1]);
        if (!ws.length) return "";
        return `<div class="phase">${ph.name ? `<span class="phase__name">${esc(ph.name)}</span>` : ""}<div class="acc-list">${ws.map((w) => weekHTML(c, w, cw, user)).join("")}</div></div>`;
      }).join("")}
      ${(() => { // phases에 포함되지 않은 주차 (주차 수를 늘린 경우)
        const covered = new Set();
        c.phases.forEach((ph) => { for (let i = ph.weeks[0]; i <= ph.weeks[1]; i++) covered.add(i); });
        const rest = c.weekList.filter((w) => !covered.has(w.no));
        return rest.length ? `<div class="phase"><span class="phase__name">추가 주차</span><div class="acc-list">${rest.map((w) => weekHTML(c, w, cw, user)).join("")}</div></div>` : "";
      })()}`;
    App.petals($(".course-hero .petals", root), 10);
  }

  function setOpen(no, open) {
    const el = $(`#week-${no}`, root);
    if (!el) return;
    open ? openSet.add(no) : openSet.delete(no);
    el.classList.toggle("is-open", open);
    $(".acc__head", el).setAttribute("aria-expanded", open);
  }

  root.addEventListener("click", (e) => {
    const head = e.target.closest(".acc__head");
    if (head) { const no = +head.parentElement.dataset.week; setOpen(no, !openSet.has(no)); return; }
    const yt = e.target.closest("[data-yt]");
    if (yt) {
      yt.outerHTML = `<div class="video video--frame"><iframe src="https://www.youtube-nocookie.com/embed/${yt.dataset.yt}?autoplay=1" title="참고 영상" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
      return;
    }
    const sb = e.target.closest("[data-submit]");
    if (sb) { emit("openAssignment", sb.dataset.submit); return; }
    const act = e.target.closest("[data-act]");
    if (act) {
      const c = course();
      if (act.dataset.act === "expand") c.weekList.forEach((w) => setOpen(w.no, true));
      if (act.dataset.act === "collapse") c.weekList.forEach((w) => setOpen(w.no, false));
      if (act.dataset.act === "current") {
        const cw = currentWeek(c);
        if (!cw) { App.toast(now() < c.firstDate ? "아직 개강 전입니다. 1주차를 보여 드릴게요." : "종강한 과목입니다."); }
        emit("openWeek", cw || (now() < c.firstDate ? 1 : c.weeks));
      }
    }
  });

  on("openWeek", (no) => {
    setOpen(no, true);
    const el = $(`#week-${no}`, root);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  });
  on("course", render);
  on("mine", render);
  App.ready.then(render);
})();
