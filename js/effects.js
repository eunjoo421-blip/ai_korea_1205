/* 과목 탭, 과목별 개강 안내 팝업, 첫 방문 환영 효과
 * config.js의 courses[].openingPopup.enabled / welcomeEffect.enabled 로 켜고 끕니다. */
(function () {
  "use strict";
  const { $, $$, esc, ymd, now, fmtFull, hm, courses, course, setCourse, on, Store, toast, goTo } = App;

  /* ---------- 섹션별 과목 탭 (헤더의 과목 선택과 연동) ---------- */
  function renderTabs() {
    const c = course();
    $$("[data-course-tabs]").forEach((box) => {
      box.hidden = courses.length < 2;
      if (box.hidden) return;
      box.innerHTML = courses.map((x) => `<button class="course-tab ${c && x.id === c.id ? "is-active" : ""}" data-course="${esc(x.id)}" aria-pressed="${c && x.id === c.id}">
        <span>${esc(x.name)}</span><small>${esc(x.term || "")}</small></button>`).join("");
    });
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-course]");
    if (b) setCourse(b.dataset.course);
  });

  /* ---------- 환영 효과 ---------- */
  function burst() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const layer = document.createElement("div");
    layer.className = "burst";
    layer.setAttribute("aria-hidden", "true");
    const emojis = ["🌸", "🌸", "💮", "✨", "💜"];
    for (let i = 0; i < 42; i++) {
      const p = document.createElement("span");
      const angle = Math.random() * Math.PI * 2, dist = 180 + Math.random() * 320;
      p.textContent = emojis[i % emojis.length];
      p.style.setProperty("--x", Math.cos(angle) * dist + "px");
      p.style.setProperty("--y", Math.sin(angle) * dist * 0.7 + 160 + "px");
      p.style.setProperty("--r", Math.random() * 720 - 360 + "deg");
      p.style.fontSize = 14 + Math.random() * 18 + "px";
      p.style.animationDelay = Math.random() * 0.25 + "s";
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 3200);
  }

  /* ---------- 개강 안내 팝업 ---------- */
  let lastFocus = null;
  function openPopup(c) {
    const P = c.openingPopup;
    closePopup();
    lastFocus = document.activeElement;
    const first = c.sessions.find((s) => !s.cancelled);
    const wrap = document.createElement("div");
    wrap.className = "modal";
    wrap.innerHTML = `
      <div class="modal__backdrop" data-close></div>
      <div class="modal__box" role="dialog" aria-modal="true" aria-labelledby="popupTitle">
        <button class="modal__x" data-close aria-label="닫기">×</button>
        <div class="modal__deco">🌸</div>
        <span class="badge badge--sm">${esc(P.badge || "개강 안내")}</span>
        <h3 id="popupTitle">${esc(P.title || c.name + " 개강 안내")}</h3>
        <p class="modal__course">${esc(c.name)} · ${esc(c.term || "")}</p>
        <p class="modal__msg">${esc(P.message || "")}</p>
        <ul class="modal__info">
          ${first ? `<li><span>첫 수업</span><b>${fmtFull(first.date)} ${hm(first.start)}</b></li>` : ""}
          <li><span>수업 시간</span><b>매주 ${c.dayText} ${c.timeText}</b></li>
          <li><span>장소</span><b>${esc(c.location || "추후 공지")}</b></li>
        </ul>
        <div class="modal__actions">
          <button class="btn btn--primary" data-go="${esc(P.buttonTarget || "curriculum")}">${esc(P.buttonLabel || "커리큘럼 보기")}</button>
          <button class="btn btn--ghost" data-close>닫기</button>
        </div>
        <label class="check modal__hide"><input type="checkbox" id="popupHide" /> <span>오늘 하루 보지 않기</span></label>
      </div>`;
    document.body.appendChild(wrap);
    document.body.classList.add("no-scroll");
    requestAnimationFrame(() => wrap.classList.add("is-open"));
    const close = () => {
      if ($("#popupHide", wrap).checked) Store.set(`popupHide:${c.id}`, ymd(now()));
      closePopup();
    };
    wrap.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) close();
      const g = e.target.closest("[data-go]");
      if (g) { close(); goTo(g.dataset.go); }
    });
    wrap.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") { // 포커스가 팝업 밖으로 나가지 않게
        const f = $$("button, input", wrap).filter((x) => x.offsetParent);
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    $(".modal__actions .btn", wrap).focus();
  }
  function closePopup() {
    const m = $(".modal");
    if (!m) return;
    m.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
    setTimeout(() => m.remove(), 250);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- 과목별 진입 처리 ---------- */
  const shown = new Set();
  function enter(c) {
    if (!c) return;
    let delay = 300;
    const W = c.welcomeEffect;
    if (W && W.enabled && !Store.get(`welcomed:${c.id}`)) {
      Store.set(`welcomed:${c.id}`, ymd(now()));
      setTimeout(() => { burst(); toast(W.message || `${c.name}에 오신 것을 환영합니다! 🌸`, "welcome"); }, 250);
      delay = 1500;
    }
    const P = c.openingPopup;
    if (P && P.enabled && !shown.has(c.id) && Store.get(`popupHide:${c.id}`) !== ymd(now())) {
      shown.add(c.id);
      setTimeout(() => { if (course() && course().id === c.id) openPopup(c); }, delay);
    }
  }

  /* 실시간 구독 (운영 모드): 현재 과목의 투표·게시판·공지·AI 결과 변경을 바로 반영 */
  let unsubs = [];
  function subscribe(c) {
    unsubs.forEach((f) => f()); unsubs = [];
    if (c && App.db) ["poll_votes", "posts", "notices", "ai_reviews"].forEach((t) => unsubs.push(App.db.subscribe(t, c.id)));
  }
  on("course", (c) => { renderTabs(); enter(c); subscribe(c); });
  on("courses", renderTabs);
  App.ready.then(() => { renderTabs(); enter(course()); subscribe(course()); });
  App.openPopup = () => course() && openPopup(course());
})();
