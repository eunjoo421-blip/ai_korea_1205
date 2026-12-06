/* AI 학습 지원 (과목별로 켜고 끔: config/관리자 화면의 aiSupport.enabled)
 *  - 토론 게시판: 글 작성, AI 주제 자동 분류, 쟁점 요약, 평가 기준에 따른 AI 분석
 *  - 글쓰기: 제출 → AI 피드백 (교수자 검토 설정 시 검토 후 공개)
 *  - 논문 검색: OpenAlex 공개 학술 DB (서지사항·초록/개요·원문 링크) + AI 인사이트 */
(function () {
  "use strict";
  const { $, $$, esc, course, on, toast, busy, fmtDT, Store } = App;
  const root = $("#learningApp");
  if (!root) return;
  let tab = "discussion";
  let topicFilter = "전체";
  let writePrompt = null;
  let papers = [], paperQuery = "", paperSel = new Set(), paperInsight = null, paperBusy = false;
  let token = 0;
  const V = () => App.aiView;

  function gate(c, need) {
    const u = App.auth.user();
    if (!need) return "";
    if (!u) return `<div class="gate">🔐 <a class="text-link" href="#classroom">로그인</a> 후 이용할 수 있습니다.</div>`;
    if (!App.approved()) return `<div class="gate">🔒 「${esc(c.name)}」 수강이 승인된 학생만 이용할 수 있습니다. ${App.my.enrollment ? "(현재: " + esc(App.my.enrollment.status) + ")" : '<a class="text-link" href="#apply">수강 신청하기</a>'}</div>`;
    return "";
  }

  /* ---------- 토론 게시판 ---------- */
  async function discussionHTML(c) {
    const g = gate(c, true);
    if (g) return g;
    const S = c.aiSupport;
    const u = App.auth.user();
    const [posts, reviews] = await Promise.all([
      App.db.select("posts", { course_id: c.id }, { order: "-created_at" }),
      App.db.select("ai_reviews", { course_id: c.id }, { order: "-created_at" }),
    ]);
    const postMap = {}; posts.forEach((p) => (postMap[p.id] = p));
    const summaryRow = reviews.find((r) => r.kind === "discussion_summary");
    const topics = ["전체", ...S.topics.map((t) => t.name), "기타", "미분류"];
    const shown = posts.filter((p) => topicFilter === "전체" || (topicFilter === "미분류" ? !p.topic : p.topic === topicFilter));
    const asked = Store.get(`rubricAsked:${c.id}:${u.id}`, []);
    return `
      <div class="ai-toolbar">
        <div class="chips-row">${topics.map((t) => `<button class="chip ${t === topicFilter ? "is-active" : ""}" data-topic="${esc(t)}">${esc(t)} <small>${t === "전체" ? posts.length : posts.filter((p) => (t === "미분류" ? !p.topic : p.topic === t)).length}</small></button>`).join("")}</div>
        <div class="ai-actions">
          <button class="btn btn--ghost btn--sm" data-ai="discussion_classify">🏷️ AI 주제 자동 분류</button>
          <button class="btn btn--ghost btn--sm" data-ai="discussion_summary">🧩 AI 쟁점 요약</button>
        </div>
      </div>
      ${summaryRow ? V().card(summaryRow, { posts: postMap }) : '<p class="muted small">아직 쟁점 요약이 없습니다. 글이 모이면 「AI 쟁점 요약」을 눌러 보세요.</p>'}
      <form class="post-form card" id="postForm" novalidate>
        <h4>✏️ 토론 글쓰기</h4>
        <input name="title" maxlength="80" placeholder="제목" />
        <textarea name="body" rows="4" maxlength="3000" placeholder="의견과 근거를 30자 이상 적어 주세요."></textarea>
        <div class="post-form__foot"><small class="muted"><span id="postCount">0</span>자</small><button class="btn btn--primary btn--sm" type="submit">게시</button></div>
      </form>
      <div class="post-list">${shown.length ? shown.map((p) => {
        const mineRev = reviews.filter((r) => r.kind === "discussion_rubric" && r.target_id === p.id);
        const own = p.user_id === u.id;
        return `<article class="post card">
          <div class="post__head">${p.topic ? `<span class="pill ${p.topic_source === "manual" ? "pill--purple" : "pill--pink"}" title="${p.topic_source === "manual" ? "교수자 지정" : "AI 자동 분류"}">${esc(p.topic)}${p.topic_source === "ai" ? " · AI" : ""}</span>` : '<span class="pill pill--light">미분류</span>'}
            <b>${esc(p.title)}</b><small class="muted">${esc(p.author)} · ${fmtDT(new Date(p.created_at))}</small></div>
          <p class="post__body">${esc(p.body)}</p>
          ${own ? (mineRev.length ? mineRev.map((r) => V().card(r, { posts: postMap })).join("")
            : asked.includes(p.id) && S.reviewRequired ? '<p class="muted small">⏳ AI 평가가 만들어졌고, 교수자 검토 후 공개됩니다.</p>'
            : `<button class="link-btn" data-rubric="${esc(p.id)}">📏 평가 기준으로 AI 분석 받기</button>`) : ""}
        </article>`;
      }).join("") : '<p class="empty">게시글이 없습니다.</p>'}</div>
      <p class="muted small">평가 기준: ${S.rubric.map((r) => esc(r.name)).join(" · ") || "미설정"} ${S.reviewRequired ? "· AI 평가는 교수자 검토 후 공개됩니다." : ""}</p>`;
  }

  /* ---------- 질의응답 ---------- */
  async function qnaHTML(c) {
    const g = gate(c, true);
    if (g) return g;
    const u = App.auth.user();
    const qs = await App.db.select("questions", { course_id: c.id }, { order: "-created_at" });
    return `<form class="post-form card" id="qnaForm" novalidate>
        <h4>❓ 질문하기</h4>
        <input name="title" maxlength="100" placeholder="질문 제목" />
        <textarea name="body" rows="3" maxlength="2000" placeholder="궁금한 점을 구체적으로 적어 주세요. 같은 과목 수강생과 교수자가 볼 수 있습니다."></textarea>
        <div class="post-form__foot"><small class="muted">답변은 교수자가 작성합니다.</small><button class="btn btn--primary btn--sm" type="submit">질문 등록</button></div>
      </form>
      <div class="post-list">${qs.length ? qs.map((q) => `<article class="post card qna">
          <div class="post__head">${q.category ? `<span class="pill pill--purple">${esc(q.category)}</span>` : ""}
            <b>${esc(q.title)}</b><small class="muted">${esc(q.author)} · ${fmtDT(new Date(q.created_at))}</small>
            ${q.answer ? '<span class="pill pill--ok">답변 완료</span>' : '<span class="pill pill--light">답변 대기</span>'}</div>
          <p class="post__body">${esc(q.body)}</p>
          ${q.answer ? `<div class="qna__answer"><b>👩‍🏫 교수자 답변</b><p>${esc(q.answer)}</p></div>` : q.user_id === u.id ? `<button class="link-btn danger" data-qdel="${esc(q.id)}">질문 삭제</button>` : ""}
        </article>`).join("") : '<p class="empty">아직 질문이 없습니다. 첫 질문을 남겨 보세요.</p>'}</div>`;
  }

  /* ---------- 글쓰기 ---------- */
  async function writingHTML(c) {
    const g = gate(c, true);
    if (g) return g;
    const S = c.aiSupport, u = App.auth.user();
    if (!S.writingPrompts.length) return '<p class="empty">등록된 글쓰기 과제가 없습니다.</p>';
    if (!writePrompt || !S.writingPrompts.some((p) => p.id === writePrompt)) writePrompt = S.writingPrompts[0].id;
    const P = S.writingPrompts.find((p) => p.id === writePrompt);
    const [mine, reviews] = await Promise.all([
      App.db.select("writings", { course_id: c.id, user_id: u.id }, { order: "-created_at" }),
      App.db.select("ai_reviews", { course_id: c.id, kind: "writing_feedback" }),
    ]);
    const asked = Store.get(`writeAsked:${c.id}:${u.id}`, []);
    return `
      <div class="chips-row">${S.writingPrompts.map((p) => `<button class="chip ${p.id === writePrompt ? "is-active" : ""}" data-prompt="${esc(p.id)}">${esc(p.title)}</button>`).join("")}</div>
      <form class="write-form card" id="writeForm" novalidate>
        <h4>✍️ ${esc(P.title)}</h4>
        <p class="muted">${esc(P.instruction || "")}</p>
        <p class="small">평가 기준: ${(P.rubric || S.rubric).map((r) => `<span class="pill pill--purple">${esc(r.name)}</span>`).join(" ")} · 권장 ${P.minWords || 150}단어 이상</p>
        <input name="title" maxlength="80" placeholder="제목" />
        <textarea name="body" rows="10" placeholder="여기에 글을 쓰세요. 문단은 빈 줄로 나눕니다."></textarea>
        <div class="post-form__foot"><small class="muted"><span id="wordCount">0</span>단어</small>
          <button class="btn btn--primary" type="submit">제출하고 AI 피드백 받기</button></div>
      </form>
      <h4 class="mini-title">🗂️ 내 글과 피드백</h4>
      ${mine.length ? mine.map((w) => {
        const rev = reviews.filter((r) => r.target_id === w.id);
        return `<article class="post card"><div class="post__head"><b>${esc(w.title || "제목 없음")}</b><small class="muted">${fmtDT(new Date(w.created_at))} · ${esc((S.writingPrompts.find((p) => p.id === w.prompt_id) || {}).title || "")}</small></div>
          <details><summary>내 글 보기</summary><p class="post__body">${esc(w.body)}</p></details>
          ${rev.length ? rev.map((r) => V().card(r)).join("") : asked.includes(w.id) ? '<p class="muted small">⏳ AI 피드백이 만들어졌고, 교수자 검토 후 공개됩니다.</p>' : `<button class="link-btn" data-wfb="${esc(w.id)}">AI 피드백 요청</button>`}
        </article>`;
      }).join("") : '<p class="muted">아직 제출한 글이 없습니다.</p>'}`;
  }

  /* ---------- 논문 검색 ---------- */
  const abstractOf = (inv) => {
    if (!inv) return "";
    const arr = [];
    Object.entries(inv).forEach(([w, pos]) => pos.forEach((i) => (arr[i] = w)));
    return arr.filter(Boolean).join(" ");
  };
  async function searchPapers(q, opts) {
    const f = [];
    if (opts.from) f.push(`from_publication_date:${opts.from}-01-01`);
    if (opts.oa) f.push("is_oa:true");
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=10${f.length ? "&filter=" + f.join(",") : ""}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error("논문 검색 서버(OpenAlex) 응답 오류: " + r.status);
    const j = await r.json();
    return (j.results || []).map((w) => ({
      id: String(w.id || "").replace("https://openalex.org/", ""),
      title: w.display_name || w.title || "(제목 없음)",
      authors: (w.authorships || []).map((a) => a.author && a.author.display_name).filter(Boolean),
      year: w.publication_year,
      venue: (w.primary_location && w.primary_location.source && w.primary_location.source.display_name) || "",
      doi: w.doi || "",
      cited: w.cited_by_count || 0,
      abstract: abstractOf(w.abstract_inverted_index).slice(0, 2500),
      overview: [...(w.topics || []).slice(0, 3).map((t) => t.display_name), ...(w.keywords || []).slice(0, 4).map((k) => k.display_name)].filter(Boolean).join(" · "),
      oa: (w.open_access && w.open_access.oa_url) || (w.primary_location && w.primary_location.landing_page_url) || "",
      openalex: w.id || "",
    }));
  }
  function papersHTML(c) {
    const S = c.aiSupport;
    const canAI = App.approved();
    return `
      <form class="paper-search card" id="paperForm">
        <input name="q" placeholder="예: AI writing feedback EFL" value="${esc(paperQuery)}" />
        <label class="check small"><input type="checkbox" name="oa" checked /> 원문 공개 논문만</label>
        <select name="from"><option value="">전체 연도</option>${[2015, 2018, 2020, 2022, 2024].map((y) => `<option value="${y}" ${y === 2020 ? "selected" : ""}>${y}년 이후</option>`).join("")}</select>
        <button class="btn btn--primary btn--sm" type="submit">검색</button>
      </form>
      ${(S.paperQueries || []).length ? `<div class="chips-row">추천 검색어: ${S.paperQueries.map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>` : ""}
      <p class="muted small">자료 출처: OpenAlex 공개 학술 데이터베이스. 서지사항·초록(없으면 주제 개요)·원문 링크를 표시합니다.</p>
      ${paperBusy ? '<p class="empty"><span class="spin"></span> 검색 중…</p>' : ""}
      ${papers.length ? `<div class="paper-actions"><span class="small">${paperSel.size}편 선택</span>
          <button class="btn btn--ghost btn--sm" data-act="insight" ${!canAI || !paperSel.size ? "disabled" : ""}>💡 선택한 논문 AI 인사이트</button>
          ${!canAI ? '<small class="muted">AI 인사이트는 수강생만 이용할 수 있습니다.</small>' : ""}</div>
        ${paperInsight ? V().card(paperInsight) : ""}
        <ol class="paper-list">${papers.map((p) => `<li class="paper card">
          <label class="check"><input type="checkbox" data-pick="${esc(p.id)}" ${paperSel.has(p.id) ? "checked" : ""} /><span class="sr-only">선택</span></label>
          <div>
            <h5>${esc(p.title)}</h5>
            <p class="paper__meta">${esc(p.authors.slice(0, 3).join(", "))}${p.authors.length > 3 ? " 외" : ""} (${p.year || "연도 미상"}). <i>${esc(p.venue || "출처 미상")}</i>${p.doi ? ` · DOI ${esc(p.doi.replace("https://doi.org/", ""))}` : ""} · 인용 ${p.cited}회</p>
            ${p.abstract ? `<details><summary>초록</summary><p>${esc(p.abstract)}</p></details>` : `<p class="small"><span class="pill pill--light">초록 없음</span> 개요: ${esc(p.overview || "정보 없음")}</p>`}
            <p class="paper__links">${p.oa ? `<a class="text-link" href="${esc(p.oa)}" target="_blank" rel="noopener">원문 보기 ↗</a>` : ""} ${p.doi ? `<a class="text-link" href="${esc(p.doi)}" target="_blank" rel="noopener">DOI ↗</a>` : ""} ${p.openalex ? `<a class="text-link" href="${esc(p.openalex)}" target="_blank" rel="noopener">OpenAlex ↗</a>` : ""}</p>
          </div></li>`).join("")}</ol>` : paperQuery && !paperBusy ? '<p class="empty">검색 결과가 없습니다.</p>' : ""}`;
  }

  /* ---------- 전체 ---------- */
  async function render() {
    const t = ++token;
    const c = course();
    if (!c) { root.innerHTML = ""; return; }
    const sec = $("#learning");
    if (!c.aiSupport.enabled) {
      root.innerHTML = `<p class="empty">「${esc(c.name)}」 과목은 AI 학습 지원을 사용하지 않습니다.</p>`;
      return;
    }
    const S = c.aiSupport;
    const tabs = [["discussion", "💬 토론 게시판", S.discussion], ["writing", "✍️ 글쓰기", S.writing], ["papers", "📚 논문 검색", S.papers], ["qna", "❓ 질의응답", S.qna]].filter((x) => x[2] !== false);
    if (!tabs.some((x) => x[0] === tab)) tab = tabs[0] ? tabs[0][0] : "";
    let panel = "";
    try { panel = tab === "discussion" ? await discussionHTML(c) : tab === "writing" ? await writingHTML(c) : tab === "qna" ? await qnaHTML(c) : papersHTML(c); }
    catch (e) { panel = `<p class="empty">불러오지 못했습니다: ${esc(e.message)}</p>`; }
    if (t !== token) return;
    root.innerHTML = `
      <div class="tabs" role="tablist">${tabs.map(([id, label]) => `<button role="tab" class="tab ${tab === id ? "is-active" : ""}" aria-selected="${tab === id}" data-ltab="${id}">${label}</button>`).join("")}</div>
      <div class="tab-panel card learn-panel">${panel}</div>
      <p class="muted small center-text">${App.db.mode === "demo" ? "🧪 데모 모드: AI 결과는 규칙 기반 대체 분석입니다. 운영 모드에서는 서버에서 Claude가 분석합니다." : "AI 분석은 서버에서 처리되며, 평가·피드백은 교수자가 검토·수정할 수 있습니다."}</p>`;
    bind(c);
  }

  function bind(c) {
    const pf = $("#postForm", root);
    if (pf) {
      pf.body.addEventListener("input", () => ($("#postCount", root).textContent = pf.body.value.trim().length));
      pf.addEventListener("submit", async (e) => {
        e.preventDefault();
        const title = pf.title.value.trim(), body = pf.body.value.trim();
        if (title.length < 2) return toast("제목을 2자 이상 입력해 주세요.", "error");
        if (body.length < 30) return toast(`본문을 30자 이상 입력해 주세요. (현재 ${body.length}자)`, "error");
        await busy(pf.querySelector("button[type=submit]"), () => App.db.insert("posts", { course_id: c.id, user_id: App.auth.user().id, author: App.my.enrollment.name, title, body, topic: null, topic_source: null })).then(() => { toast("게시되었습니다.", "success"); render(); }).catch(() => {});
      });
    }
    const wf = $("#writeForm", root);
    if (wf) {
      const cnt = () => (wf.body.value.trim().match(/\S+/g) || []).length;
      wf.body.addEventListener("input", () => ($("#wordCount", root).textContent = cnt()));
      wf.addEventListener("submit", async (e) => {
        e.preventDefault();
        const title = wf.title.value.trim(), body = wf.body.value.trim();
        if (title.length < 2) return toast("제목을 2자 이상 입력해 주세요.", "error");
        if (cnt() < 30) return toast("본문이 너무 짧습니다. (30단어 이상)", "error");
        const u = App.auth.user();
        await busy(wf.querySelector("button[type=submit]"), async () => {
          const w = await App.db.insert("writings", { course_id: c.id, user_id: u.id, author: App.my.enrollment.name, prompt_id: writePrompt, title, body });
          const r = await App.db.ai({ course_id: c.id, kind: "writing_feedback", target_id: w.id });
          if (r.status === "pending") { Store.set(`writeAsked:${c.id}:${u.id}`, [...Store.get(`writeAsked:${c.id}:${u.id}`, []), w.id]); toast("제출 완료! AI 피드백은 교수자 검토 후 공개됩니다.", "success"); }
          else toast("제출 완료! AI 피드백이 도착했습니다.", "success");
          render();
        }).catch(() => {});
      });
    }
    const qf = $("#qnaForm", root);
    if (qf) qf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = qf.title.value.trim(), body = qf.body.value.trim();
      if (title.length < 2) return toast("질문 제목을 2자 이상 입력해 주세요.", "error");
      if (body.length < 5) return toast("질문 내용을 5자 이상 입력해 주세요.", "error");
      await busy(qf.querySelector("button[type=submit]"), () => App.db.insert("questions", { course_id: c.id, user_id: App.auth.user().id, author: App.my.enrollment.name, title, body, category: null, answer: null, answered_at: null }))
        .then(() => { toast("질문을 등록했습니다. 교수자 답변을 기다려 주세요.", "success"); render(); }).catch(() => {});
    });
    const sf = $("#paperForm", root);
    if (sf) sf.addEventListener("submit", (e) => { e.preventDefault(); doSearch(sf.q.value.trim(), { oa: sf.oa.checked, from: sf.from.value }); });
  }

  async function doSearch(q, opts) {
    if (!q) return toast("검색어를 입력해 주세요.", "error");
    paperQuery = q; paperBusy = true; papers = []; paperSel = new Set(); paperInsight = null; render();
    try { papers = await searchPapers(q, opts || { oa: true, from: "2020" }); }
    catch (e) { toast(e.message.includes("fetch") ? "논문 검색 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요." : e.message, "error"); }
    paperBusy = false; render();
  }

  root.addEventListener("click", async (e) => {
    const c = course();
    const lt = e.target.closest("[data-ltab]"); if (lt) { tab = lt.dataset.ltab; render(); return; }
    const tp = e.target.closest("[data-topic]"); if (tp) { topicFilter = tp.dataset.topic; render(); return; }
    const qd = e.target.closest("[data-qdel]");
    if (qd) { if (!confirm("이 질문을 삭제할까요?")) return; await busy(qd, () => App.db.remove("questions", { id: qd.dataset.qdel })).then(() => render()).catch(() => {}); return; }
    const pr = e.target.closest("[data-prompt]"); if (pr) { writePrompt = pr.dataset.prompt; render(); return; }
    const q = e.target.closest("[data-q]"); if (q) { doSearch(q.dataset.q); return; }
    const pk = e.target.closest("[data-pick]"); if (pk) { pk.checked ? paperSel.add(pk.dataset.pick) : paperSel.delete(pk.dataset.pick); render(); return; }
    const ai = e.target.closest("[data-ai]");
    if (ai) { await busy(ai, () => App.db.ai({ course_id: c.id, kind: ai.dataset.ai })).then((r) => { toast(`${App.aiView.KIND[r.kind]} 완료`, "success"); render(); }).catch(() => {}); return; }
    const rb = e.target.closest("[data-rubric]");
    if (rb) {
      await busy(rb, () => App.db.ai({ course_id: c.id, kind: "discussion_rubric", target_id: rb.dataset.rubric })).then((r) => {
        const u = App.auth.user();
        if (r.status === "pending") { Store.set(`rubricAsked:${c.id}:${u.id}`, [...Store.get(`rubricAsked:${c.id}:${u.id}`, []), rb.dataset.rubric]); toast("AI 분석을 만들었습니다. 교수자 검토 후 공개됩니다.", "success"); }
        render();
      }).catch(() => {});
      return;
    }
    const wfb = e.target.closest("[data-wfb]");
    if (wfb) {
      await busy(wfb, () => App.db.ai({ course_id: c.id, kind: "writing_feedback", target_id: wfb.dataset.wfb })).then((r) => {
        const u = App.auth.user();
        if (r.status === "pending") Store.set(`writeAsked:${c.id}:${u.id}`, [...Store.get(`writeAsked:${c.id}:${u.id}`, []), wfb.dataset.wfb]);
        render();
      }).catch(() => {});
      return;
    }
    if (e.target.closest("[data-act=insight]")) {
      const sel = papers.filter((p) => paperSel.has(p.id));
      await busy(e.target.closest("[data-act=insight]"), () => App.db.ai({ course_id: c.id, kind: "paper_insight", query: paperQuery, papers: sel })).then((r) => { paperInsight = r; render(); }).catch(() => {});
    }
  });
  document.addEventListener("click", (e) => { const l = e.target.closest("[data-learn]"); if (l) { tab = l.dataset.learn; render(); } });

  on("course", () => { papers = []; paperQuery = ""; paperInsight = null; paperSel = new Set(); render(); });
  on("mine", render);
  on("db", (e) => { if (["posts", "ai_reviews", "writings"].includes(e.table) && !(document.activeElement && document.activeElement.closest("#postForm, #writeForm"))) render(); });
  App.ready.then(render);
})();
