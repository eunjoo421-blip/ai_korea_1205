/* 과목별 실시간 주제 투표 + 결과 막대그래프
 * 결과는 누구나 볼 수 있고, 투표는 수강이 승인된 학생이 1인 1표로 합니다(서버 함수 cast_vote가 확인).
 * 운영 모드는 Supabase 실시간 구독, 데모 모드는 같은 브라우저의 다른 탭 변경을 즉시 반영합니다. */
(function () {
  "use strict";
  const { $, esc, course, on, toast, busy } = App;
  const root = $("#pollApp");
  if (!root) return;
  const prevW = {};
  const peek = new Set();
  const revote = new Set();
  let token = 0;

  function pollHTML(c, p, votes, me) {
    const counts = p.options.map(() => 0);
    votes.filter((v) => v.poll_id === p.id).forEach((v) => { if (counts[v.option] !== undefined) counts[v.option]++; });
    const total = counts.reduce((a, b) => a + b, 0);
    const mineRow = me && votes.find((v) => v.poll_id === p.id && v.user_id === me.id);
    const mine = mineRow ? mineRow.option : undefined;
    const voted = mine !== undefined;
    const open = p.open !== false;
    const canVote = open && App.approved();
    const max = Math.max(...counts);
    const pid = `${c.id}:${p.id}`;
    const showResults = (voted && !revote.has(pid)) || !canVote || peek.has(pid);
    const body = showResults
      ? `<div class="bars">${p.options.map((o, i) => {
          const pct = total ? Math.round((counts[i] / total) * 100) : 0;
          return `<div class="bar ${counts[i] === max && total ? "is-lead" : ""} ${mine === i ? "is-mine" : ""}">
            <div class="bar__label"><span>${esc(o)}${mine === i ? " <em>✓ 내 선택</em>" : ""}</span><b>${pct}% <small>(${counts[i]}표)</small></b></div>
            <div class="bar__track"><span data-pid="${pid}:${i}" data-to="${pct}" style="width:${prevW[`${pid}:${i}`] ?? 0}%"></span></div>
          </div>`;
        }).join("")}</div>`
      : `<div class="poll__options">${p.options.map((o, i) => `<button class="poll__opt ${mine === i ? "is-mine" : ""}" data-vote="${i}" data-poll="${esc(p.id)}"><span class="poll__radio"></span>${esc(o)}</button>`).join("")}</div>`;
    const foot = !open ? '<span class="muted small">투표가 마감되었습니다.</span>'
      : !canVote ? `<span class="muted small">${App.auth.user() ? "수강이 승인된 학생만 투표할 수 있습니다." : '<a class="text-link" href="#classroom">로그인</a>하면 투표할 수 있습니다.'}</span>`
      : showResults && voted ? `<button class="link-btn" data-revote="${esc(p.id)}">투표 변경하기</button>`
      : showResults ? `<button class="link-btn" data-back="${esc(p.id)}">투표하러 가기</button>`
      : `<button class="link-btn" data-peek="${esc(p.id)}">결과 먼저 보기</button>${revote.has(pid) ? ` <button class="link-btn" data-cancel="${esc(p.id)}">취소</button>` : ""}`;
    return `<div class="poll card">
      <div class="poll__top"><span class="live ${open ? "" : "is-closed"}"><i></i>${open ? "실시간" : "투표 마감"}</span><span class="muted small">${total}명 참여</span></div>
      <h3 class="poll__q">${esc(p.question)}</h3>${body}<div class="poll__foot">${foot}</div></div>`;
  }

  async function render() {
    const t = ++token;
    const c = course();
    if (!c) { root.innerHTML = ""; return; }
    if (!c.polls.length) { root.innerHTML = '<p class="empty">이 과목에는 진행 중인 투표가 없습니다.</p>'; return; }
    const votes = await App.db.select("poll_votes", { course_id: c.id }).catch(() => []);
    if (t !== token) return;
    const me = App.auth.user();
    root.innerHTML = `<div class="poll-grid">${c.polls.map((p) => pollHTML(c, p, votes, me)).join("")}</div>
      <p class="muted small center-text">${App.approved() ? `${esc(App.my.enrollment.name)} 님 이름으로 1인 1표 투표됩니다.` : "결과는 누구나 볼 수 있고, 투표는 수강생만 할 수 있습니다."}</p>`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      root.querySelectorAll("[data-to]").forEach((el) => { el.style.width = el.dataset.to + "%"; prevW[el.dataset.pid] = +el.dataset.to; });
    }));
  }

  root.addEventListener("click", async (e) => {
    const c = course();
    const t = e.target.closest("[data-vote],[data-revote],[data-peek],[data-back],[data-cancel]");
    if (!t) return;
    const pollId = t.dataset.poll || t.dataset.revote || t.dataset.peek || t.dataset.back || t.dataset.cancel;
    const pid = `${c.id}:${pollId}`;
    if (t.dataset.vote !== undefined) {
      try {
        await busy(t, () => App.db.rpc("cast_vote", { course_id: c.id, poll_id: pollId, option: +t.dataset.vote }));
        revote.delete(pid); peek.delete(pid);
        toast("투표가 반영되었습니다! 📊", "success");
        render();
      } catch (x) {}
      return;
    }
    if (t.dataset.revote) revote.add(pid);
    if (t.dataset.cancel) revote.delete(pid);
    if (t.dataset.peek) peek.add(pid);
    if (t.dataset.back) peek.delete(pid);
    render();
  });

  on("course", render);
  on("mine", render);
  on("db", (e) => { if (e.table === "poll_votes") render(); });
  App.ready.then(render);
})();
