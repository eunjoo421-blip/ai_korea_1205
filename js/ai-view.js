/* AI 분석 결과 표시 (수강생 화면·관리자 화면 공통)
 * 모든 결과에 "분석에 사용한 자료 범위"와 교수자 검토 상태를 함께 표시합니다. */
(function () {
  "use strict";
  const { esc } = App;
  const KIND = {
    discussion_classify: "주제 자동 분류", discussion_summary: "쟁점 요약", discussion_rubric: "평가 기준 분석",
    writing_feedback: "글쓰기 피드백", paper_insight: "논문 인사이트",
  };
  const date = (s) => { const d = new Date(s); return isNaN(d) ? String(s || "") : `${App.ymd(d)} ${App.hm(d)}`; }; // 저장은 UTC, 표시는 이 기기 시간(한국 시간)

  function scopeHTML(row) {
    const s = row.scope || {};
    const parts = [
      `<b>${esc(s.source || "자료")}</b> ${s.items != null ? `${s.items}건` : ""}`,
      s.query ? `검색어 「${esc(s.query)}」` : "",
      s.with_abstract != null ? `초록 있는 논문 ${s.with_abstract}편` : "",
      s.period ? `기간 ${esc(s.period.from)} ~ ${esc(s.period.to)}` : "",
      s.criteria && s.criteria.length ? `평가 기준 ${s.criteria.length}개(${s.criteria.map(esc).join(", ")})` : "",
      s.topics && s.topics.length ? `분류 주제 ${s.topics.length}개` : "",
      s.prompt ? `글쓰기 과제 「${esc(s.prompt)}」` : "",
      `분석 엔진: ${esc(s.engine || row.model || "")}`,
      `생성 ${esc(date(s.generated_at || row.created_at))}`,
    ].filter(Boolean);
    return `<div class="ai-scope" title="이 결과를 만들 때 사용한 자료의 범위입니다">📊 분석 범위 · ${parts.join(" · ")}</div>`;
  }

  function statusHTML(row) {
    if (row.status === "pending") return '<span class="pill pill--warn">교수자 검토 대기</span>';
    if (row.status === "rejected") return '<span class="pill pill--gray">반려됨</span>';
    if (row.final_output) return '<span class="pill pill--ok">교수자 검토·수정 완료</span>';
    if (row.reviewed_at) return '<span class="pill pill--ok">교수자 검토 완료</span>';
    return '<span class="pill pill--light">AI 결과 (검토 전)</span>';
  }

  function bodyHTML(row, ctx = {}) {
    const o = row.final_output || row.ai_output || {};
    const postTitle = (id) => (ctx.posts && ctx.posts[id] ? ctx.posts[id].title : "");
    if (row.kind === "discussion_classify") {
      const by = {};
      (o.assignments || []).forEach((a) => (by[a.topic] = (by[a.topic] || 0) + 1));
      return `<p>${Object.entries(by).map(([t, n]) => `<span class="pill pill--purple">${esc(t)} ${n}</span>`).join(" ")}</p>`;
    }
    if (row.kind === "discussion_summary") {
      return `<p>${esc(o.overview || "")}</p>
        ${(o.issues || []).map((i) => `<div class="ai-issue"><h5>🧩 ${esc(i.title)}</h5>
          ${(i.positions || []).map((p) => `<p><span class="pill pill--pink">${esc(p.stance)}</span> ${esc(p.summary)} <small class="muted">(${(p.post_ids || []).length}개 글)</small></p>`).join("")}</div>`).join("")}
        ${(o.open_questions || []).length ? `<h5>❓ 열린 질문</h5><ul class="bullet">${o.open_questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>` : ""}`;
    }
    if (row.kind === "discussion_rubric" || row.kind === "writing_feedback") {
      return `${row.kind === "discussion_rubric" && postTitle(row.target_id) ? `<p class="muted small">대상 글: ${esc(postTitle(row.target_id))}</p>` : ""}
        <table class="rubric-table"><thead><tr><th>평가 기준</th><th>점수</th><th>근거·의견</th></tr></thead><tbody>
        ${(o.criteria || []).map((c) => `<tr><td><b>${esc(c.name)}</b></td><td><span class="score score--${c.score}">${c.score}/${c.max || 4}</span></td>
          <td>${c.evidence ? `<q>${esc(c.evidence)}</q><br/>` : ""}${esc(c.comment || "")}</td></tr>`).join("")}
        </tbody></table>
        ${o.overall ? `<p><b>종합:</b> ${esc(o.overall)}</p>` : ""}
        ${(o.strengths || []).length ? `<h5>👍 잘한 점</h5><ul class="bullet">${o.strengths.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${(o.improvements || []).length ? `<h5>🛠️ 고칠 점</h5><ul class="bullet">${o.improvements.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${(o.suggestions || []).length ? `<h5>💡 제안</h5><ul class="bullet">${o.suggestions.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${o.instructor_comment ? `<div class="instructor-note">👩‍🏫 <b>교수자 의견</b> ${esc(o.instructor_comment)}</div>` : ""}`;
    }
    if (row.kind === "paper_insight") {
      return `${(o.themes || []).map((t) => `<div class="ai-issue"><h5>📚 ${esc(t.title)}</h5><p>${esc(t.summary)}</p></div>`).join("")}
        ${(o.gaps || []).length ? `<h5>🔎 연구 공백·자료 한계</h5><ul class="bullet">${o.gaps.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${(o.classroom_implications || []).length ? `<h5>🏫 수업 적용 시사점</h5><ul class="bullet">${o.classroom_implications.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`;
    }
    return `<pre>${esc(JSON.stringify(o, null, 2))}</pre>`;
  }

  App.aiView = {
    KIND, scopeHTML, statusHTML, bodyHTML,
    card(row, ctx) {
      return `<div class="ai-card">
        <div class="ai-card__head"><span class="ai-badge">AI</span><b>${esc(KIND[row.kind] || row.kind)}</b>${statusHTML(row)}</div>
        ${scopeHTML(row)}
        <div class="ai-card__body">${bodyHTML(row, ctx)}</div>
      </div>`;
    },
  };
})();
