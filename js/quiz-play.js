/* 실시간 퀴즈 · 학생 참여 화면 (휴대폰)
 * quiz.html?pin=123456  — QR 코드로 들어오면 PIN이 채워져 있습니다.
 * PIN → 성명·학번 → 대기 → 문항(선택) → 결과(정답·점수·순위) → … → 최종 순위
 * 로그인 없이 참여하며, 입장 토큰은 이 기기에만 보관합니다(같은 학번 재입장 확인용). */
(function () {
  "use strict";
  const { $, esc } = App;
  const root = $("#qzPlay");
  const LET = ["A", "B", "C", "D"];
  const KEY = "aiet:quiz:";
  const P = { pin: (new URLSearchParams(location.search).get("pin") || "").replace(/\D/g, "").slice(0, 6), me: null, st: null, view: "", deadline: 0, qIdx: -2, poll: 0, timer: 0, sending: false, picked: null };
  const saved = (pin) => { try { return JSON.parse(localStorage.getItem(KEY + pin) || "null"); } catch (e) { return null; } };
  const keep = (pin, v) => localStorage.setItem(KEY + pin, JSON.stringify(v));

  App.petals && App.petals($(".petals"), 8);

  function shell(inner, withMe) {
    const me = P.st && P.st.me;
    return `<div class="qzp-top"><span class="logo"><span class="logo__mark">🌸</span><span class="logo__text">실시간 퀴즈</span></span>
      ${withMe && me ? `<span class="qzp-me">${esc(me.name)} · <b>${me.score.toLocaleString()}</b>점</span>` : ""}</div>
      <main class="qzp-main">${inner}</main>`;
  }

  /* ---------- 입장 ---------- */
  function pinStep(err) {
    P.view = "pin";
    root.innerHTML = shell(`<div class="qzp-center"><div class="qzp-card qz-rise">
      <div class="qzp-hero">🎮</div><h1 class="qzp-title">퀴즈 입장</h1><p class="qzp-sub">화면에 보이는 6자리 PIN을 입력하세요.</p>
      <form class="qzp-form" id="pinForm" novalidate style="margin-top:16px">
        <input class="qzp-pin" name="pin" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="000000" value="${esc(P.pin)}" aria-label="PIN" required>
        <p class="qzp-err" role="alert">${esc(err || "")}</p>
        <button class="btn btn--primary" type="submit">다음</button>
      </form></div></div>`);
    const f = $("#pinForm");
    f.pin.focus();
    f.pin.oninput = () => { f.pin.value = f.pin.value.replace(/\D/g, "").slice(0, 6); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const pin = f.pin.value;
      if (!/^\d{6}$/.test(pin)) { $(".qzp-err", f).textContent = "PIN 6자리를 입력해 주세요."; return; }
      try {
        const st = await App.db.rpc("quiz_state", { pin });
        if (st.status === "ended") { $(".qzp-err", f).textContent = "이미 끝난 퀴즈입니다."; return; }
        P.pin = pin; P.st = st;
        history.replaceState(null, "", `?pin=${pin}`);
        resume();
      } catch (x) { $(".qzp-err", f).textContent = x.message; }
    };
  }

  function nameStep(err) {
    P.view = "name";
    const s = saved(P.pin) || {};
    root.innerHTML = shell(`<div class="qzp-center"><div class="qzp-card qz-rise">
      <div class="qzp-hero">🙋</div><h1 class="qzp-title">${esc(P.st ? P.st.title : "")}</h1><p class="qzp-sub">PIN <b>${esc(P.pin)}</b> · 성명과 학번을 입력하세요.</p>
      <form class="qzp-form" id="nameForm" novalidate style="margin-top:16px">
        <label>성명<input name="name" autocomplete="name" maxlength="30" placeholder="홍길동" value="${esc(s.name || "")}" required></label>
        <label>학번<input name="sid" inputmode="numeric" autocomplete="off" maxlength="20" placeholder="2026123456" value="${esc(s.sid || "")}" required></label>
        <p class="qzp-err" role="alert">${esc(err || "")}</p>
        <button class="btn btn--primary" type="submit">입장하기 🚀</button>
        <p class="qzp-note">성명은 진행 화면의 입장자·순위에 표시되고, 학번은 교수자의 결과 기록에만 쓰입니다.</p>
        <button type="button" class="link-btn" data-repin>PIN 다시 입력</button>
      </form></div></div>`);
    const f = $("#nameForm");
    (s.name ? f.sid : f.name).focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const name = f.name.value.trim(), sidv = f.sid.value.trim();
      if (!/^[가-힣a-zA-Z\s.\-]{2,30}$/.test(name)) { $(".qzp-err", f).textContent = "성명은 한글 또는 영문 2~30자로 입력해 주세요."; f.name.focus(); return; }
      if (!sidv) { $(".qzp-err", f).textContent = "학번을 입력해 주세요."; f.sid.focus(); return; }
      const btn = $('button[type="submit"]', f); btn.disabled = true;
      try {
        const old = saved(P.pin);
        const r = await App.db.rpc("quiz_join", { pin: P.pin, name, sid: sidv, token: old && old.sid === sidv ? old.token : null });
        P.me = { player: r.player, token: r.token, name: r.name, sid: sidv };
        keep(P.pin, P.me);
        loop();
      } catch (x) { $(".qzp-err", f).textContent = x.message; btn.disabled = false; }
    };
    f.onclick = (e) => { if (e.target.closest("[data-repin]")) { P.pin = ""; pinStep(); } };
  }

  // 이 기기에 입장 기록이 있으면 바로 이어서 참여
  async function resume() {
    const s = saved(P.pin);
    if (s && s.player) {
      try {
        const st = await App.db.rpc("quiz_state", { pin: P.pin, player: s.player, token: s.token });
        if (st.me) { P.me = s; P.st = st; loop(); return; }
      } catch (e) { /* 새로 입장 */ }
    }
    if (P.st && P.st.status === "ended") { pinStep("이미 끝난 퀴즈입니다."); return; }
    nameStep();
  }

  /* ---------- 진행 ---------- */
  function loop() {
    clearInterval(P.poll);
    tick();
    P.poll = setInterval(tick, 1200);
  }
  async function tick() {
    try {
      const st = await App.db.rpc("quiz_state", { pin: P.pin, player: P.me.player, token: P.me.token });
      if (!st.me) { clearInterval(P.poll); nameStep("입장 정보가 확인되지 않습니다. 다시 입장해 주세요."); return; }
      P.st = st;
      if (st.status === "question" && st.current !== P.qIdx) { P.qIdx = st.current; P.deadline = Date.now() + st.remaining_ms; P.picked = null; }
      draw();
    } catch (e) { console.warn(e); }
  }

  function draw() {
    const st = P.st;
    const view = st.status === "question" ? (st.me.answered || P.picked != null ? "sent" : st.remaining_ms <= 0 ? "timeout" : "question") : st.status;
    const key = `${view}:${st.current}`;
    if (key === P.view) { const m = $(".qzp-me b", root); if (m) m.textContent = st.me.score.toLocaleString(); const c = $("[data-players]", root); if (c) c.textContent = st.players; return; }
    P.view = key;
    clearInterval(P.timer);
    let body = "";
    if (view === "lobby") body = `<div class="qzp-center"><div class="qzp-card qz-pop">
        <div class="qzp-hero">🎉</div><h1 class="qzp-title">입장 완료!</h1>
        <p class="qzp-sub"><b>${esc(st.me.name)}</b>님, 앞 화면에 이름이 보이나요?<br>교수자가 시작하면 문제가 나타납니다.</p>
        <div class="qzh-wait" style="justify-content:center;margin-top:8px"><i></i><i></i><i></i> 함께 기다리는 사람 <b data-players>${st.players}</b>명</div>
      </div></div>`;
    else if (view === "question") body = questionView(st);
    else if (view === "sent") body = `<div class="qzp-center"><div class="qzp-card qz-pop">
        <div class="qzp-hero">⏳</div><h1 class="qzp-title">답을 보냈어요</h1>
        ${P.picked != null || st.me.choice != null ? `<p class="qzp-sub">내 선택: <b>${LET[P.picked != null ? P.picked : st.me.choice]}</b></p>` : ""}
        <p class="qzp-sub">다른 친구들을 기다리는 중… 빠를수록 점수가 높아요!</p></div></div>`;
    else if (view === "timeout") body = `<div class="qzp-center"><div class="qzp-result qzp-result--none qz-pop"><div class="qzp-result__big">⌛ 시간 종료</div><p>정답 공개를 기다려 주세요.</p></div></div>`;
    else if (view === "reveal") body = resultView(st);
    else body = finalView(st);
    root.innerHTML = shell(body, view !== "lobby");
    if (view === "question") { P.timer = setInterval(patchTimer, 200); patchTimer(); }
  }

  function questionView(st) {
    const q = st.question;
    return `<div class="qzp-qhead"><div class="qz-timer" data-timer><b>${Math.ceil(st.remaining_ms / 1000)}</b></div>
        <div style="flex:1"><div class="qzp-qno">문항 ${st.current + 1} / ${st.total}</div><p class="qzp-qtext">${esc(q.q)}</p></div></div>
      <div class="qzp-tiles">${q.options.map((o, i) => `<button type="button" class="qz-tile qz-tile--${i} qz-rise" style="animation-delay:${0.06 * i}s" data-pick="${i}"><span class="qz-letter">${LET[i]}</span><span>${esc(o)}</span></button>`).join("")}</div>`;
  }
  function patchTimer() {
    const el = $("[data-timer]", root); if (!el || !P.st.question) return;
    const left = Math.max(0, P.deadline - Date.now());
    const sec = Math.ceil(left / 1000);
    el.style.setProperty("--p", Math.max(0, Math.min(1, left / (P.st.question.time * 1000))));
    el.classList.toggle("is-low", sec <= 5 && sec > 0);
    const b = el.querySelector("b"); if (b.textContent !== String(sec)) b.textContent = sec;
    if (left <= 0) { clearInterval(P.timer); $$q("[data-pick]").forEach((x) => (x.disabled = true)); }
  }
  const $$q = (s) => Array.from(root.querySelectorAll(s));

  function resultView(st) {
    const me = st.me, rv = st.reveal || {}, q = st.question;
    const cls = me.correct ? "ok" : me.answered ? "no" : "none";
    const head = me.correct ? `<div class="qzp-result__big">정답! 🎉</div><div class="qzp-result__pts">+${(me.points || 0).toLocaleString()}</div>${me.streak > 1 ? `<div>🔥 ${me.streak}연속 정답</div>` : ""}`
      : me.answered ? '<div class="qzp-result__big">아쉬워요 😢</div><div>다음 문제에서 만회해요!</div>'
      : '<div class="qzp-result__big">응답 없음</div><div>다음 문제는 꼭 참여해요!</div>';
    return `<div class="qzp-result qzp-result--${cls} qz-pop">${head}</div>
      <div class="qzp-answer qz-rise"><b>정답 ${LET[rv.answer]}</b> · ${esc(q.options[rv.answer] || "")}${rv.explain ? `<br><span class="muted">${esc(rv.explain)}</span>` : ""}</div>
      <div class="qzp-stats qz-rise"><div class="qzp-stat"><b>${me.rank}위</b><small>현재 순위 / ${st.players}명</small></div><div class="qzp-stat"><b>${me.score.toLocaleString()}</b><small>총점</small></div></div>`;
  }
  function finalView(st) {
    const me = st.me, top = st.top || [];
    const medal = ["🥇", "🥈", "🥉"][me.rank - 1] || "🌸";
    return `<div class="qzp-center" style="justify-content:flex-start">
      <div class="qzp-card qz-pop"><div class="qzp-hero">${medal}</div><h1 class="qzp-title">${me.rank}위 · ${me.score.toLocaleString()}점</h1>
        <p class="qzp-sub">${esc(st.title)} 퀴즈가 끝났습니다. 수고했어요, ${esc(me.name)}님!</p></div>
      ${top.length ? `<h2 class="qzp-qno" style="text-align:left;margin:6px 0 0">🏆 TOP ${top.length}</h2><ol class="qzp-top5">${top.map((p, i) => `<li class="qz-rise ${p.name === me.name && p.score === me.score ? "is-me" : ""}" style="animation-delay:${0.08 * i}s"><span>${i + 1}</span><span>${esc(p.name)}</span><span>${p.score.toLocaleString()}</span></li>`).join("")}</ol>` : ""}
      <a class="btn btn--ghost" href="index.html#participate">사이트로 돌아가기</a>
    </div>`;
  }

  root.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-pick]");
    if (!t || P.sending || t.disabled) return;
    const choice = +t.dataset.pick, q = P.st.current;
    P.sending = true;
    $$q("[data-pick]").forEach((x) => { x.disabled = true; x.classList.toggle("is-picked", x === t); x.classList.toggle("is-dim", x !== t); });
    try {
      await App.db.rpc("quiz_answer", { player: P.me.player, token: P.me.token, q, choice });
      if (navigator.vibrate) navigator.vibrate(30);
      P.picked = choice; draw();
    } catch (x) {
      App.toast(x.message, "error");
      if (/이미 답/.test(x.message)) { P.picked = choice; draw(); }
      else $$q("[data-pick]").forEach((y) => { y.disabled = false; y.classList.remove("is-picked", "is-dim"); });
    } finally { P.sending = false; }
  });

  async function start() {
    if (App.bootError) { root.innerHTML = shell(`<p class="boot-error">⚠️ ${esc(App.bootError)}</p>`); return; }
    if (!/^\d{6}$/.test(P.pin)) { pinStep(); return; }
    try { P.st = await App.db.rpc("quiz_state", { pin: P.pin }); resume(); }
    catch (x) { pinStep(x.message); }
  }
  App.ready.then(start).catch(start);
})();
