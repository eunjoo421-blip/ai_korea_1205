/* 관리자 화면 · 과목별 「AI 분석」 탭
 * - Claude API 키: 이 화면에서 입력하면 서버 함수(studio)로 보내 서버에만 저장(브라우저에 남기지 않음). 화면에는 끝 4자리만.
 * - 과제·보고서: 제출 파일(PDF 원문·Word·텍스트·이미지)을 개별 분석 → 분류 → 종합 분석
 * - 실시간 퀴즈: 투표 문항에 정답(비공개 저장)을 지정하면 정답률·오개념 분석, 정답이 없으면 의견 경향 분석
 * - 질의응답: 질문 답변·분류, AI 자동 분류·FAQ 초안·우선 답변 질문
 * 결과는 ai_analyses(관리자 전용)에 저장되며 학생에게 공개되지 않습니다. AI에는 학생 이름을 보내지 않습니다. */
(function () {
  "use strict";
  const { $, $$, esc, toast, busy, ymd, hm, fmtDT } = App;
  const db = () => App.db;
  const A = { src: "submissions", assign: null, cats: "", catFilter: "전체", keyStatus: null, running: false, box: null, c: null, D: null };
  const stamp = (s) => { const d = new Date(s); return isNaN(d) ? "" : `${ymd(d)} ${hm(d)}`; };
  const catsArr = () => A.cats.split(/[,，\n]/).map((x) => x.trim()).filter(Boolean);
  const list = (arr) => (arr || []).filter(Boolean).length ? `<ul class="bullet">${arr.filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : '<p class="muted small">없음</p>';
  const isDemo = () => db().mode === "demo";

  async function load(c) {
    const q = (t, m = {}) => db().select(t, Object.assign({ course_id: c.id }, m)).catch(() => []);
    const [analyses, questions, votes, secrets] = await Promise.all([q("ai_analyses"), q("questions"), q("poll_votes"), q("course_secrets")]);
    analyses.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    questions.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return { analyses, questions, votes, secret: (secrets[0] && secrets[0].data) || {} };
  }

  /* ---------- Claude 키 ---------- */
  function keyBar() {
    const s = A.keyStatus || {};
    const an = s.anthropic || {};
    const ok = an.set || an.env;
    if (isDemo()) return `<div class="ana-key warn-box"><p>🧪 <b>데모 모드</b>: 규칙 기반 대체 분석으로 동작합니다. Claude API 키는 키가 브라우저에 남지 않도록 운영 모드에서만 서버에 저장됩니다.</p></div>`;
    return `<div class="ana-key ${ok ? "ok-box" : "warn-box"}">
      <span>🔑 <b>Claude API</b> ${an.set ? `등록됨 <code>••••${esc(an.last4)}</code> <small>${esc(stamp(an.updated_at))}</small>` : an.env ? "서버 비밀 값 사용 중" : "미등록 — 키를 등록해야 분석할 수 있습니다."}</span>
      <form class="ana-key__form" id="anaKeyForm" autocomplete="off">
        <input type="password" name="k" placeholder="${an.set ? "새 키로 교체" : "sk-ant-로 시작하는 키"}" autocomplete="new-password" spellcheck="false" aria-label="Claude API 키" />
        <button class="btn btn--primary btn--sm" type="submit">${an.set ? "교체" : "서버에 저장"}</button>
      </form>
      <small class="muted">키는 서버에만 보관되고 이 화면에는 끝 4자리만 표시됩니다.</small>
    </div>`;
  }

  /* ---------- 1) 과제·보고서 ---------- */
  function submissionsView(c, D, X) {
    if (!c.assignments.length) return '<p class="empty">등록된 과제가 없습니다. 「편집」에서 과제를 추가하세요.</p>';
    if (!A.assign || !c.assignments.some((a) => a.id === A.assign)) A.assign = c.assignments[0].id;
    const a = c.assignments.find((x) => x.id === A.assign);
    const names = {}; D.enrollments.forEach((e) => (names[e.user_id] = e));
    const subs = D.submissions.filter((s) => s.assignment_id === a.id);
    const latest = {};
    X.analyses.filter((r) => r.source === "submission_item").forEach((r) => { if (!latest[r.target_id]) latest[r.target_id] = r; });
    const fresh = (s) => latest[s.id] && latest[s.id].scope.submitted_at === s.at;
    const remain = subs.filter((s) => !fresh(s)).length;
    const summary = X.analyses.find((r) => r.source === "submissions" && r.target_id === a.id);
    const who = (sid) => { const s = subs.find((x) => x.id === sid); const e = s && names[s.user_id]; return e ? e.name : "(제출물)"; };
    const cats = ["전체", ...new Set(subs.filter(fresh).map((s) => latest[s.id].output.category))];
    if (!cats.includes(A.catFilter)) A.catFilter = "전체";
    const rows = subs.filter((s) => A.catFilter === "전체" || (fresh(s) && latest[s.id].output.category === A.catFilter));
    return `<div class="chips-row">${c.assignments.map((x) => `<button class="chip ${x.id === a.id ? "is-active" : ""}" data-ana-assign="${esc(x.id)}">${x.week}주차 ${esc(x.title)} <small>${D.submissions.filter((s) => s.assignment_id === x.id).length}</small></button>`).join("")}</div>
      <div class="ana-run">
        <div class="field"><label>분류 기준 (선택, 쉼표로 구분)</label><input id="anaCats" value="${esc(A.cats)}" placeholder="예: 우수, 보통, 보완 필요 — 비우면 AI가 내용에 맞게 분류" /></div>
        <div class="ana-run__btns">
          <button class="btn btn--primary btn--sm" data-ana-items ${subs.length && remain ? "" : "disabled"}>① 개별 분석 ${remain ? `(남은 ${remain}건)` : "(완료)"}</button>
          <button class="btn btn--ghost btn--sm" data-ana-items-redo ${subs.length ? "" : "disabled"}>전체 다시 분석</button>
          <button class="btn btn--primary btn--sm" data-ana-summary ${Object.keys(latest).length ? "" : "disabled"}>② 종합 분석</button>
        </div>
        <p class="field__hint" id="anaProgress">제출 ${subs.length}건 · 분석 완료 ${subs.length - remain}건. PDF 보고서는 원문을, Word(.docx)는 본문 텍스트를 Claude가 읽습니다. HWP 등은 파일 정보만 사용합니다. 한 번에 3건씩 나눠 처리합니다.</p>
      </div>
      ${summary ? `<div class="ana-card card">
        <div class="ana-card__head"><b>📊 종합 분석</b><small class="muted">${esc(stamp(summary.created_at))} · ${esc(summary.scope.engine || "")} · 제출물 ${summary.scope.items}/${summary.scope.total}건 기준</small></div>
        <p>${esc(summary.output.overview)}</p>
        <div class="ana-groups">${summary.output.categories.map((g) => `<div><span class="pill pill--purple">${esc(g.label)}</span> <b>${g.submission_ids.length}건</b><p class="small muted">${esc(g.description)}</p><p class="small">${g.submission_ids.map((x) => esc(who(x))).join(", ")}</p></div>`).join("")}</div>
        <div class="review-grid"><div><h5>공통 강점</h5>${list(summary.output.common_strengths)}</div><div><h5>공통 문제</h5>${list(summary.output.common_issues)}</div></div>
        <h5>수업 제안</h5>${list(summary.output.teaching_suggestions)}
        ${summary.output.notable.length ? `<h5>살펴볼 제출물</h5><ul class="bullet">${summary.output.notable.map((n) => `<li><b>${esc(who(n.submission_id))}</b> — ${esc(n.reason)}</li>`).join("")}</ul>` : ""}
      </div>` : ""}
      ${cats.length > 1 ? `<div class="chips-row">${cats.map((k) => `<button class="chip ${A.catFilter === k ? "is-active" : ""}" data-ana-cat="${esc(k)}">${esc(k)} <small>${k === "전체" ? subs.length : subs.filter((s) => fresh(s) && latest[s.id].output.category === k).length}</small></button>`).join("")}</div>` : ""}
      <div class="table-wrap"><table class="admin-table ana-table"><thead><tr><th>학생</th><th>파일</th><th>분류</th><th>품질</th><th>분석 내용</th></tr></thead><tbody>
      ${rows.map((s) => { const r = latest[s.id], e = names[s.user_id] || {}; const o = r && r.output;
        return `<tr><td><b>${esc(e.name || "-")}</b><br/><small class="muted">${esc(e.sid || "")}</small></td>
          <td><button class="link-btn" data-file="${esc(s.file_path)}">${esc(s.file_name)}</button><br/><small class="muted">${s.late ? "지각 · " : ""}${esc(fmtDT(new Date(s.at)))}</small></td>
          ${o ? `<td><span class="pill pill--purple">${esc(o.category)}</span>${fresh(s) ? "" : '<br/><small class="muted">재제출됨 · 다시 분석 필요</small>'}</td><td><span class="pill ${o.quality === "상" ? "pill--ok" : o.quality === "하" ? "pill--warn" : "pill--gray"}">${esc(o.quality)}</span></td>
          <td class="wrap"><details><summary>${esc(o.summary.slice(0, 70))}${o.summary.length > 70 ? "…" : ""}</summary>
            <p>${esc(o.summary)}</p><h5>핵심 내용</h5>${list(o.key_points)}<h5>강점</h5>${list(o.strengths)}<h5>보완할 점</h5>${list(o.improvements)}
            <p class="small muted">AI 사용 내역 표기: ${esc(o.ai_use_disclosed)} · 분석 방식: ${esc(r.scope.method || "")} · ${esc(r.scope.engine || "")}</p></details></td>`
          : '<td colspan="3" class="muted">아직 분석하지 않음</td>'}</tr>`; }).join("") || '<tr><td colspan="5" class="muted">제출물이 없습니다.</td></tr>'}
      </tbody></table></div>`;
  }

  /* ---------- 2) 실시간 퀴즈 ---------- */
  function quizView(c, D, X) {
    const polls = c.polls || [];
    if (!polls.length) return '<p class="empty">등록된 실시간 투표·퀴즈가 없습니다. 「편집 › 참여·안내·AI」에서 추가하세요.</p>';
    const ans = X.secret.quizAnswers || {};
    const last = X.analyses.find((r) => r.source === "quiz");
    const ai = {}; if (last) last.output.questions.forEach((q) => (ai[q.poll_id] = q));
    return `<p class="muted small">문항에 <b>정답</b>을 지정하면 퀴즈로 채점해 정답률·오개념을 분석합니다. 정답은 비공개 저장소에만 저장되어 학생에게 보이지 않습니다. 정답이 없으면 의견형으로 응답 경향을 분석합니다.</p>
      <div class="ana-quiz">${polls.map((p) => {
        const vs = X.votes.filter((v) => v.poll_id === p.id); const total = vs.length;
        const a = Number.isInteger(ans[p.id]) ? ans[p.id] : null;
        const rate = a !== null && total ? Math.round((vs.filter((v) => v.option === a).length / total) * 100) : null;
        const q = ai[p.id];
        return `<div class="card ana-q">
          <div class="ana-q__head"><b>${esc(p.question)}</b><span class="pill ${p.open === false ? "pill--gray" : "pill--ok"}">${p.open === false ? "마감" : "진행 중"}</span></div>
          <ul class="ana-bars">${p.options.map((o, i) => { const n = vs.filter((v) => v.option === i).length; const pct = total ? Math.round((n / total) * 100) : 0;
            return `<li class="${a === i ? "is-answer" : ""}"><span class="ana-bars__label">${i + 1}) ${esc(o)}${a === i ? " ✓" : ""}</span><span class="ana-bars__bar"><i style="width:${pct}%"></i></span><span class="ana-bars__n">${n}명 · ${pct}%</span></li>`; }).join("")}</ul>
          <div class="ana-q__foot"><label class="small">정답 <select data-ana-answer="${esc(p.id)}"><option value="">없음(의견형)</option>${p.options.map((o, i) => `<option value="${i}" ${a === i ? "selected" : ""}>${i + 1}번</option>`).join("")}</select></label>
            <span class="small">응답 ${total}명${rate !== null ? ` · 정답률 <b>${rate}%</b>` : ""}</span></div>
          ${q ? `<div class="ana-q__ai"><span class="pill pill--purple">${esc(q.difficulty)}</span> <b>${esc(q.concept)}</b><p class="small">${esc(q.insight)}</p><p class="small">오개념: ${esc(q.misconception)}</p><p class="small">제안: ${esc(q.suggestion)}</p></div>` : ""}
        </div>`; }).join("")}</div>
      <div class="ana-run__btns"><button class="btn btn--primary btn--sm" data-ana-quiz>⚡ 퀴즈 결과 AI 분석</button></div>
      ${last ? `<div class="ana-card card"><div class="ana-card__head"><b>📊 퀴즈 분석</b><small class="muted">${esc(stamp(last.created_at))} · ${esc(last.scope.engine || "")}</small></div><p>${esc(last.output.overview)}</p><h5>다음 수업</h5>${list(last.output.next_steps)}</div>` : ""}`;
  }

  /* ---------- 3) 질의응답 ---------- */
  function qnaView(c, D, X) {
    const last = X.analyses.find((r) => r.source === "qna");
    const qs = X.questions;
    const byId = {}; qs.forEach((q) => (byId[q.id] = q));
    const cats = ["전체", "미답변", ...new Set(qs.map((q) => q.category).filter(Boolean))];
    if (!cats.includes(A.catFilter)) A.catFilter = "전체";
    const shown = qs.filter((q) => A.catFilter === "전체" || (A.catFilter === "미답변" ? !q.answer : q.category === A.catFilter));
    return `<div class="ana-run">
        <div class="field"><label>분류 기준 (선택, 쉼표로 구분)</label><input id="anaCats" value="${esc(A.cats)}" placeholder="예: 과제, 평가, 일정, AI 도구 — 비우면 AI가 묶어서 분류" /></div>
        <div class="ana-run__btns"><button class="btn btn--primary btn--sm" data-ana-qna ${qs.length ? "" : "disabled"}>❓ AI 분류·분석</button>
          <label class="check small"><input type="checkbox" id="anaOverwrite" /><span>이미 분류된 질문도 다시 분류</span></label></div>
      </div>
      ${last ? `<div class="ana-card card"><div class="ana-card__head"><b>📊 질의응답 분석</b><small class="muted">${esc(stamp(last.created_at))} · ${esc(last.scope.engine || "")} · 질문 ${last.scope.items}개</small></div>
        <p>${esc(last.output.overview)}</p>
        <div class="ana-groups">${last.output.categories.map((g) => `<div><span class="pill pill--purple">${esc(g.label)}</span> <b>${g.question_ids.length}개</b><p class="small muted">${esc(g.summary)}</p></div>`).join("")}</div>
        ${last.output.faq.length ? `<h5>FAQ 후보 (답변 초안 — 검토 후 사용)</h5>${last.output.faq.map((f) => `<details class="ana-faq"><summary>${esc(f.question)} <small class="muted">${f.question_ids.length}개 질문</small></summary><p>${esc(f.draft_answer)}</p></details>`).join("")}` : ""}
        ${last.output.priority.length ? `<h5>먼저 답할 질문</h5><ul class="bullet">${last.output.priority.map((p) => `<li><b>${esc((byId[p.question_id] || {}).title || "(삭제된 질문)")}</b> — ${esc(p.reason)}</li>`).join("")}</ul>` : ""}
      </div>` : ""}
      <div class="chips-row">${cats.map((k) => `<button class="chip ${A.catFilter === k ? "is-active" : ""}" data-ana-cat="${esc(k)}">${esc(k)} <small>${k === "전체" ? qs.length : k === "미답변" ? qs.filter((q) => !q.answer).length : qs.filter((q) => q.category === k).length}</small></button>`).join("")}</div>
      <div class="ana-qna">${shown.map((q) => `<form class="card ana-qa" data-ana-qa="${esc(q.id)}">
          <div class="ana-qa__head">${q.category ? `<span class="pill pill--purple">${esc(q.category)}</span>` : '<span class="pill pill--light">미분류</span>'}
            <b>${esc(q.title)}</b><small class="muted">${esc(q.author)} · ${esc(stamp(q.created_at))}</small>${q.answer ? '<span class="pill pill--ok">답변 완료</span>' : '<span class="pill pill--warn">답변 대기</span>'}</div>
          <p class="ana-qa__body">${esc(q.body)}</p>
          <div class="ana-qa__edit"><input name="category" value="${esc(q.category || "")}" placeholder="분류" aria-label="분류" />
            <textarea name="answer" rows="2" placeholder="답변을 입력하면 같은 과목 수강생에게 공개됩니다." aria-label="답변">${esc(q.answer || "")}</textarea>
            <div class="ana-qa__btns"><button class="btn btn--primary btn--sm" type="submit">저장</button><button class="link-btn danger" type="button" data-ana-qdel="${esc(q.id)}">삭제</button></div></div>
        </form>`).join("") || '<p class="empty">질문이 없습니다. 학생은 「AI 학습 › 질의응답」에서 질문할 수 있습니다.</p>'}</div>`;
  }

  /* ---------- 그리기 ---------- */
  async function mount(box, c, D) {
    A.box = box; A.c = c; A.D = D;
    if (!A.keyStatus) { try { A.keyStatus = await db().studio({ action: "status" }); } catch (e) { A.keyStatus = {}; } }
    const X = await load(c);
    A.X = X;
    const SRC = [["submissions", "📄 과제·보고서"], ["quiz", "⚡ 실시간 퀴즈"], ["qna", "❓ 질의응답"]];
    box.innerHTML = `${keyBar()}
      <div class="ana-src" role="tablist">${SRC.map(([id, l]) => `<button class="chip ${A.src === id ? "is-active" : ""}" role="tab" aria-selected="${A.src === id}" data-ana-src="${id}">${l}</button>`).join("")}</div>
      ${A.src === "submissions" ? submissionsView(c, D, X) : A.src === "quiz" ? quizView(c, D, X) : qnaView(c, D, X)}
      <p class="muted small">분석 결과는 교수자만 볼 수 있습니다. AI에는 학생 이름·학번을 보내지 않고 제출물·질문 ID만 사용합니다.</p>`;
    bindForms();
  }
  const refresh = () => (A.box && A.box.isConnected ? mount(A.box, A.c, A.D) : null);

  function bindForms() {
    const box = A.box;
    const kf = $("#anaKeyForm", box);
    if (kf) kf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const key = kf.elements.k.value.trim();
      kf.elements.k.value = ""; // 입력값을 화면에 남기지 않음
      if (!key) return toast("Claude API 키를 입력해 주세요.", "error");
      await busy(kf.querySelector("button"), () => db().studio({ action: "set_key", provider: "anthropic", api_key: key }))
        .then((st) => { A.keyStatus = st; toast("키를 확인하고 서버에 저장했습니다.", "success"); refresh(); }).catch(() => {});
    });
    const ci = $("#anaCats", box);
    if (ci) ci.addEventListener("input", () => (A.cats = ci.value));
    $$("[data-ana-qa]", box).forEach((f) => f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const answer = f.elements.answer.value.trim(), category = f.elements.category.value.trim();
      const q = A.X.questions.find((x) => x.id === f.dataset.anaQa);
      const patch = { category: category || null, answer: answer || null, answered_at: answer ? (q.answered_at && q.answer === answer ? q.answered_at : new Date().toISOString()) : null };
      await busy(f.querySelector("[type=submit]"), () => db().update("questions", { id: q.id }, patch)).then(() => { toast(answer ? "답변을 저장했습니다. 수강생에게 공개됩니다." : "저장했습니다.", "success"); refresh(); }).catch(() => {});
    }));
  }

  async function runItems(btn, redo) {
    if (A.running) return;
    A.running = true;
    const prog = $("#anaProgress", A.box);
    let first = true, done = 0;
    try {
      for (let guard = 0; guard < 60; guard++) {
        const r = await busy(btn, () => db().analyze({ action: "submission_items", course_id: A.c.id, assignment_id: A.assign, categories: catsArr(), limit: 3, redo: redo && first }));
        first = false; done += r.done;
        if (prog) prog.textContent = `개별 분석 중… ${done}건 완료, 남은 ${r.remaining}건`;
        if (!r.remaining || !r.done) break;
        if (redo) redo = false; // 첫 묶음 이후에는 아직 안 된 것만
      }
      toast(`제출물 ${done}건을 분석했습니다.`, "success");
    } catch (e) { /* busy 가 오류를 알림 */ }
    A.running = false;
    refresh();
  }

  document.addEventListener("click", async (e) => {
    if (!A.box || !A.box.isConnected || !A.box.contains(e.target)) return;
    const b = (s) => e.target.closest(s);
    if (b("[data-ana-src]")) { A.src = b("[data-ana-src]").dataset.anaSrc; A.catFilter = "전체"; refresh(); return; }
    if (b("[data-ana-assign]")) { A.assign = b("[data-ana-assign]").dataset.anaAssign; A.catFilter = "전체"; refresh(); return; }
    if (b("[data-ana-cat]")) { A.catFilter = b("[data-ana-cat]").dataset.anaCat; refresh(); return; }
    if (b("[data-ana-items]")) { runItems(b("[data-ana-items]"), false); return; }
    if (b("[data-ana-items-redo]")) { if (confirm("이 과제의 모든 제출물을 다시 분석할까요? (운영 모드에서는 AI 사용 요금이 발생합니다)")) runItems(b("[data-ana-items-redo]"), true); return; }
    if (b("[data-ana-summary]")) {
      await busy(b("[data-ana-summary]"), () => db().analyze({ action: "submissions_summary", course_id: A.c.id, assignment_id: A.assign })).then(() => { toast("종합 분석을 만들었습니다.", "success"); refresh(); }).catch(() => {});
      return;
    }
    if (b("[data-ana-quiz]")) {
      await busy(b("[data-ana-quiz]"), () => db().analyze({ action: "quiz", course_id: A.c.id })).then(() => { toast("퀴즈 결과를 분석했습니다.", "success"); refresh(); }).catch(() => {});
      return;
    }
    if (b("[data-ana-qna]")) {
      const ow = $("#anaOverwrite", A.box);
      await busy(b("[data-ana-qna]"), () => db().analyze({ action: "qna", course_id: A.c.id, categories: catsArr(), overwrite: !!(ow && ow.checked) })).then(() => { toast("질문을 분류하고 분석했습니다.", "success"); refresh(); }).catch(() => {});
      return;
    }
    if (b("[data-ana-qdel]")) {
      if (!confirm("이 질문을 삭제할까요?")) return;
      await busy(null, () => db().remove("questions", { id: b("[data-ana-qdel]").dataset.anaQdel })).then(() => refresh()).catch(() => {});
    }
  });

  document.addEventListener("change", async (e) => {
    const s = e.target.closest && e.target.closest("[data-ana-answer]");
    if (!s || !A.box || !A.box.contains(s)) return;
    const sec = Object.assign({}, A.X.secret);
    sec.quizAnswers = Object.assign({}, sec.quizAnswers || {});
    if (s.value === "") delete sec.quizAnswers[s.dataset.anaAnswer]; else sec.quizAnswers[s.dataset.anaAnswer] = +s.value;
    await busy(null, () => db().upsert("course_secrets", { course_id: A.c.id, data: sec }, ["course_id"])).then(() => { toast("정답을 비공개로 저장했습니다.", "success"); refresh(); }).catch(() => {});
  });

  App.on("auth", () => { A.keyStatus = null; });
  App.AdminAnalysis = { mount };
})();
