/* 대문 「eBook 뷰어」 섹션 (과목별)
 * - 선택한 과목의 공개(published) eBook을 ebook.html?embed=1 iframe 으로 넣어 보여 줍니다.
 * - eBook은 관리자 화면 「AI 페이지 생성 → 📘 eBook · 전체 주차 한번에」로 만들고 공개합니다. */
(function () {
  "use strict";
  const { $, esc, course, on } = App;
  const root = $("#ebookShelf");
  if (!root) return;
  const SD = App.Studio;
  const S = { sel: {} }; // 과목별로 고른 eBook

  async function render() {
    const c = course();
    if (!c) { root.innerHTML = '<p class="empty">등록된 과목이 없습니다.</p>'; return; }
    let books = [];
    try {
      books = (await App.db.select("pages", { course_id: c.id, status: "published" }, { order: "-created_at" })).filter(SD.isEbook);
    } catch (e) { root.innerHTML = `<p class="empty">불러오지 못했습니다: ${esc(e.message)}</p>`; return; }
    if (c !== course()) return; // 그사이 과목이 바뀜
    if (!books.length) {
      root.innerHTML = `<div class="ebook-empty card"><div class="ebook-empty__icon">📘</div>
        <h3>아직 공개된 eBook이 없습니다</h3><p class="muted">「${esc(c.name)}」의 eBook이 준비되면 이곳에서 바로 읽을 수 있습니다.</p></div>`;
      return;
    }
    const cur = books.find((b) => b.id === S.sel[c.id]) || books[0];
    const g = SD.ebookProgress(cur);
    const src = SD.ebookUrl(cur.slug, true);
    // 같은 eBook이면 iframe을 다시 만들지 않음 (읽던 위치 유지)
    const frame = root.querySelector("iframe");
    if (frame && frame.dataset.id === cur.id && frame.dataset.v === String(cur.updated_at || "")) return;
    root.innerHTML = `${books.length > 1 ? `<div class="ebook-pick" role="tablist" aria-label="eBook 선택">${books.map((b) => `<button type="button" role="tab" aria-selected="${b.id === cur.id}" class="ebook-pick__btn ${b.id === cur.id ? "is-on" : ""}" data-ebook="${esc(b.id)}">📘 ${esc(b.title)}</button>`).join("")}</div>` : ""}
      <div class="ebook-embed">
        <iframe src="${esc(src)}" data-id="${esc(cur.id)}" data-v="${esc(cur.updated_at || "")}" title="${esc(cur.title)} eBook 뷰어" loading="lazy" allow="fullscreen" allowfullscreen></iframe>
      </div>
      <div class="ebook-meta">
        <span><b>${esc(cur.title)}</b> · ${g.total}주 과정${g.complete ? "" : ` · ${g.done}주 공개`}</span>
        <span class="ebook-meta__links"><a class="text-link" href="${esc(SD.ebookUrl(cur.slug, false))}" target="_blank" rel="noopener">새 창에서 크게 보기 ↗</a>
          <button type="button" class="link-btn" data-ebook-code="${esc(cur.id)}">embed 코드 복사</button></span>
      </div>`;
    root._books = books;
  }

  root.addEventListener("click", async (e) => {
    const pick = e.target.closest("[data-ebook]");
    if (pick) { S.sel[course().id] = pick.dataset.ebook; render(); return; }
    const code = e.target.closest("[data-ebook-code]");
    if (code) {
      const b = (root._books || []).find((x) => x.id === code.dataset.ebookCode);
      if (!b) return;
      const html = SD.embedCode(b);
      try { await navigator.clipboard.writeText(html); App.toast("embed 코드를 복사했습니다. 다른 페이지에 붙여 넣으면 eBook 뷰어가 들어갑니다.", "success"); }
      catch (x) { prompt("embed 코드", html); }
    }
  });

  on("course", render);
  App.ready.then(render);
})();
