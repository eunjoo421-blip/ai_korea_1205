/* eBook 뷰어 (ebook.html?p=주소[&embed=1])
 * - 「AI 페이지 생성 → eBook(전체 주차 한번에)」으로 만든 원고를 책처럼 넘겨 봅니다.
 * - embed=1: 다른 페이지(대문 「eBook 뷰어」 섹션 등)의 iframe 안에서 쓰는 형식. 사이트 머리글 없이 뷰어만 표시합니다.
 * - 공개(published)된 eBook만 보입니다. 초안은 관리자로 로그인한 경우에만 보입니다(서버 접근 규칙).
 * - 모든 글자는 escape 해서 그립니다. */
(function () {
  "use strict";
  const { $, $$, esc } = App;
  const C = window.SITE_CONFIG || {};
  const SD = App.Studio;
  const embed = document.documentElement.classList.contains("eb-embed");
  const root = $("#ebookApp");
  const slug = new URLSearchParams(location.search).get("p") || "";
  const logo = $("#ebLogo");
  if (logo) logo.textContent = (C.site && C.site.logoText) || "인공지능활용영어교수법";

  const E = { row: null, pages: [], i: 0, font: +(localStorage.getItem("eb-font") || 100), toc: false };

  const list = (arr, cls = "bullet") => ((arr || []).filter(Boolean).length ? `<ul class="${cls}">${arr.filter(Boolean).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : "");

  function phaseOf(week) {
    const c = E.row.course_id && App.courseById(E.row.course_id, true);
    const ph = c && (c.phases || []).find((p) => week >= p.weeks[0] && week <= p.weeks[1]);
    return ph && ph.name ? ph.name : "";
  }
  function datesOf(week) {
    const c = E.row.course_id && App.courseById(E.row.course_id, true);
    const w = c && (c.weekList || []).find((x) => x.no === week);
    return w && w.sessions.length ? w.sessions.map((s) => App.fmtDate(s.date)).join(", ") : "";
  }

  /* ---------- 페이지 그리기 ---------- */
  function coverHTML() {
    const d = E.row.data, img = SD.safeImg(E.row.image_url);
    const prog = SD.ebookProgress(E.row);
    return `<div class="eb-cover">
      ${img ? `<figure class="eb-cover__fig"><img src="${esc(img)}" alt="${esc(d.image_alt || "")}" /></figure>` : `<div class="eb-cover__fig eb-cover__fig--none" aria-hidden="true">📘</div>`}
      <div class="eb-cover__text">
        <span class="badge badge--sm">eBook · ${prog.total}주 과정</span>
        <h1 class="eb-cover__title">${esc(d.title || E.row.title)}</h1>
        ${d.subtitle ? `<p class="eb-cover__sub">${esc(d.subtitle)}</p>` : ""}
        ${d.intro ? `<p class="eb-cover__intro">${esc(d.intro)}</p>` : ""}
        <button type="button" class="btn btn--primary" data-eb-go="1">읽기 시작 →</button>
        <h2 class="eb-mini">차례</h2>
        <ol class="eb-toc-inline">${E.pages.slice(1).map((p, k) => `<li><button type="button" data-eb-go="${k + 1}"><b>${p.ch ? p.ch.week : p.week}주차</b> ${esc(p.ch ? p.ch.title : "준비 중")}</button></li>`).join("")}</ol>
      </div>
    </div>`;
  }
  function chapterHTML(pg) {
    const ch = pg.ch;
    if (!ch) {
      return `<div class="eb-ch eb-ch--empty"><span class="eb-ch__week">${pg.week}주차</span><h2 class="eb-ch__title">아직 원고가 없는 주차입니다</h2>
        <p class="muted">교수자가 eBook 생성을 마치면 이 주차 내용이 채워집니다.</p></div>`;
    }
    const phase = phaseOf(ch.week), dates = datesOf(ch.week);
    return `<article class="eb-ch">
      <div class="eb-ch__meta"><span class="eb-ch__week">${ch.week}주차</span>${phase ? `<span class="eb-ch__phase">${esc(phase)}</span>` : ""}${dates ? `<span class="eb-ch__date">🗓️ ${esc(dates)}</span>` : ""}</div>
      <h2 class="eb-ch__title">${esc(ch.title)}</h2>
      ${ch.overview ? `<p class="eb-ch__lead">${esc(ch.overview)}</p>` : ""}
      ${(ch.objectives || []).length ? `<div class="eb-box eb-box--goal"><h3>🎯 학습 목표</h3>${list(ch.objectives, "eb-check")}</div>` : ""}
      ${(ch.sections || []).map((s, k) => `<section class="eb-sec"><h3><span>${k + 1}</span>${esc(s.heading)}</h3><p>${esc(s.body)}</p>${list(s.bullets)}</section>`).join("")}
      ${(ch.key_terms || []).length ? `<div class="eb-box"><h3>🔑 핵심 용어</h3><dl class="eb-terms">${ch.key_terms.map((t) => `<div><dt>${esc(t.term)}</dt><dd>${esc(t.definition)}</dd></div>`).join("")}</dl></div>` : ""}
      ${ch.activity && (ch.activity.steps || []).length ? `<div class="eb-box eb-box--act"><h3>🧩 ${esc(ch.activity.title || "수업 활동")}</h3><ol class="eb-steps">${ch.activity.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>` : ""}
      ${(ch.reflection || []).length ? `<div class="eb-box eb-box--ref"><h3>💭 성찰 질문</h3>${list(ch.reflection)}</div>` : ""}
    </article>`;
  }

  function frame() {
    const d = E.row.data;
    const draft = E.row.status !== "published";
    root.innerHTML = `<div class="eb ${E.toc ? "is-toc" : ""}" style="--eb-font:${E.font}%">
      ${draft ? '<div class="eb-draft">초안 미리보기 · 관리자에게만 보입니다</div>' : ""}
      <div class="eb-bar">
        <button type="button" class="eb-icon" data-eb-toc aria-label="차례 열기" aria-expanded="${E.toc}">☰</button>
        <div class="eb-bar__title"><b>${esc(d.title || E.row.title)}</b><small id="ebNow"></small></div>
        <div class="eb-bar__tools">
          <button type="button" class="eb-icon" data-eb-font="-10" aria-label="글자 작게">A−</button>
          <button type="button" class="eb-icon" data-eb-font="10" aria-label="글자 크게">A+</button>
          ${document.fullscreenEnabled ? '<button type="button" class="eb-icon" data-eb-full aria-label="전체 화면">⛶</button>' : ""}
          ${embed ? `<a class="eb-icon" href="${esc(SD.ebookUrl(E.row.slug, false))}" target="_blank" rel="noopener" aria-label="새 창에서 열기">↗</a>` : ""}
        </div>
      </div>
      <div class="eb-body">
        <nav class="eb-toc" aria-label="차례"><ol>${E.pages.map((p, k) => `<li><button type="button" data-eb-go="${k}" class="${k === E.i ? "is-on" : ""}">${k === 0 ? "📘 표지·머리말" : `<b>${p.week}</b> ${esc(p.ch ? p.ch.title : "준비 중")}`}</button></li>`).join("")}</ol></nav>
        <div class="eb-stage"><div class="eb-paper" id="ebPaper" tabindex="-1"></div></div>
      </div>
      <div class="eb-foot">
        <button type="button" class="btn btn--ghost btn--sm" data-eb-step="-1">‹ 이전</button>
        <div class="eb-prog"><span id="ebCount"></span><div class="eb-prog__bar"><i id="ebBar"></i></div></div>
        <button type="button" class="btn btn--primary btn--sm" data-eb-step="1">다음 ›</button>
      </div>
    </div>`;
  }

  function show(i, dir) {
    E.i = Math.max(0, Math.min(E.pages.length - 1, i));
    const pg = E.pages[E.i];
    const paper = $("#ebPaper");
    paper.innerHTML = E.i === 0 ? coverHTML() : chapterHTML(pg);
    paper.classList.remove("turn-next", "turn-prev");
    if (dir) { void paper.offsetWidth; paper.classList.add(dir > 0 ? "turn-next" : "turn-prev"); }
    $(".eb-stage").scrollTop = 0;
    $("#ebNow").textContent = E.i === 0 ? "표지·머리말" : `${pg.week}주차 · ${pg.ch ? pg.ch.title : "준비 중"}`;
    $("#ebCount").textContent = `${E.i + 1} / ${E.pages.length}`;
    $("#ebBar").style.width = `${((E.i + 1) / E.pages.length) * 100}%`;
    $$(".eb-toc button").forEach((b) => b.classList.toggle("is-on", +b.dataset.ebGo === E.i));
    $('[data-eb-step="-1"]').disabled = E.i === 0;
    $('[data-eb-step="1"]').disabled = E.i === E.pages.length - 1;
    history.replaceState(null, "", `#p=${E.i}`);
  }

  function bind() {
    root.addEventListener("click", (e) => {
      const b = (s) => e.target.closest(s);
      if (b("[data-eb-go]")) { const to = +b("[data-eb-go]").dataset.ebGo; if (E.toc && innerWidth < 900) setToc(false); show(to, to > E.i ? 1 : -1); return; }
      if (b("[data-eb-step]")) { const s = +b("[data-eb-step]").dataset.ebStep; show(E.i + s, s); return; }
      if (b("[data-eb-toc]")) { setToc(!E.toc); return; }
      if (b("[data-eb-font]")) {
        E.font = Math.max(80, Math.min(140, E.font + +b("[data-eb-font]").dataset.ebFont));
        localStorage.setItem("eb-font", E.font);
        $(".eb").style.setProperty("--eb-font", E.font + "%");
        return;
      }
      if (b("[data-eb-full]")) { const el = $(".eb"); document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen && el.requestFullscreen(); }
    });
    // 바깥 페이지(관리자 「📘 eBook」 탭 등)가 #p=번호 로 바꾸면 그 쪽으로 이동
    window.addEventListener("hashchange", () => {
      const m = location.hash.match(/p=(\d+)/);
      if (m && +m[1] !== E.i) show(+m[1], +m[1] > E.i ? 1 : -1);
    });
    document.addEventListener("keydown", (e) => {
      if (e.target.matches("input, textarea, select")) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") { show(E.i + 1, 1); e.preventDefault(); }
      if (e.key === "ArrowLeft" || e.key === "PageUp") { show(E.i - 1, -1); e.preventDefault(); }
    });
    let sx = 0, sy = 0;
    root.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    root.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) show(E.i + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    }, { passive: true });
  }
  function setToc(on) {
    E.toc = on;
    $(".eb").classList.toggle("is-toc", on);
    $("[data-eb-toc]").setAttribute("aria-expanded", on);
  }

  function fail(title, msg) {
    root.innerHTML = `<div class="eb-msg card"><div class="eb-msg__icon">📘</div><h3>${esc(title)}</h3><p class="muted">${esc(msg)}</p>
      ${embed ? "" : '<p><a class="btn btn--primary" href="index.html#ebook">eBook 목록으로</a></p>'}</div>`;
  }

  async function start() {
    if (App.bootError) return fail("불러오지 못했습니다", App.bootError);
    if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug)) return fail("eBook 주소가 올바르지 않습니다", "주소를 다시 확인해 주세요.");
    try {
      const row = (await App.db.select("pages", { slug }))[0];
      if (!row || !SD.isEbook(row)) return fail("eBook을 찾을 수 없습니다", "삭제되었거나 아직 공개되지 않은 eBook입니다.");
      E.row = row;
      const chs = row.data.chapters || [];
      const total = Math.max(row.data.weeks || 0, chs.length ? chs[chs.length - 1].week : 0);
      E.pages = [{ cover: true }, ...Array.from({ length: total }, (_, k) => ({ week: k + 1, ch: chs.find((c) => c.week === k + 1) || null }))];
      document.title = `${row.title} | eBook`;
      E.toc = !embed && innerWidth >= 1100;
      frame();
      const m = location.hash.match(/p=(\d+)/);
      show(m ? +m[1] : 0);
      bind();
    } catch (e) { fail("불러오지 못했습니다", e.message); }
  }
  App.ready.then(start).catch(start);
})();
