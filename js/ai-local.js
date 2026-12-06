/* 데모 모드용 AI 분석 엔진 (규칙 기반)
 * 운영 모드에서는 supabase/functions/ai 의 서버 함수가 Claude로 같은 형식의 결과를 만듭니다.
 * 이 파일은 키 없이도 화면 흐름(분류·요약·평가·피드백·검토)을 점검하기 위한 대체 구현입니다. */
(function () {
  "use strict";
  const { now, ymd } = App;
  const EVAL_KINDS = ["discussion_rubric", "writing_feedback"];
  const POS = ["장점", "도움", "효과", "찬성", "유용", "긍정", "좋", "향상", "기회", "편리"];
  const NEG = ["우려", "문제", "단점", "반대", "위험", "부정", "걱정", "한계", "부작용", "의존", "표절", "편향"];

  const sentences = (t) => String(t || "").replace(/\s+/g, " ").split(/(?<=[.!?。])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  const words = (t) => (String(t || "").toLowerCase().match(/[가-힣a-z0-9]{2,}/g) || []);
  const hits = (text, kws) => (kws || []).filter((k) => String(text).toLowerCase().includes(String(k).toLowerCase()));
  const STOP = new Set("the and for with that this from are was were have has into their about using based study students student learning english language teachers teacher education research 그리고 하지만 있는 있다 대한 통해 위한 에서 으로 하는 것이 수업".split(" "));

  function classifyOne(post, topics) {
    const text = post.title + " " + post.body;
    let best = { topic: "기타", score: 0, kws: [] };
    topics.forEach((tp) => { const h = hits(text, tp.keywords); if (h.length > best.score) best = { topic: tp.name, score: h.length, kws: h }; });
    return { post_id: post.id, topic: best.topic, confidence: Math.min(0.95, best.score ? 0.5 + best.score * 0.15 : 0.2), reason: best.kws.length ? `키워드: ${best.kws.join(", ")}` : "일치하는 주제 키워드 없음" };
  }

  function rubricEval(text, rubric, minChars) {
    const len = String(text).replace(/\s/g, "").length;
    const sents = sentences(text);
    return rubric.map((r) => {
      const h = hits(text, r.keywords);
      let score = Math.min(4, 1 + h.length);
      if (len < (minChars || 150)) score = Math.max(1, score - 1);
      const ev = sents.find((s) => hits(s, r.keywords).length) || sents[0] || "";
      return {
        name: r.name, score, max: 4,
        evidence: ev.slice(0, 160),
        comment: h.length >= 2 ? `「${r.name}」 기준과 관련된 내용(${h.slice(0, 3).join(", ")})이 구체적으로 드러납니다.`
          : h.length === 1 ? `「${r.name}」 관련 내용이 있으나 근거나 예시를 더 보강하면 좋겠습니다.`
          : `「${r.name}」 기준(${r.desc || "설명 없음"})과 관련된 내용이 잘 보이지 않습니다.`,
      };
    });
  }

  function writingExtras(text, minWords) {
    const ws = words(text), sents = sentences(text);
    const freq = {};
    ws.forEach((w) => { if (!STOP.has(w)) freq[w] = (freq[w] || 0) + 1; });
    const rep = Object.entries(freq).filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const avg = sents.length ? Math.round(ws.length / sents.length) : 0;
    const paras = String(text).split(/\n\s*\n/).filter((p) => p.trim()).length;
    const strengths = [], improvements = [];
    if (ws.length >= (minWords || 150)) strengths.push(`요구 분량(${minWords || 150}단어)을 충족했습니다. (${ws.length}단어)`); else improvements.push(`분량이 부족합니다. ${minWords || 150}단어 이상 권장 (현재 ${ws.length}단어).`);
    if (paras >= 3) strengths.push(`문단이 ${paras}개로 구분되어 구조가 보입니다.`); else improvements.push("서론·본론·결론이 드러나도록 문단을 나누어 보세요.");
    if (avg > 0 && avg <= 25) strengths.push(`문장 평균 길이(${avg}단어)가 읽기 적당합니다.`); else if (avg > 25) improvements.push(`문장이 깁니다(평균 ${avg}단어). 두 문장으로 나누어 보세요.`);
    if (rep.length) improvements.push(`반복되는 표현: ${rep.map(([w, n]) => `${w}(${n}회)`).join(", ")} — 유의어로 바꿔 보세요.`);
    return { strengths, improvements };
  }

  function summarize(posts, topics) {
    const groups = {};
    posts.forEach((p) => { const t = p.topic || classifyOne(p, topics).topic; (groups[t] = groups[t] || []).push(p); });
    const issues = Object.entries(groups).map(([title, list]) => {
      const pos = list.filter((p) => hits(p.body, POS).length > hits(p.body, NEG).length);
      const neg = list.filter((p) => hits(p.body, NEG).length > hits(p.body, POS).length);
      const neu = list.filter((p) => !pos.includes(p) && !neg.includes(p));
      const pick = (arr) => arr.slice(0, 2).map((p) => sentences(p.body)[0] || p.title).join(" / ");
      return {
        title, positions: [
          pos.length && { stance: "긍정·기대", summary: pick(pos), post_ids: pos.map((p) => p.id) },
          neg.length && { stance: "우려·비판", summary: pick(neg), post_ids: neg.map((p) => p.id) },
          neu.length && { stance: "중립·질문", summary: pick(neu), post_ids: neu.map((p) => p.id) },
        ].filter(Boolean),
      };
    });
    const open = posts.flatMap((p) => sentences(p.body).filter((s) => /\?$/.test(s))).slice(0, 4);
    return {
      overview: `게시글 ${posts.length}개가 ${issues.length}개 주제로 모였습니다. ` + issues.map((i) => `「${i.title}」 ${i.positions.reduce((n, x) => n + x.post_ids.length, 0)}개`).join(", ") + ".",
      issues, open_questions: open,
    };
  }

  function paperInsight(papers, query) {
    const freq = {};
    papers.forEach((p) => new Set(words(p.title + " " + (p.abstract || ""))).forEach((w) => { if (!STOP.has(w) && w.length > 3) freq[w] = (freq[w] || 0) + 1; }));
    const top = Object.entries(freq).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const themes = top.map(([w]) => {
      const ps = papers.filter((p) => (p.title + " " + (p.abstract || "")).toLowerCase().includes(w));
      return { title: w, summary: `${ps.length}편에서 '${w}'를 다룹니다. 예: ${ps.slice(0, 2).map((p) => p.title).join(" / ")}`, paper_ids: ps.map((p) => p.id) };
    });
    const years = papers.map((p) => p.year).filter(Boolean);
    const recent = years.filter((y) => y >= now().getFullYear() - 3).length;
    return {
      themes,
      gaps: [
        `검색된 ${papers.length}편 중 최근 3년 연구는 ${recent}편입니다.`,
        papers.filter((p) => !p.abstract).length ? `초록이 없는 논문 ${papers.filter((p) => !p.abstract).length}편은 내용 분석에서 제외되었습니다.` : "모든 논문에 초록이 있어 분석에 포함했습니다.",
      ],
      classroom_implications: themes.slice(0, 2).map((t) => `'${t.title}' 관련 연구 결과를 바탕으로 수업 활동 1개를 설계해 보세요.`),
    };
  }

  App.AILocal = {
    async run(p, ctx) {
      const { user, isAdmin, enrolled, T, W, uuid, iso, changed } = ctx;
      const course = App.courseById(p.course_id, true);
      if (!course) throw new Error("과목을 찾을 수 없습니다.");
      const S = course.aiSupport;
      if (!S.enabled) throw new Error("이 과목은 AI 학습 지원이 꺼져 있습니다.");
      if (!isAdmin && !enrolled(course.id)) throw new Error("수강이 승인된 학생만 AI 기능을 쓸 수 있습니다.");
      const today = ymd(now());
      const used = T("ai_reviews").filter((r) => r.requested_by === user.id && String(r.created_at).slice(0, 10) === today).length;
      if (!isAdmin && used >= (S.dailyLimit || 30)) throw new Error(`오늘 AI 요청 한도(${S.dailyLimit}회)를 모두 사용했습니다.`);

      const posts = T("posts").filter((x) => x.course_id === course.id).sort((a, b) => (a.created_at > b.created_at ? 1 : -1));
      const range = (rows) => rows.length ? { from: String(rows[0].created_at).slice(0, 10), to: String(rows[rows.length - 1].created_at).slice(0, 10) } : null;
      let out, scope, owner = null, target = p.target_id || null;

      if (p.kind === "discussion_classify" || p.kind === "discussion_summary") {
        if (!posts.length) throw new Error("분석할 게시글이 없습니다.");
        scope = { source: "토론 게시판", items: posts.length, item_ids: posts.map((x) => x.id), period: range(posts), topics: S.topics.map((t) => t.name) };
        if (p.kind === "discussion_classify") {
          out = { assignments: posts.map((x) => classifyOne(x, S.topics)) };
          const rows = T("posts");
          out.assignments.forEach((a) => { const i = rows.findIndex((r) => r.id === a.post_id); if (i >= 0 && rows[i].topic_source !== "manual") { rows[i].topic = a.topic; rows[i].topic_source = "ai"; } });
          W("posts", rows); changed("posts", { course_id: course.id });
        } else out = summarize(posts, S.topics);
      } else if (p.kind === "discussion_rubric") {
        const post = posts.find((x) => x.id === target);
        if (!post) throw new Error("게시글을 찾을 수 없습니다.");
        if (!isAdmin && post.user_id !== user.id) throw new Error("본인 글만 AI 평가를 요청할 수 있습니다.");
        owner = post.user_id;
        out = { criteria: rubricEval(post.title + "\n" + post.body, S.rubric, 150) };
        out.overall = `평균 ${(out.criteria.reduce((n, c) => n + c.score, 0) / Math.max(1, out.criteria.length)).toFixed(1)}/4점`;
        out.suggestions = out.criteria.filter((c) => c.score <= 2).map((c) => `「${c.name}」: ${c.comment}`);
        scope = { source: "토론 게시판 글 1개", items: 1, item_ids: [post.id], period: range([post]), criteria: S.rubric.map((r) => r.name) };
      } else if (p.kind === "writing_feedback") {
        const w = T("writings").find((x) => x.id === target && x.course_id === course.id);
        if (!w) throw new Error("글을 찾을 수 없습니다.");
        if (!isAdmin && w.user_id !== user.id) throw new Error("본인 글만 피드백을 요청할 수 있습니다.");
        owner = w.user_id;
        const prompt = S.writingPrompts.find((x) => x.id === w.prompt_id) || {};
        const rubric = prompt.rubric || S.rubric;
        out = Object.assign({ criteria: rubricEval(w.body, rubric, (prompt.minWords || 150) * 3) }, writingExtras(w.body, prompt.minWords));
        out.overall = `평균 ${(out.criteria.reduce((n, c) => n + c.score, 0) / Math.max(1, out.criteria.length)).toFixed(1)}/4점`;
        scope = { source: "글쓰기 제출물 1개", items: 1, item_ids: [w.id], period: range([w]), criteria: rubric.map((r) => r.name), prompt: prompt.title || "" };
      } else if (p.kind === "paper_insight") {
        const papers = (p.papers || []).slice(0, 20);
        if (!papers.length) throw new Error("분석할 논문을 선택해 주세요.");
        out = paperInsight(papers, p.query);
        owner = user.id; // 논문 인사이트는 요청한 사람에게만 보입니다.
        scope = { source: "OpenAlex 논문 검색 결과", query: p.query || "", items: papers.length, item_ids: papers.map((x) => x.id), with_abstract: papers.filter((x) => x.abstract).length, years: papers.map((x) => x.year).filter(Boolean) };
      } else throw new Error("지원하지 않는 분석입니다.");

      scope.generated_at = iso();
      scope.engine = "데모 규칙 기반 분석";
      const status = EVAL_KINDS.includes(p.kind) && S.reviewRequired ? "pending" : "approved";
      const row = { id: uuid(), course_id: course.id, kind: p.kind, target_id: target, owner_id: owner, requested_by: user.id, scope, model: "demo-rules", ai_output: out, final_output: null, status, created_at: iso() };
      W("ai_reviews", [...T("ai_reviews"), row]);
      changed("ai_reviews", row);
      return row;
    },
  };
})();
