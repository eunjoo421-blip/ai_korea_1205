/* 관리자 화면 · 교과목 → 🎮 실시간 퀴즈 탭
 * 1) 주차·문항 수·난이도·제한 시간 선택 → AI가 그 주차 강의 내용(eBook 원고·주차 계획)을 참고해 문항 생성
 * 2) 문항 검토·수정 (정답·해설·시간)
 * 3) 「퀴즈 열기」 → PIN·QR이 있는 진행 화면(quiz-host.html)을 새 창으로 띄움
 * 4) 지난 판 결과(성명·학번·점수) 확인·엑셀 내려받기
 * 정답이 담긴 문항 세트는 관리자만 읽을 수 있고(서버 RLS), 학생에게는 판을 열 때 정답을 뺀 사본만 갑니다. */
(function () {
  "use strict";
  const { $, $$, esc, toast, busy, fmtDT } = App;
  const Q = { set: {}, form: {}, results: null };
  const LETTERS = ["A", "B", "C", "D"];
  const hostUrl = (id) => new URL(`quiz-host.html?s=${encodeURIComponent(id)}`, location.href).href;

  async function mount(box, c) {
    const [sets, sessions, books] = await Promise.all([
      App.db.select("quiz_sets", { course_id: c.id }, { order: "-created_at" }),
      App.db.select("quiz_sessions", { course_id: c.id }, { order: "-created_at" }),
      App.db.select("pages", { course_id: c.id }),
    ]);
    const chWeeks = new Set(books.filter(App.Studio.isEbook).flatMap((b) => (b.data.chapters || []).map((x) => x.week)));
    const f = Object.assign({ week: curWeek(c), count: 10, level: "normal", time: 20 }, Q.form[c.id]);
    Q.form[c.id] = f;
    const cur = sets.find((s) => s.id === Q.set[c.id]);
    const live = sessions.filter((s) => s.status !== "ended");
    box.innerHTML = `<div class="aqz">
      ${live.length ? `<div class="aqz-live">${live.map((s) => `<div class="aqz-live__row"><span class="aqz-dot"></span><b>진행 중</b> ${esc(s.title)} · PIN <code>${esc(s.pin)}</code>
        <a class="btn btn--primary btn--sm" href="${esc(hostUrl(s.id))}" target="_blank" rel="noopener">진행 화면 열기 ↗</a></div>`).join("")}</div>` : ""}
      <form class="aqz-gen card" id="aqzGen">
        <div class="aqz-gen__head"><h4>🤖 AI 문항 만들기</h4><p class="muted small">선택한 주차의 강의 내용(📘 eBook 원고가 있으면 원고, 없으면 주차 계획)을 참고해 4지선다 문항을 만듭니다.</p></div>
        <div class="aqz-gen__grid">
          <label class="field"><span>주차</span><select name="week">${Array.from({ length: c.weeks }, (_, k) => k + 1).map((w) => {
            const wk = (c.weekList || []).find((x) => x.no === w);
            return `<option value="${w}" ${+f.week === w ? "selected" : ""}>${w}주차${wk && wk.title ? " · " + esc(wk.title.slice(0, 28)) : ""}${chWeeks.has(w) ? " 📘" : ""}</option>`;
          }).join("")}</select></label>
          <label class="field"><span>문항 수</span><select name="count">${[5, 8, 10, 15, 20].map((n) => `<option ${+f.count === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
          <label class="field"><span>난이도</span><select name="level">${[["easy", "쉬움"], ["normal", "보통"], ["hard", "어려움"]].map(([v, l]) => `<option value="${v}" ${f.level === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
          <label class="field"><span>문항당 시간</span><select name="time">${[10, 20, 30, 45, 60].map((n) => `<option value="${n}" ${+f.time === n ? "selected" : ""}>${n}초</option>`).join("")}</select></label>
          <button class="btn btn--primary" type="submit">🤖 문항 생성</button>
        </div>
        <p class="muted small aqz-gen__src" id="aqzSrc">${chWeeks.has(+f.week) ? "📘 이 주차 eBook 원고를 참고합니다." : "이 주차 eBook 원고가 없어 주차 계획(주제·학습 내용)을 참고합니다."}</p>
      </form>
      <div class="aqz-body">
        <aside class="aqz-sets">
          <h4>문항 세트 <small class="muted">${sets.length}</small></h4>
          ${sets.length ? `<ul>${sets.map((s) => `<li><button type="button" class="aqz-set ${cur && cur.id === s.id ? "is-on" : ""}" data-aqz-set="${esc(s.id)}">
            <b>${esc(s.title)}</b><small>${s.questions.length}문항 · ${esc(fmtDT(new Date(s.created_at)))}</small></button></li>`).join("")}</ul>` : '<p class="muted small">아직 없습니다. 위에서 주차를 골라 문항을 만들어 보세요.</p>'}
        </aside>
        <section class="aqz-edit">${cur ? editor(cur) : `<div class="aqz-empty"><div>🎮</div><p>왼쪽에서 문항 세트를 고르거나 새로 만드세요.<br><small class="muted">검토·수정한 뒤 「퀴즈 열기」를 누르면 PIN과 QR 코드가 있는 진행 화면이 열립니다.</small></p></div>`}</section>
      </div>
      <div class="aqz-hist">
        <h4>지난 퀴즈 결과</h4>
        ${sessions.length ? `<div class="table-wrap"><table class="admin-table"><thead><tr><th>일시</th><th>퀴즈</th><th>PIN</th><th>상태</th><th></th></tr></thead><tbody>
          ${sessions.map((s) => `<tr><td>${esc(fmtDT(new Date(s.created_at)))}</td><td>${esc(s.title)}</td><td><code>${esc(s.pin)}</code></td>
            <td>${{ lobby: '<span class="pill pill--warn">대기실</span>', question: '<span class="pill pill--ok">진행 중</span>', reveal: '<span class="pill pill--ok">진행 중</span>', ended: '<span class="pill pill--gray">종료</span>' }[s.status]}</td>
            <td class="aqz-hist__act"><button class="link-btn" data-aqz-res="${esc(s.id)}">결과 보기</button>${s.status !== "ended" ? ` · <a class="link-btn" href="${esc(hostUrl(s.id))}" target="_blank" rel="noopener">진행 화면 ↗</a>` : ""}</td></tr>`).join("")}
        </tbody></table></div>` : '<p class="muted small">아직 진행한 퀴즈가 없습니다.</p>'}
        <div id="aqzRes"></div>
      </div>
    </div>`;
    bind(box, c, sets, cur, chWeeks);
    if (Q.results && sessions.some((s) => s.id === Q.results)) showResults(box, sessions.find((s) => s.id === Q.results));
  }

  // 오늘에 가장 가까운 지난 수업 주차
  function curWeek(c) {
    const t = App.now();
    const past = (c.sessions || []).filter((s) => !s.cancelled && s.start <= t);
    return past.length ? past[past.length - 1].week : 1;
  }

  function editor(s) {
    return `<div class="aqz-ed">
      <div class="aqz-ed__head">
        <label class="field aqz-ed__title"><span>퀴즈 제목</span><input name="title" value="${esc(s.title)}" maxlength="80"></label>
        <div class="aqz-ed__actions">
          <button class="btn btn--ghost btn--sm" data-aqz-save>💾 저장</button>
          <button class="btn btn--primary" data-aqz-open>🎮 퀴즈 열기</button>
        </div>
      </div>
      <p class="muted small">${esc(s.engine || "")} · 정답은 ○ 표시로 고릅니다. 진행 중 정답은 학생 기기로 보내지지 않습니다.</p>
      <ol class="aqz-qs">${s.questions.map((q, i) => qHTML(q, i)).join("")}</ol>
      <div class="aqz-ed__foot">
        <button class="btn btn--ghost btn--sm" data-aqz-addq>+ 문항 추가</button>
        <button class="link-btn danger" data-aqz-delset>이 세트 삭제</button>
      </div>
    </div>`;
  }
  function qHTML(q, i) {
    const opts = q.options.concat(["", "", "", ""]).slice(0, 4);
    return `<li class="aqz-q" data-qi="${i}">
      <div class="aqz-q__top"><span class="aqz-q__no">Q${i + 1}</span>
        <textarea name="q" rows="2" maxlength="200" placeholder="문항">${esc(q.q)}</textarea>
        <select name="time" title="제한 시간">${[10, 20, 30, 45, 60, 90].map((n) => `<option value="${n}" ${+q.time === n ? "selected" : ""}>${n}초</option>`).join("")}</select>
        <button type="button" class="aqz-q__del" data-aqz-delq="${i}" title="문항 삭제" aria-label="문항 ${i + 1} 삭제">✕</button></div>
      <div class="aqz-opts">${opts.map((o, k) => `<label class="aqz-opt aqz-opt--${k}"><input type="radio" name="ans${i}" value="${k}" ${q.answer === k ? "checked" : ""}><span class="aqz-opt__l">${LETTERS[k]}</span>
        <input name="opt" value="${esc(o)}" maxlength="80" placeholder="${k < 2 ? "선택지" : "선택지 (비우면 생략)"}"></label>`).join("")}</div>
      <input class="aqz-q__ex" name="explain" value="${esc(q.explain || "")}" maxlength="300" placeholder="해설 (정답 공개 때 표시)">
    </li>`;
  }
  // 편집 내용 → 문항 배열 (빈 선택지는 빼고 정답 번호를 맞춤)
  function collect(box) {
    const out = [], errs = [];
    $$(".aqz-q", box).forEach((li, i) => {
      const raw = $$('input[name="opt"]', li).map((x) => x.value.trim());
      const ans = +(($(`input[name="ans${li.dataset.qi}"]:checked`, li) || {}).value ?? -1);
      const keep = raw.map((v, k) => ({ v, k })).filter((x) => x.v);
      const q = $('textarea[name="q"]', li).value.trim();
      if (!q) errs.push(`Q${i + 1}: 문항을 입력해 주세요.`);
      if (keep.length < 2) errs.push(`Q${i + 1}: 선택지를 2개 이상 입력해 주세요.`);
      if (!keep.some((x) => x.k === ans)) errs.push(`Q${i + 1}: 정답을 고르세요(내용이 있는 선택지).`);
      out.push({ q, options: keep.map((x) => x.v), answer: keep.findIndex((x) => x.k === ans), explain: $('input[name="explain"]', li).value.trim(), time: +$('select[name="time"]', li).value });
    });
    return { questions: out, errs };
  }

  function bind(box, c, sets, cur, chWeeks) {
    const gen = $("#aqzGen", box);
    gen.onchange = () => {
      const fd = new FormData(gen);
      Q.form[c.id] = { week: +fd.get("week"), count: +fd.get("count"), level: fd.get("level"), time: +fd.get("time") };
      $("#aqzSrc", box).textContent = chWeeks.has(+fd.get("week")) ? "📘 이 주차 eBook 원고를 참고합니다." : "이 주차 eBook 원고가 없어 주차 계획(주제·학습 내용)을 참고합니다.";
    };
    gen.onsubmit = (e) => {
      e.preventDefault();
      const f = Q.form[c.id];
      busy($('button[type="submit"]', gen), () => App.db.studio({ action: "quiz_generate", input: Object.assign({ course_id: c.id }, f) }))
        .then((row) => { Q.set[c.id] = row.id; toast(`${row.questions.length}문항을 만들었습니다. 검토 후 「퀴즈 열기」를 누르세요.`, "success"); mount(box, c); })
        .catch((x) => toast(x.message, "error"));
    };
    box.onclick = async (e) => {
      const b = (s) => e.target.closest(s);
      if (b("[data-aqz-set]")) { Q.set[c.id] = b("[data-aqz-set]").dataset.aqzSet; mount(box, c); return; }
      if (!cur && !b("[data-aqz-res]")) return;
      const save = async () => {
        const { questions, errs } = collect(box);
        if (!questions.length) throw new Error("문항이 하나 이상 있어야 합니다.");
        if (errs.length) throw new Error(errs[0]);
        const title = $('.aqz-ed input[name="title"]', box).value.trim() || cur.title;
        await App.db.update("quiz_sets", { id: cur.id }, { title, questions, updated_at: new Date().toISOString() });
        Object.assign(cur, { title, questions });
      };
      if (b("[data-aqz-save]")) { busy(b("[data-aqz-save]"), save).then(() => { toast("저장했습니다.", "success"); mount(box, c); }).catch((x) => toast(x.message, "error")); return; }
      if (b("[data-aqz-open]")) {
        // 새 창은 클릭 순간에 열어 두어야 팝업 차단에 걸리지 않습니다.
        const w = window.open("about:blank", "_blank");
        busy(b("[data-aqz-open]"), async () => { await save(); return App.db.rpc("quiz_open", { set: cur.id }); })
          .then((s) => { const u = hostUrl(s.id); if (w) w.location.href = u; else location.href = u; toast(`PIN ${s.pin} 퀴즈를 열었습니다.`, "success"); mount(box, c); })
          .catch((x) => { if (w) w.close(); toast(x.message, "error"); });
        return;
      }
      if (b("[data-aqz-addq]")) {
        const { questions } = collect(box);
        cur.questions = questions.concat([{ q: "", options: ["", "", "", ""], answer: 0, explain: "", time: (questions[0] && questions[0].time) || 20 }]);
        $(".aqz-qs", box).innerHTML = cur.questions.map((q, i) => qHTML(q, i)).join("");
        $(".aqz-q:last-child textarea", box).focus();
        return;
      }
      if (b("[data-aqz-delq]")) {
        const i = +b("[data-aqz-delq]").dataset.aqzDelq;
        const { questions } = collect(box);
        questions.splice(i, 1); cur.questions = questions;
        $(".aqz-qs", box).innerHTML = cur.questions.map((q, k) => qHTML(q, k)).join("");
        return;
      }
      if (b("[data-aqz-delset]")) {
        if (!confirm(`「${cur.title}」 문항 세트를 삭제할까요? (지난 퀴즈 결과는 남습니다)`)) return;
        await App.db.remove("quiz_sets", { id: cur.id }).catch((x) => toast(x.message, "error"));
        delete Q.set[c.id]; mount(box, c); return;
      }
      if (b("[data-aqz-res]")) {
        const id = b("[data-aqz-res]").dataset.aqzRes;
        Q.results = Q.results === id ? null : id;
        const s = (await App.db.select("quiz_sessions", { id }))[0];
        if (Q.results && s) showResults(box, s); else $("#aqzRes", box).innerHTML = "";
        return;
      }
      if (b("[data-aqz-xlsx]")) { exportXlsx(c, b("[data-aqz-xlsx]").dataset.aqzXlsx); }
    };
  }

  async function resultRows(s) {
    const [players, answers] = await Promise.all([App.db.select("quiz_players", { session_id: s.id }), App.db.select("quiz_answers", { session_id: s.id })]);
    const n = s.questions.length;
    return players.slice().sort((a, b) => b.score - a.score || (a.created_at > b.created_at ? 1 : -1)).map((p, i) => {
      const mine = answers.filter((a) => a.player_id === p.id);
      return { rank: i + 1, name: p.name, sid: p.sid, score: p.score, correct: mine.filter((a) => a.correct).length, answered: mine.length, n,
        perQ: Array.from({ length: n }, (_, q) => { const a = mine.find((x) => x.q === q); return a ? (a.correct ? "O" : "X") : "-"; }) };
    });
  }
  async function showResults(box, s) {
    const el = $("#aqzRes", box); if (!el) return;
    el.innerHTML = '<p class="empty"><span class="spin"></span> 불러오는 중…</p>';
    const rows = await resultRows(s);
    const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.correct, 0) / rows.length / Math.max(1, s.questions.length) * 100) : 0;
    el.innerHTML = `<div class="card aqz-res">
      <div class="aqz-res__head"><h4>${esc(s.title)} <small class="muted">PIN ${esc(s.pin)} · 참가 ${rows.length}명 · 평균 정답률 ${avg}%</small></h4>
        ${rows.length ? `<button class="btn btn--ghost btn--sm" data-aqz-xlsx="${esc(s.id)}">⬇ 엑셀 내려받기</button>` : ""}</div>
      ${rows.length ? `<div class="table-wrap"><table class="admin-table"><thead><tr><th>순위</th><th>성명</th><th>학번</th><th>점수</th><th>정답</th>${s.questions.map((_, i) => `<th>Q${i + 1}</th>`).join("")}</tr></thead><tbody>
        ${rows.map((r) => `<tr><td>${r.rank}</td><td>${esc(r.name)}</td><td>${esc(r.sid)}</td><td><b>${r.score.toLocaleString()}</b></td><td>${r.correct}/${r.n}</td>${r.perQ.map((v) => `<td class="aqz-ox aqz-ox--${v === "O" ? "o" : v === "X" ? "x" : "n"}">${v}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div>` : '<p class="muted small">참가자가 없습니다.</p>'}
    </div>`;
  }
  async function exportXlsx(c, id) {
    const s = (await App.db.select("quiz_sessions", { id }))[0]; if (!s) return;
    const rows = await resultRows(s);
    App.xlsx.download(`${c.id}_퀴즈_${s.pin}.xlsx`, [
      { name: "결과", rows: [["순위", "성명", "학번", "점수", "정답 수", "응답 수", ...s.questions.map((_, i) => `Q${i + 1}`)], ...rows.map((r) => [r.rank, r.name, r.sid, r.score, r.correct, r.answered, ...r.perQ])] },
      { name: "문항", rows: [["번호", "문항", "선택지", "제한 시간(초)"], ...s.questions.map((q, i) => [i + 1, q.q, q.options.map((o, k) => `${LETTERS[k]}. ${o}`).join(" / "), q.time])] },
    ]);
  }

  App.AdminQuiz = { mount };
})();
