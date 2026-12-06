/* AI로 생성한 공개 페이지 보기 (page.html?p=주소)
 * 공개(published) 페이지만 보입니다. 초안은 관리자로 로그인한 경우에만 보입니다(서버 접근 규칙). */
(function () {
  "use strict";
  const { $, esc } = App;
  const C = window.SITE_CONFIG || {};
  $("#pageLogo").textContent = (C.site && C.site.logoText) || "인공지능활용영어교수법";
  $("#pageFoot").textContent = (C.footer && C.footer.copyright) || "";
  const box = $("#pageApp");
  const slug = new URLSearchParams(location.search).get("p") || "";

  async function show() {
    if (App.bootError) { box.innerHTML = `<div class="boot-error">⚠️ ${esc(App.bootError)}</div>`; return; }
    if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug)) { box.innerHTML = '<div class="card admin-empty"><h3>페이지 주소가 올바르지 않습니다</h3><p><a class="btn btn--primary" href="index.html">메인으로</a></p></div>'; return; }
    try {
      const row = (await App.db.select("pages", { slug }))[0];
      if (!row) {
        box.innerHTML = '<div class="card admin-empty"><h3>페이지를 찾을 수 없습니다</h3><p class="muted">삭제되었거나 아직 공개되지 않은 페이지입니다.</p><p><a class="btn btn--primary" href="index.html">메인으로</a></p></div>';
        return;
      }
      if (App.Studio.isEbook(row)) { location.replace(App.Studio.ebookUrl(row.slug, false)); return; } // eBook은 전용 뷰어로
      document.title = `${row.title} | ${(C.site && C.site.logoText) || ""}`;
      box.innerHTML = (row.status !== "published" ? '<div class="warn-box"><p>초안 미리보기입니다. 관리자에게만 보이며, 공개하면 누구나 볼 수 있습니다.</p></div>' : "") + App.Studio.renderPage(row);
    } catch (e) { box.innerHTML = `<p class="empty">불러오지 못했습니다: ${esc(e.message)}</p>`; }
  }
  App.ready.then(show).catch(show);
})();
