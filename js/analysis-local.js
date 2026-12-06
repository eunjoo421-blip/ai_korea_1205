/* 데모 모드 · 제출물·퀴즈·질의응답 분석 (규칙 기반 대체 분석)
 * 운영 모드에서는 서버 함수 supabase/functions/analyze 가 Claude로 같은 모양의 결과를 만듭니다.
 * 결과 모양: submission_item / submissions / quiz / qna (ai_analyses.output) */
(function () {
  "use strict";
  const App = window.App;
  const ENGINE = "데모 규칙 기반 분석";
  const clip = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);

  const raw = (cid) => { const c = App.courseById(cid, true); return c ? Object.assign({ id: c.id, name: c.name }, (c.row && c.row.data) || {}) : null; };

  function save(ctx, course, source, target, scope, output) {
    const r = { id: ctx.uuid(), course_id: course.id, source, target_id: target, scope: Object.assign({}, scope, { generated_at: ctx.iso(), engine: ENGINE }), model: "demo", output, created_by: ctx.user.id, created_at: ctx.iso() };
    ctx.W("ai_analyses", [...ctx.T("ai_analyses"), r]); ctx.changed("ai_analyses", r);
    return r;
  }

  async function readText(ctx, s) {
    try {
      const f = await ctx.idbGet(s.file_path);
      if (f && /^text\//.test(f.type || s.mime || "") ) return (await f.text()).slice(0, 20000);
    } catch (e) { /* 무시 */ }
    return "";
  }

  async function run(p, ctx) {
    const course = raw(p.course_id);
    if (!course) throw new Error("과목을 찾을 수 없습니다.");
    const cats = (p.categories || []).map((x) => clip(x, 30)).filter(Boolean);

    if (p.action === "submission_items" || p.action === "submissions_summary") {
      const a = (course.assignments || []).find((x) => x.id === p.assignment_id);
      if (!a) throw new Error("과제를 찾을 수 없습니다.");
      const subs = ctx.T("submissions").filter((s) => s.course_id === course.id && s.assignment_id === a.id);
      const items = ctx.T("ai_analyses").filter((r) => r.course_id === course.id && r.source === "submission_item");

      if (p.action === "submission_items") {
        const doneAt = {}; items.forEach((r) => (doneAt[r.target_id] = r.scope.submitted_at));
        const todo = subs.filter((s) => p.redo || doneAt[s.id] !== s.at);
        const batch = todo.slice(0, Math.min(5, Math.max(1, +p.limit || 3)));
        const out = [];
        for (const s of batch) {
          const need = (a.checklist || []).length;
          const ratio = need ? (s.checks || []).length / need : 1;
          const quality = s.late ? "하" : ratio >= 1 ? "상" : ratio >= 0.5 ? "중" : "하";
          const text = await readText(ctx, s);
          const ext = String(s.file_name).split(".").pop().toLowerCase();
          const method = text ? "텍스트" : ext === "pdf" ? "metadata (데모: PDF 본문은 운영 모드에서 Claude가 읽습니다)" : "metadata";
          const category = cats.length ? cats[Math.min(cats.length - 1, ["상", "중", "하"].indexOf(quality))] : s.late ? "지각 제출" : ratio >= 1 ? "점검 완료" : "점검 미흡";
          const sentences = text ? text.split(/(?<=[.!?。])\s+/).filter((x) => x.trim().length > 10) : [];
          const output = {
            category, quality,
            summary: text ? `본문 ${text.length}자. 첫 문장: “${clip(sentences[0] || text, 120)}”` : `${s.file_name} (${Math.round((s.size || 0) / 1024)}KB) — 본문 확인 필요. 자가 점검 ${(s.checks || []).length}/${need}개, ${s.late ? "지각 제출" : "기한 내 제출"}.`,
            key_points: sentences.slice(0, 3).map((x) => clip(x, 100)),
            strengths: [s.late ? "" : "기한 내 제출", ratio >= 1 ? "자가 점검 항목을 모두 확인" : ""].filter(Boolean),
            improvements: [ratio < 1 ? "필수 자가 점검 항목을 다시 확인할 것" : "", s.late ? "제출 기한 준수" : "", text ? "" : "본문 내용은 운영 모드 AI 분석에서 확인"].filter(Boolean),
            ai_use_disclosed: /AI|챗GPT|ChatGPT|Claude|생성형/i.test(text) ? "예" : text ? "아니오" : "확인 불가",
          };
          out.push(save(ctx, course, "submission_item", s.id, { source: "과제 제출물 1개", assignment_id: a.id, file_name: s.file_name, method, submitted_at: s.at, late: s.late }, output));
        }
        return { items: out, done: batch.length, remaining: todo.length - batch.length, total: subs.length };
      }

      const ids = new Set(subs.map((s) => s.id));
      const latest = {};
      items.slice().sort((x, y) => String(y.created_at).localeCompare(String(x.created_at))).forEach((r) => { if (ids.has(r.target_id) && !latest[r.target_id]) latest[r.target_id] = r; });
      const list = Object.values(latest);
      if (!list.length) throw new Error("먼저 「개별 분석」을 실행해 주세요.");
      const groups = {};
      list.forEach((r) => (groups[r.output.category] = groups[r.output.category] || []).push(r.target_id));
      const count = (arr) => { const m = {}; arr.forEach((x) => (m[x] = (m[x] || 0) + 1)); return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n}명)`); };
      const output = {
        overview: `${list.length}건을 분석했습니다. 품질 분포: 상 ${list.filter((r) => r.output.quality === "상").length} · 중 ${list.filter((r) => r.output.quality === "중").length} · 하 ${list.filter((r) => r.output.quality === "하").length}. (데모 규칙 기반 — 운영 모드에서는 Claude가 본문을 읽고 종합합니다.)`,
        categories: Object.entries(groups).map(([label, sids]) => ({ label, description: `${sids.length}건`, submission_ids: sids })),
        common_strengths: count(list.flatMap((r) => r.output.strengths)).slice(0, 4),
        common_issues: count(list.flatMap((r) => r.output.improvements)).slice(0, 4),
        teaching_suggestions: ["자가 점검 항목을 수업 시작 때 함께 확인하기", "우수 제출물의 구성 방식을 익명으로 공유하기"],
        notable: list.filter((r) => r.output.quality !== "중").slice(0, 4).map((r) => ({ submission_id: r.target_id, reason: r.output.quality === "상" ? "점검 항목을 모두 충족한 제출물" : "보완이 필요한 제출물" })),
      };
      return save(ctx, course, "submissions", a.id, { source: "과제 제출물 개별 분석 종합", assignment_id: a.id, items: list.length, total: subs.length }, output);
    }

    if (p.action === "quiz") {
      const polls = course.polls || [];
      const pick = p.poll_ids && p.poll_ids.length ? polls.filter((x) => p.poll_ids.includes(x.id)) : polls;
      if (!pick.length) throw new Error("분석할 퀴즈(투표)가 없습니다.");
      const sec = (ctx.T("course_secrets").find((x) => x.course_id === course.id) || {}).data || {};
      const answers = sec.quizAnswers || {};
      const votes = ctx.T("poll_votes").filter((v) => v.course_id === course.id);
      const stats = pick.map((q) => {
        const vs = votes.filter((v) => v.poll_id === q.id);
        const counts = q.options.map((_, i) => vs.filter((v) => v.option === i).length);
        const ans = Number.isInteger(answers[q.id]) ? answers[q.id] : null;
        return { id: q.id, question: q.question, options: q.options, counts, total: vs.length, answer: ans, correct_rate: ans === null || !vs.length ? null : Math.round((counts[ans] / vs.length) * 100) };
      });
      const output = {
        overview: `${stats.length}개 문항, 응답 ${stats.reduce((n, s) => n + s.total, 0)}건. 정답이 지정된 문항 ${stats.filter((s) => s.answer !== null).length}개. (데모 규칙 기반)`,
        questions: stats.map((s) => {
          const wrong = s.answer === null ? -1 : s.counts.map((n, i) => (i === s.answer ? -1 : n)).reduce((bi, n, i, arr) => (n > arr[bi] ? i : bi), s.answer === 0 ? 1 : 0);
          const diff = s.correct_rate === null ? "판단 불가" : s.correct_rate >= 80 ? "쉬움" : s.correct_rate >= 50 ? "보통" : "어려움";
          return {
            poll_id: s.id, concept: clip(s.question, 40), difficulty: diff,
            insight: s.answer === null ? `의견형 문항: 가장 많은 응답은 「${s.options[s.counts.indexOf(Math.max(...s.counts))] || "-"}」` : `정답률 ${s.correct_rate ?? "-"}%`,
            misconception: wrong >= 0 && s.counts[wrong] ? `오답 「${s.options[wrong]}」 선택 ${s.counts[wrong]}명` : "없음",
            suggestion: diff === "어려움" ? "다음 시간에 개념을 다시 설명하고 비슷한 문항으로 재확인" : diff === "보통" ? "오답 선택 이유를 짝 토론으로 확인" : "심화 질문으로 확장",
          };
        }),
        next_steps: ["정답률이 낮은 문항을 다음 수업 도입에서 다시 다루기"],
      };
      return save(ctx, course, "quiz", pick.length === 1 ? pick[0].id : null, { source: "실시간 퀴즈(투표) 응답", polls: stats }, output);
    }

    if (p.action === "qna") {
      const qs = ctx.T("questions").filter((q) => q.course_id === course.id);
      if (!qs.length) throw new Error("분석할 질문이 없습니다.");
      const rules = (cats.length ? cats.map((c) => ({ name: c, kw: [c] })) : []).concat(
        ((course.aiSupport || {}).topics || []).map((t) => ({ name: t.name, kw: [t.name, ...(t.keywords || [])] })),
        [{ name: "과제·제출", kw: ["과제", "제출", "마감", "파일"] }, { name: "평가·성적", kw: ["평가", "성적", "점수", "루브릭"] }, { name: "일정·출석", kw: ["일정", "출석", "휴강", "시간"] }, { name: "AI 도구", kw: ["AI", "챗GPT", "ChatGPT", "Claude", "도구", "프롬프트"] }]);
      const classify = (q) => { const t = `${q.title} ${q.body}`; const hit = rules.find((r) => r.kw.some((k) => k && t.includes(k))); return hit ? hit.name : cats[0] || "기타"; };
      const groups = {};
      qs.forEach((q) => (groups[classify(q)] = groups[classify(q)] || []).push(q));
      const rows = ctx.T("questions");
      Object.entries(groups).forEach(([label, list]) => list.forEach((q) => { const i = rows.findIndex((r) => r.id === q.id); if (i >= 0 && (p.overwrite || !rows[i].category)) rows[i] = Object.assign({}, rows[i], { category: label }); }));
      ctx.W("questions", rows); ctx.changed("questions", { course_id: course.id });
      const output = {
        overview: `질문 ${qs.length}개 · 답변 완료 ${qs.filter((q) => q.answer).length}개. 가장 많은 분류는 「${Object.entries(groups).sort((a, b) => b[1].length - a[1].length)[0][0]}」입니다. (데모 규칙 기반)`,
        categories: Object.entries(groups).map(([label, list]) => ({ label, summary: `${list.length}개 질문: ${list.slice(0, 2).map((q) => clip(q.title, 30)).join(", ")}`, question_ids: list.map((q) => q.id) })),
        faq: Object.entries(groups).filter(([, l]) => l.length >= 2).map(([label, l]) => ({ question: `${label} 관련 자주 묻는 질문`, draft_answer: "(데모) 운영 모드에서는 Claude가 답변 초안을 작성합니다.", question_ids: l.map((q) => q.id) })),
        priority: qs.filter((q) => !q.answer).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).slice(0, 3).map((q) => ({ question_id: q.id, reason: "답변 대기 중인 오래된 질문" })),
      };
      return save(ctx, course, "qna", null, { source: "질의응답 게시판", items: qs.length, answered: qs.filter((q) => q.answer).length }, output);
    }
    throw new Error("알 수 없는 요청입니다.");
  }

  App.AnalysisLocal = { run };
})();
