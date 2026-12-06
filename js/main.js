/* 소개 영역(1단계)과 헤더를 그리는 스크립트입니다. 콘텐츠 수정은 config.js에서 하세요. */
(function () {
  "use strict";
  const C = window.SITE_CONFIG;
  if (!C || !window.App) {
    document.body.insertAdjacentHTML("afterbegin", '<p style="padding:2rem;color:#c00">config.js를 불러오지 못했습니다. 쉼표·따옴표 오류가 없는지 확인하세요.</p>');
    return;
  }
  const { $, $$, esc, courses, course, setCourse, on, goTo } = App;
  const get = (path) => path.split(".").reduce((o, k) => (o ? o[k] : undefined), C);

  /* ---- 단순 텍스트 바인딩 ---- */
  document.title = C.site.title;
  $$("[data-bind]").forEach((el) => { el.textContent = get(el.dataset.bind) ?? ""; });

  /* ---- 메뉴·과목 선택·내 강의실 ---- */
  $("#nav").innerHTML = C.nav.map((n) => n.dropdown === "courses"
    ? `<div class="nav-drop" id="courseDrop">
        <button type="button" class="nav-drop__btn" aria-haspopup="true" aria-expanded="false" aria-controls="courseMenu">${esc(n.label)} <span class="nav-drop__caret" aria-hidden="true">▾</span></button>
        <div class="nav-drop__menu" id="courseMenu" role="menu" aria-label="${esc(n.label)}"></div>
      </div>`
    : n.href // 다른 페이지로 가는 메뉴 (예: 관리자 화면)
      ? `<a href="${esc(n.href)}" class="nav__page ${esc(n.className || "")}">${n.icon ? `<span aria-hidden="true">${esc(n.icon)}</span> ` : ""}${esc(n.label)}</a>`
      : `<a href="#${esc(n.target)}" data-target="${esc(n.target)}">${esc(n.label)}</a>`).join("");

  /* 개설 교과목 드롭다운: 고르면 해당 과목으로 바뀌고 커리큘럼으로 이동 */
  const drop = $("#courseDrop");
  const dropBtn = drop && $(".nav-drop__btn", drop), dropMenu = drop && $("#courseMenu");
  const setDrop = (open) => { if (!drop) return; drop.classList.toggle("is-open", open); dropBtn.setAttribute("aria-expanded", open); };
  const dropCfg = C.nav.find((n) => n.dropdown === "courses") || {};
  const renderSelect = () => {
    if (!dropMenu) return;
    const cur = course() ? course().id : "";
    const ids = dropCfg.courses;
    const list = ids && ids.length ? ids.map((id) => courses.find((c) => c.id === id)).filter(Boolean) : courses;
    dropMenu.innerHTML = list.length
      ? list.map((c) => `<button type="button" role="menuitemradio" aria-checked="${c.id === cur}" class="nav-drop__item ${c.id === cur ? "is-current" : ""}" data-course="${esc(c.id)}">
          <span class="nav-drop__name">${esc(c.name)}</span><small>${esc(c.term || "")} · ${esc(c.dayText)} ${esc(c.timeText)}</small></button>`).join("")
      : '<p class="nav-drop__empty">공개된 과목이 없습니다.</p>';
  };
  if (drop) {
    dropBtn.addEventListener("click", (e) => { e.stopPropagation(); setDrop(!drop.classList.contains("is-open")); });
    dropMenu.addEventListener("click", (e) => {
      const b = e.target.closest("[data-course]");
      if (!b) return;
      setCourse(b.dataset.course);
      setDrop(false);
      $("#navPanel").classList.remove("is-open"); $("#navToggle").setAttribute("aria-expanded", false);
      goTo("curriculum");
    });
    document.addEventListener("click", (e) => { if (!drop.contains(e.target)) setDrop(false); });
    drop.addEventListener("keydown", (e) => {
      const items = $$(".nav-drop__item", dropMenu), i = items.indexOf(document.activeElement);
      if (e.key === "Escape") { setDrop(false); dropBtn.focus(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); setDrop(true); (items[i + 1] || items[0]).focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); (items[i - 1] || items[items.length - 1]).focus(); }
    });
  }
  const cta = $("#navCta");
  cta.href = "#" + (C.navCta ? C.navCta.target : "classroom");
  const renderCta = () => {
    const en = App.my.enrollment;
    cta.innerHTML = `${esc(C.navCta ? C.navCta.label : "내 강의실")}${en ? ` <span class="cta-user">${esc(en.name)}</span>` : ""}`;
  };
  on("courses", renderSelect);
  on("course", renderSelect);
  on("mine", renderCta);
  renderCta();
  App.ready.then(() => {
    renderSelect();
    $$("[data-count-auto=weeks]").forEach((el) => { el.dataset.count = courses[0] ? courses[0].weeks : 0; });
    if (App.bootError) document.body.insertAdjacentHTML("afterbegin", `<div class="boot-error">⚠️ ${esc(App.bootError)}</div>`);
    if (App.db && App.db.mode === "demo") document.body.insertAdjacentHTML("beforeend", '<div class="mode-badge" title="Supabase가 연결되지 않아 이 브라우저에만 저장됩니다">🧪 데모 모드</div>');
  });

  /* ---- 첫 화면 : 모션 그래픽 슬라이드 ---- */
  (function heroSlider() {
    const h = C.hero;
    const hero = $("#hero");
    const box = $("#heroSlides");
    if (!hero || !box) return;
    const slides = Array.isArray(h.slides) && h.slides.length ? h.slides : [{ type: "main" }];
    const lines = (s) => esc(s || "").replace(/\n/g, "<br>");
    const btn = (b, cls) => (b && b.label ? `<a class="btn ${cls}" href="${esc(b.link || "#")}">${esc(b.label)}</a>` : "");
    const anim = (i) => `class="anim" style="--i:${i}"`;

    /* 모션 그래픽 (core.js 의 App.VIZ 를 교과목·관리자 화면과 함께 씁니다) */
    const VIZ = App.VIZ;

    const courseMeta = (id) => {
      const c = (C.courses || []).find((x) => x.id === id);
      if (!c) return "";
      const chips = [c.term, c.classDays && c.time ? `매주 ${c.classDays.join("·")}요일 ${c.time.replace("-", " ~ ")}` : "", c.location].filter(Boolean);
      return `<ul class="hslide__meta">${chips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;
    };

    const render = (s, i) => {
      const label = `${i + 1} / ${slides.length}`;
      if (s.type === "main") {
        return `<div class="hslide hslide--main" role="group" aria-roledescription="slide" aria-label="${label}" data-title="${esc(h.title)}">
          <div class="container hero__inner">
            <span ${anim(0)}><span class="badge">${esc(h.badge)}</span></span>
            <p ${anim(1)}><span class="hero__dept">${esc(C.site.university)} ${esc(C.site.department)}</span></p>
            <h1 class="hero__title anim" style="--i:2">${esc(h.title)}</h1>
            <p class="hero__title-en anim" style="--i:3">${esc(h.titleEn)}</p>
            <p ${anim(4)}><span class="hero__subtitle">${esc(h.subtitle)}</span></p>
            <p class="hero__desc anim" style="--i:5">${esc(h.description)}</p>
            <div class="hero__actions anim" style="--i:6">${btn({ ...h.primaryButton, label: h.primaryButton.label + " →" }, "btn--primary")}${btn(h.secondaryButton, "btn--ghost")}</div>
          </div>
        </div>`;
      }
      const isCourse = s.type === "course";
      const pts = (s.points || []).map((p, k) =>
        typeof p === "string"
          ? `<li class="hslide__check anim" style="--i:${4 + k}">${esc(p)}</li>`
          : `<li class="hslide__card anim" style="--i:${4 + k}"><span class="hslide__icon">${esc(p.icon || "")}</span><b>${esc(p.title)}</b><small>${esc(p.text)}</small></li>`
      ).join("");
      const actions = isCourse
        ? `<button type="button" class="btn btn--primary" data-go-course="${esc(s.courseId)}" data-go="curriculum">과목 커리큘럼 →</button>` +
          `<button type="button" class="btn btn--ghost" data-go-course="${esc(s.courseId)}" data-go="apply">수강 신청</button>`
        : btn(s.button, "btn--primary");
      return `<div class="hslide hslide--split hslide--${esc(s.visual || "none")}" role="group" aria-roledescription="slide" aria-label="${label}" data-title="${esc((s.title || "").replace(/\n/g, " "))}">
        <div class="container hslide__grid">
          <div class="hslide__text">
            <span ${anim(0)}><span class="badge">${esc(s.badge || "")}</span></span>
            <h2 class="hslide__title anim" style="--i:1">${lines(s.title)}</h2>
            ${isCourse ? `<div class="anim" style="--i:2">${courseMeta(s.courseId)}</div>` : ""}
            <p class="hslide__desc anim" style="--i:3">${esc(s.description || "")}</p>
            ${pts ? `<ul class="${isCourse ? "hslide__checks" : "hslide__cards"}">${pts}</ul>` : ""}
            <div class="hero__actions hslide__actions anim" style="--i:8">${actions}</div>
          </div>
          <div class="hslide__visual">${VIZ[s.visual] ? VIZ[s.visual]() : ""}</div>
        </div>
      </div>`;
    };

    box.innerHTML = slides.map(render).join("");
    const els = $$(".hslide", box);
    const n = els.length;

    /* 과목 슬라이드 버튼 : 과목 선택 후 해당 영역으로 이동 */
    box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-go-course]");
      if (!b) return;
      setCourse(b.dataset.goCourse);
      goTo(b.dataset.go);
    });

    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const autoplay = n > 1 && Number(h.autoplaySec) > 0 && !reduce;
    hero.style.setProperty("--hero-dur", (Number(h.autoplaySec) || 7) + "s");
    hero.classList.toggle("is-autoplay", autoplay);

    let idx = 0, userPaused = !autoplay, hover = false, kbFocus = false;
    const dots = $("#heroDots");
    const pauseBtn = $('[data-hero="pause"]', hero);

    const syncPause = () => {
      const p = userPaused || hover || kbFocus || document.hidden;
      hero.classList.toggle("is-paused", p);
      box.setAttribute("aria-live", userPaused ? "polite" : "off");
      if (pauseBtn) {
        pauseBtn.textContent = userPaused ? "▶" : "❚❚";
        pauseBtn.setAttribute("aria-label", userPaused ? "자동 넘김 재생" : "자동 넘김 멈춤");
        pauseBtn.setAttribute("aria-pressed", String(userPaused));
      }
    };

    const show = (to) => {
      idx = (to + n) % n;
      els.forEach((el, k) => {
        const on = k === idx;
        el.classList.toggle("is-active", on);
        el.setAttribute("aria-hidden", String(!on));
        if (on) el.removeAttribute("inert"); else el.setAttribute("inert", "");
      });
      $$(".hero__dot", dots).forEach((d, k) => {
        d.classList.toggle("is-active", k === idx);
        if (k === idx) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current");
      });
    };

    if (n > 1) {
      $("#heroControls").hidden = false;
      if (!autoplay && pauseBtn) pauseBtn.hidden = true;
      dots.innerHTML = els.map((el, k) =>
        `<button type="button" class="hero__dot" data-dot="${k}" aria-label="${k + 1}번째 슬라이드: ${esc(el.dataset.title)}"><span class="hero__dot-fill"></span></button>`
      ).join("");
      /* 진행 막대 애니메이션이 끝나면 다음 장으로 (멈춤 시 막대도 멈춤) */
      dots.addEventListener("animationend", (e) => {
        if (autoplay && !userPaused && e.target.classList.contains("hero__dot-fill")) show(idx + 1);
      });
      $("#heroControls").addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.dot) show(+b.dataset.dot);
        else if (b.dataset.hero === "prev") show(idx - 1);
        else if (b.dataset.hero === "next") show(idx + 1);
        else if (b.dataset.hero === "pause") { userPaused = !userPaused; syncPause(); }
      });
      hero.addEventListener("keydown", (e) => {
        if (e.target.matches("input, textarea, select")) return;
        if (e.key === "ArrowLeft") { show(idx - 1); e.preventDefault(); }
        if (e.key === "ArrowRight") { show(idx + 1); e.preventDefault(); }
      });
      hero.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; syncPause(); } });
      hero.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { hover = false; syncPause(); } });
      hero.addEventListener("focusin", (e) => { kbFocus = e.target.matches(":focus-visible"); syncPause(); });
      hero.addEventListener("focusout", (e) => { if (!hero.contains(e.relatedTarget)) { kbFocus = false; syncPause(); } });
      document.addEventListener("visibilitychange", syncPause);
      /* 터치 스와이프 */
      let sx = 0, sy = 0;
      hero.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
      hero.addEventListener("touchend", (e) => {
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(idx + (dx < 0 ? 1 : -1));
      }, { passive: true });
    }
    show(0);
    syncPause();
  })();

  /* ---- 벚꽃잎 ---- */
  App.petals($(".petals"), 18);

  /* ---- 개요 카드 ---- */
  $("#overviewList").innerHTML = C.overview.items.map((it) => `
    <div class="card card--hover reveal">
      <div class="card__icon">${esc(it.icon)}</div>
      <p class="card__label">${esc(it.label)}</p>
      <p class="card__value">${esc(it.value)}</p>
    </div>`).join("");

  /* ---- 통계 ---- */
  $("#stats").hidden = !(C.stats || []).length; // 통계가 비어 있으면 영역 숨김
  $("#stats").innerHTML = (C.stats || []).map((s) => {
    const v = s.value === "auto-tools" ? C.aiTools.items.length : s.value === "auto-weeks" ? (C.courses && C.courses[0] ? C.courses[0].weeks || 15 : 15) : Number(s.value);
    return `<div class="stat"><div class="stat__num"><span data-count="${v}" ${s.value === "auto-weeks" ? 'data-count-auto="weeks"' : ""}>0</span><small>${esc(s.suffix)}</small></div><p class="stat__label">${esc(s.label)}</p></div>`;
  }).join("");

  /* ---- 장점 슬라이드 ---- */
  const slides = C.advantages.slides;
  $("#sliderTrack").innerHTML = slides.map((s, i) => `
    <div class="slide" aria-roledescription="slide" aria-label="${i + 1} / ${slides.length}">
      <div class="card">
        <div class="slide__icon">${esc(s.icon)}</div>
        <div>
          <p class="slide__num">POINT ${String(i + 1).padStart(2, "0")}</p>
          <h3 class="slide__title">${esc(s.title)}</h3>
          <p class="slide__text">${esc(s.text)}</p>
        </div>
      </div>
    </div>`).join("");
  $("#sliderDots").innerHTML = slides.map((_, i) => `<button aria-label="${i + 1}번 슬라이드"></button>`).join("");
  let cur = 0, timer;
  const dots = $$("#sliderDots button");
  const go = (i) => {
    cur = (i + slides.length) % slides.length;
    $("#sliderTrack").style.transform = `translateX(-${cur * 100}%)`;
    dots.forEach((d, k) => d.classList.toggle("is-active", k === cur));
  };
  const auto = () => { clearInterval(timer); timer = setInterval(() => go(cur + 1), 5000); };
  $(".slider__btn--prev").onclick = () => { go(cur - 1); auto(); };
  $(".slider__btn--next").onclick = () => { go(cur + 1); auto(); };
  dots.forEach((d, i) => (d.onclick = () => { go(i); auto(); }));
  const slider = $("#slider");
  slider.addEventListener("mouseenter", () => clearInterval(timer));
  slider.addEventListener("mouseleave", auto);
  let sx = null;
  slider.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
  slider.addEventListener("touchend", (e) => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 40) { go(cur + (dx < 0 ? 1 : -1)); auto(); }
    sx = null;
  });
  go(0); auto();

  /* ---- 수강 안내 ---- */
  const g = C.guide;
  $("#guideSteps").innerHTML = g.steps.map((s, i) => `
    <li class="card step reveal"><span class="step__num">${i + 1}</span>
      <p class="step__title">${esc(s.title)}</p><p class="step__text">${esc(s.text)}</p></li>`).join("");
  $("#evaluation").innerHTML = g.evaluation.map((e) => `
    <div class="eval"><div class="eval__row"><span>${esc(e.item)}</span><span>${Number(e.ratio)}%</span></div>
      <div class="eval__bar"><span data-width="${Number(e.ratio)}"></span></div></div>`).join("");
  $("#materials").innerHTML = C.materials.items.map((m) => `<li><span class="materials__icon">${esc(m.icon)}</span><span>${esc(m.text)}</span></li>`).join("");
  const enroll = $("#enrollLink");
  enroll.href = g.enrollLink;
  enroll.textContent = g.enrollLabel + " ↗";

  /* ---- AI 도구 ---- */
  $("#tools").innerHTML = C.aiTools.items.map((t) => `
    <div class="card card--hover tool reveal">
      <div class="card__icon">${esc(t.icon)}</div>
      <p class="tool__name">${esc(t.name)}</p>
      <span class="tool__cat">${esc(t.category)}</span>
      <p class="tool__desc">${esc(t.desc)}</p>
    </div>`).join("");

  /* ---- FAQ 아코디언 ---- */
  $("#faqList").innerHTML = C.faq.items.map((f, i) => `
    <div class="faq__item">
      <button class="faq__q" aria-expanded="false" aria-controls="faq-a-${i}"><span>${esc(f.q)}</span><i class="faq__icon">+</i></button>
      <div class="faq__a" id="faq-a-${i}" role="region"><p>${esc(f.a)}</p></div>
    </div>`).join("");
  $$(".faq__q").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = btn.parentElement, ans = item.querySelector(".faq__a");
      const open = !item.classList.contains("is-open");
      item.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", open);
      ans.style.maxHeight = open ? ans.scrollHeight + "px" : 0;
    });
  });

  /* ---- 헤더 그림자·맨 위로 버튼·현재 메뉴 표시 ---- */
  const header = $("#header"), toTop = $("#toTop");
  const navLinks = $$(".nav a");
  const onScroll = () => {
    const y = window.scrollY;
    header.classList.toggle("is-scrolled", y > 10);
    toTop.classList.toggle("is-visible", y > 500);
    let active = null;
    C.nav.forEach((n) => {
      const sec = document.getElementById(n.target);
      if (sec && sec.getBoundingClientRect().top < window.innerHeight * 0.35) active = n.target;
    });
    navLinks.forEach((a) => a.classList.toggle("is-active", a.dataset.target === active));
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  /* ---- 모바일 메뉴 ---- */
  const toggle = $("#navToggle"), panel = $("#navPanel");
  const closeMenu = () => { panel.classList.remove("is-open"); toggle.setAttribute("aria-expanded", false); };
  toggle.addEventListener("click", () => toggle.setAttribute("aria-expanded", panel.classList.toggle("is-open")));
  $$("a", panel).forEach((a) => a.addEventListener("click", closeMenu));

  /* ---- 스크롤 등장·숫자 카운트·평가 막대 (나중에 그려진 요소도 처리) ---- */
  const countUp = (el) => {
    const end = Number(el.dataset.count), t0 = performance.now(), dur = 1400;
    const step = (t) => {
      const p = Math.min((t - t0) / dur, 1);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      if (el.classList.contains("reveal")) el.classList.add("is-visible");
      if (el.dataset.count !== undefined) countUp(el);
      if (el.dataset.width !== undefined) el.style.width = el.dataset.width + "%";
      io.unobserve(el);
    });
  }, { threshold: 0.15 });
  const observe = () => $$(".reveal:not(.is-visible), [data-count], [data-width]").forEach((el) => { if (!el.dataset.obs) { el.dataset.obs = 1; io.observe(el); } });
  observe();
  App.observe = observe;
})();
