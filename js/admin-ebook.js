/* 관리자 화면 · 교과목 → 📘 eBook 탭
 * - 이 과목으로 만든 eBook(초안 포함)을 주차별로 확인합니다.
 * - 왼쪽 주차 목록에서 주차를 누르면 오른쪽 뷰어(ebook.html?embed=1)가 그 주차 장으로 넘어갑니다.
 * - 원고가 없는 주차를 표시하고, 공개 전환·새 창 보기·이어서 만들기(AI 페이지 생성 화면)로 연결합니다. */
(function () {
  "use strict";
  const { $, $$, esc, toast, busy } = App;
  const SD = App.Studio;
  const A = { sel: {}, week: {} }; // 과목별 선택한 eBook · 마지막으로 본 쪽

  async function mount(box, c) {
    const books = (await App.db.select("pages", { course_id: c.id }, { order: "-created_at" })).filter(SD.isEbook);
    if (!books.length) {
      box.innerHTML = `<div class="aeb-empty"><div class="aeb-empty__icon">📘</div>
        <h3>이 과목의 eBook이 아직 없습니다</h3>
        <p class="muted">「AI 페이지 생성 → 📘 eBook · 전체 주차 한번에」로 ${c.weeks}주차 전체 원고를 만들 수 있습니다.</p>
        <button class="btn btn--primary btn--sm" data-aeb-create>📘 이 과목 eBook 만들기</button></div>`;
      bind(box, c, books);
      return;
    }
    const cur = books.find((b) => b.id === A.sel[c.id]) || books[0];
    A.sel[c.id] = cur.id;
    const prog = SD.ebookProgress(cur);
    const chs = cur.data.chapters || [];
    const total = Math.max(prog.total, chs.length ? chs[chs.length - 1].week : 0);
    const page = Math.min(A.week[cur.id] || 0, total);
    const phaseOf = (w) => { const ph = (c.phases || []).find((p) => w >= p.weeks[0] && w <= p.weeks[1]); return ph ? ph.name : ""; };
    const weekRow = (w) => {
      const ch = chs.find((x) => x.week === w);
      const wk = (c.weekList || []).find((x) => x.no === w);
      const date = wk && wk.sessions.length ? App.fmtDate(wk.sessions[0].date) : "";
      return `<li><button type="button" class="aeb-week ${page === w ? "is-on" : ""} ${ch ? "" : "is-missing"}" data-aeb-week="${w}">
        <span class="aeb-week__no">${w}</span>
        <span class="aeb-week__main"><b>${esc(ch ? ch.title : (wk && wk.title) || `${w}주차`)}</b>
          <small>${esc([date, phaseOf(w)].filter(Boolean).join(" · "))}</small></span>
        ${ch ? `<span class="aeb-week__n">${(ch.sections || []).length}섹션</span>` : '<span class="pill pill--warn">원고 없음</span>'}
      </button></li>`;
    };
    box.innerHTML = `<div class="aeb">
      ${books.length > 1 ? `<div class="aeb-books">${books.map((b) => `<button type="button" class="aeb-book ${b.id === cur.id ? "is-on" : ""}" data-aeb-book="${esc(b.id)}">📘 ${esc(b.title)} ${b.status === "published" ? "" : "<small>(초안)</small>"}</button>`).join("")}</div>` : ""}
      <div class="aeb-head">
        <div class="aeb-head__info">
          <h4>${esc(cur.title)} ${cur.status === "published" ? '<span class="pill pill--ok">공개</span>' : '<span class="pill pill--gray">초안</span>'}</h4>
          <p class="muted small">주소 <code>${esc(cur.slug)}</code> · ${esc((cur.data && cur.data.engine) || "")}</p>
          <div class="aeb-prog"><span>원고 <b>${prog.done}</b> / ${prog.total}주차</span><div class="aeb-prog__bar"><i style="width:${prog.total ? Math.round((prog.done / prog.total) * 100) : 0}%"></i></div></div>
        </div>
        <div class="aeb-head__actions">
          <button class="btn btn--primary btn--sm" data-aeb-pub="${cur.status === "published" ? 0 : 1}">${cur.status === "published" ? "비공개로 전환" : "🌸 공개하기"}</button>
          ${prog.complete ? "" : `<button class="btn btn--ghost btn--sm" data-aeb-resume>남은 ${prog.total - prog.done}주차 만들기</button>`}
          <a class="btn btn--ghost btn--sm" href="${esc(SD.ebookUrl(cur.slug, false))}#p=${page}" target="_blank" rel="noopener" data-aeb-open>새 창에서 보기 ↗</a>
          <button class="btn btn--ghost btn--sm" data-aeb-create>새 eBook 만들기</button>
        </div>
      </div>
      <div class="aeb-body">
        <nav class="aeb-weeks" aria-label="주차별 eBook">
          <ol>
            <li><button type="button" class="aeb-week ${page === 0 ? "is-on" : ""}" data-aeb-week="0"><span class="aeb-week__no">📘</span><span class="aeb-week__main"><b>표지·머리말</b><small>차례 포함</small></span></button></li>
            ${Array.from({ length: total }, (_, k) => weekRow(k + 1)).join("")}
          </ol>
        </nav>
        <iframe class="aeb-frame" id="aebFrame" src="${esc(SD.ebookUrl(cur.slug, true))}&t=${encodeURIComponent(cur.updated_at || "")}#p=${page}" title="${esc(cur.title)} 주차별 보기" allow="fullscreen" allowfullscreen></iframe>
      </div>
    </div>`;
    bind(box, c, books, cur);
  }

  function bind(box, c, books, cur) {
    box.onclick = async (e) => {
      const b = (s) => e.target.closest(s);
      if (b("[data-aeb-week]")) {
        const w = +b("[data-aeb-week]").dataset.aebWeek;
        A.week[cur.id] = w;
        $$(".aeb-week", box).forEach((x) => x.classList.toggle("is-on", +x.dataset.aebWeek === w));
        const f = $("#aebFrame", box);
        try { f.contentWindow.location.hash = `p=${w}`; } catch (x) { f.src = f.src.replace(/#.*$/, "") + `#p=${w}`; }
        const open = $("[data-aeb-open]", box);
        if (open) open.href = open.href.replace(/#.*$/, "") + `#p=${w}`;
        return;
      }
      if (b("[data-aeb-book]")) { A.sel[c.id] = b("[data-aeb-book]").dataset.aebBook; mount(box, c); return; }
      if (b("[data-aeb-pub]")) {
        const on = b("[data-aeb-pub]").dataset.aebPub === "1";
        await busy(b("[data-aeb-pub]"), () => App.db.update("pages", { id: cur.id }, { status: on ? "published" : "draft", updated_at: new Date().toISOString() }))
          .then(() => { toast(on ? "공개했습니다. 대문 「eBook 뷰어」에 표시됩니다." : "초안으로 돌렸습니다.", "success"); mount(box, c); }).catch(() => {});
        return;
      }
      if (b("[data-aeb-resume]")) { App.AdminStudio.open({ tab: "pages", sel: cur.id }); goStudio(); return; }
      if (b("[data-aeb-create]")) { App.AdminStudio.open({ tab: "create", fmt: "ebook", course: c.id }); goStudio(); }
    };
  }
  // 왼쪽 메뉴의 「AI 페이지 생성」을 누른 것과 같게
  const goStudio = () => { const s = document.querySelector('[data-view="studio"]'); if (s) s.click(); };

  App.AdminEbook = { mount };
})();
