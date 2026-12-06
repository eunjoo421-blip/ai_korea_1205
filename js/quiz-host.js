/* 실시간 퀴즈 · 진행 화면 (교수자 · 프로젝터용)
 * quiz-host.html?s=<판 ID>
 * 대기실(QR·PIN·입장자) → 문항(타이머·응답 수) → 정답 공개(선택 분포·해설) → 순위 → … → 최종 시상대
 * 진행 조작(quiz_control)은 서버가 관리자인지 확인합니다. */
(function () {
  "use strict";
  const { $, esc, toast } = App;
  const root = $("#qzHost");
  const sid = new URLSearchParams(location.search).get("s") || "";
  const LET = ["A", "B", "C", "D"];
  const H = { s: null, st: null, view: "", board: false, deadline: 0, qIdx: -2, timer: 0, poll: 0, busy: false, autoRevealed: -1, lastNames: 0 };
  const joinUrl = (pin) => new URL(`quiz.html?pin=${pin}`, location.href).href;

  App.petals && App.petals($(".petals"), 10);

  async function start() {
    clearInterval(H.poll);
    if (App.bootError) { root.innerHTML = `<div class="qzh-msg"><p class="boot-error">⚠️ ${esc(App.bootError)}</p></div>`; return; }
    const u = App.auth.user();
    if (!u || u.role !== "admin") {
      root.innerHTML = `<div class="qzh"><div class="qzh-msg"><div id="qzLogin" style="width:min(100%,460px)"></div></div></div>`;
      if (!u) App.renderLogin($("#qzLogin"), { title: "교수자 로그인", icon: "🎮", desc: "퀴즈 진행은 관리자 계정만 할 수 있습니다." });
      else $("#qzLogin").innerHTML = `<div class="class-login card"><div class="class-login__icon">🚫</div><h3>관리자 권한이 없습니다</h3><p class="muted">${esc(u.email)}</p></div>`;
      return;
    }
    const rows = sid ? await App.db.select("quiz_sessions", { id: sid }) : [];
    H.s = rows[0];
    if (!H.s) { root.innerHTML = `<div class="qzh"><div class="qzh-msg"><div><h2>퀴즈를 찾을 수 없습니다</h2><p><a class="btn btn--primary" href="admin.html">관리자 화면으로</a></p></div></div></div>`; return; }
    document.title = `${H.s.title} · PIN ${H.s.pin}`;
    await tick();
    H.poll = setInterval(tick, 1000);
  }

  async function tick() {
    if (H.busy) return;
    try {
      const st = await App.db.rpc("quiz_state", { pin: H.s.pin });
      H.st = st;
      // 문항이 바뀌면 남은 시간 기준점을 새로 잡음 (서버 시각 기준)
      if (st.status === "question" && st.current !== H.qIdx) { H.qIdx = st.current; H.deadline = Date.now() + st.remaining_ms; H.board = false; }
      if (st.status === "question" && Math.abs(Date.now() + st.remaining_ms - H.deadline) > 1500) H.deadline = Date.now() + st.remaining_ms;
      draw();
      // 시간이 끝났거나 모두 답하면 자동으로 정답 공개
      if (st.status === "question" && H.autoRevealed !== st.current && ((st.remaining_ms <= 0) || (st.players > 0 && st.answered >= st.players))) {
        H.autoRevealed = st.current;
        await control("reveal");
      }
    } catch (e) { console.warn(e); }
  }

  async function control(action) {
    if (H.busy) return;
    H.busy = true;
    try { await App.db.rpc("quiz_control", { session: H.s.id, action }); }
    catch (e) { toast(e.message, "error"); }
    finally { H.busy = false; }
    await tick();
  }

  function bar(st) {
    return `<div class="qzh-bar">
      <a href="admin.html" class="logo"><span class="logo__mark">🌸</span><span class="logo__text">${esc(st.title)}</span></a>
      <span class="qzh-chip">PIN <code>${esc(st.pin)}</code></span>
      <span class="qzh-chip">👥 ${st.players}명</span>
      ${st.status !== "lobby" && st.status !== "ended" ? `<span class="qzh-chip">문항 ${st.current + 1} / ${st.total}</span>` : ""}
      <button class="btn btn--ghost btn--sm" data-full title="전체 화면">⛶ 전체 화면</button>
    </div>`;
  }

  function draw() {
    const st = H.st; if (!st) return;
    const view = st.status === "reveal" && H.board ? "board" : st.status;
    const key = `${view}:${st.current}`;
    // 같은 화면이면 숫자만 갱신 (애니메이션이 매초 다시 재생되지 않도록)
    if (key === H.view) { patch(st); return; }
    H.view = key;
    clearInterval(H.timer);
    let body = "";
    if (view === "lobby") body = lobby(st);
    else if (view === "question") body = question(st);
    else if (view === "reveal") body = reveal(st);
    else if (view === "board") body = board(st);
    else body = finale(st);
    root.innerHTML = `<div class="qzh">${bar(st)}${body}</div>`;
    if (view === "question") { H.timer = setInterval(() => patchTimer(st), 200); patchTimer(st); }
    if (view === "ended") confetti();
    H.lastNames = (st.names || []).length;
  }
  function patch(st) {
    const set = (sel, v) => { const el = $(sel, root); if (el && el.textContent !== String(v)) el.textContent = v; };
    $$q(".qzh-bar .qzh-chip").forEach((el) => { if (el.textContent.startsWith("👥")) el.textContent = `👥 ${st.players}명`; });
    set("[data-count]", st.players);
    set("[data-answered]", st.answered ?? 0);
    const names = st.names || [];
    const box = $(".qzh-names", root);
    if (box && names.length !== H.lastNames) {
      if (names.length > H.lastNames) box.insertAdjacentHTML("beforeend", names.slice(H.lastNames).map((n) => `<span class="qzh-name qz-pop">${esc(n)}</span>`).join(""));
      else box.innerHTML = names.map((n) => `<span class="qzh-name">${esc(n)}</span>`).join("");
      H.lastNames = names.length;
      const wait = $(".qzh-wait", root); if (wait) wait.hidden = names.length > 0;
      const go = $("[data-next]", root); if (go) go.disabled = false;
    }
  }
  const $$q = (s) => Array.from(root.querySelectorAll(s));

  function lobby(st) {
    const url = joinUrl(st.pin);
    let qr = "";
    try { qr = App.QR.svg(url, { px: 520, label: `퀴즈 입장 QR 코드 (PIN ${st.pin})` }); } catch (e) { qr = `<p class="muted">${esc(e.message)}</p>`; }
    const names = st.names || [];
    return `<div class="qzh-lobby">
      <section class="qzh-join qz-rise">
        <p class="qzh-join__step">📱 휴대폰 카메라로 QR 코드를 찍거나</p>
        <div class="qzh-join__qr">${qr}</div>
        <p class="qzh-join__step">주소에 들어가 PIN을 입력하세요</p>
        <span class="qzh-url">${esc(url.replace(/\?pin=.*$/, ""))}</span>
        <div class="qzh-pin" aria-label="PIN ${esc(st.pin.split("").join(" "))}">${esc(st.pin)}</div>
        <p class="qzp-note">입장할 때 성명과 학번을 입력합니다. 학번은 화면에 표시되지 않습니다.</p>
      </section>
      <section class="qzh-players qz-rise" style="animation-delay:.1s">
        <div class="qzh-players__head"><span class="qzh-count" data-count>${st.players}</span><h2>명 입장</h2><span class="muted">· ${st.total}문항</span></div>
        <div class="qzh-wait" ${names.length ? "hidden" : ""}><i></i><i></i><i></i> 학생들의 입장을 기다리는 중…</div>
        <div class="qzh-names">${names.map((n) => `<span class="qzh-name">${esc(n)}</span>`).join("")}</div>
        <div class="qzh-foot">
          <button class="btn btn--ghost" data-end>퀴즈 닫기</button>
          <button class="btn btn--primary btn--lg" data-next>▶ 시작하기</button>
        </div>
      </section>
    </div>`;
  }

  function tiles(q, rv) {
    return `<div class="qzh-tiles">${q.options.map((o, i) => `<div class="qz-tile qz-tile--${i} qz-rise ${rv ? (rv.answer === i ? "is-right" : "is-dim") : ""}" style="animation-delay:${0.08 * i}s">
      <span class="qz-letter">${LET[i]}</span><span>${esc(o)}</span>${rv && rv.answer === i ? '<span class="qz-check">✓</span>' : ""}</div>`).join("")}</div>`;
  }
  function question(st) {
    const q = st.question;
    return `<div class="qzh-q">
      <div class="qzh-q__head qz-pop">
        <div class="qz-timer" data-timer><b>${Math.ceil(st.remaining_ms / 1000)}</b></div>
        <h1 class="qzh-q__text">${esc(q.q)}</h1>
        <div class="qzh-q__side"><b data-answered>${st.answered}</b><small>명 응답</small></div>
      </div>
      <div class="qzh-mid"><div class="qzh-foot" style="width:100%;justify-content:center"><button class="btn btn--ghost" data-reveal>⏭ 바로 정답 공개</button></div></div>
      ${tiles(q, null)}
    </div>`;
  }
  function patchTimer(st) {
    const el = $("[data-timer]", root); if (!el) return;
    const left = Math.max(0, H.deadline - Date.now());
    const sec = Math.ceil(left / 1000);
    el.style.setProperty("--p", Math.max(0, Math.min(1, left / (st.question.time * 1000))));
    el.classList.toggle("is-low", sec <= 5 && sec > 0);
    const b = el.querySelector("b"); if (b.textContent !== String(sec)) b.textContent = sec;
    if (left <= 0 && H.autoRevealed !== st.current) { H.autoRevealed = st.current; control("reveal"); }
  }
  function reveal(st) {
    const q = st.question, rv = st.reveal || { counts: [] };
    const max = Math.max(1, ...rv.counts);
    const right = rv.counts[rv.answer] || 0, total = rv.counts.reduce((a, b) => a + b, 0);
    return `<div class="qzh-q">
      <div class="qzh-q__head"><h1 class="qzh-q__text">${esc(q.q)}</h1>
        <div class="qzh-q__side"><b>${total ? Math.round((right / total) * 100) : 0}%</b><small>정답률 (${right}/${total}명)</small></div></div>
      <div class="qzh-mid" style="gap:14px">
        <div class="qzh-bars">${q.options.map((_, i) => `<div class="qzh-bar-col"><b>${rv.counts[i] || 0}</b><span style="height:${((rv.counts[i] || 0) / max) * 100}%;background:var(--qz-${"abcd"[i]});animation-delay:${0.1 * i}s;${rv.answer === i ? "" : "opacity:.45"}"></span><strong>${LET[i]}${rv.answer === i ? " ✓" : ""}</strong></div>`).join("")}</div>
        ${rv.explain ? `<div class="qzh-explain qz-rise"><b>해설</b> ${esc(rv.explain)}</div>` : ""}
      </div>
      ${tiles(q, rv)}
      <div class="qzh-foot"><button class="btn btn--primary btn--lg" data-board>🏆 순위 보기</button></div>
    </div>`;
  }
  function board(st) {
    const top = st.top || [];
    const last = st.current + 1 >= st.total;
    return `<div class="qzh-board">
      <h2 class="qz-pop">🏆 현재 순위</h2>
      <ol class="qzh-rank">${top.map((p, i) => `<li class="qz-rise" style="animation-delay:${0.1 * i}s"><span class="qzh-rank__no">${i + 1}</span><span>${esc(p.name)}</span><span class="qzh-rank__score">${p.score.toLocaleString()}</span></li>`).join("") || '<li>아직 점수가 없습니다</li>'}</ol>
      <div class="qzh-foot" style="width:min(100%,820px)"><button class="btn btn--ghost" data-end>여기서 끝내기</button><button class="btn btn--primary btn--lg" data-next>${last ? "🎉 최종 결과" : "다음 문항 ▶"}</button></div>
    </div>`;
  }
  function finale(st) {
    const top = st.top || [];
    const pod = (r) => { const p = top[r - 1]; return p ? `<div class="qzh-pod qzh-pod--${r}"><div class="qzh-pod__name">${r === 1 ? "👑 " : ""}${esc(p.name)}</div><div class="qzh-pod__score">${p.score.toLocaleString()}점</div><div class="qzh-pod__block">${r}</div></div>` : `<div class="qzh-pod qzh-pod--${r}"></div>`; };
    return `<div class="qzh-board">
      <h2 class="qz-pop">🎉 최종 결과</h2>
      <div class="qzh-podium">${pod(2)}${pod(1)}${pod(3)}</div>
      ${top.length > 3 ? `<ol class="qzh-rank" start="4">${top.slice(3).map((p, i) => `<li class="qz-rise" style="animation-delay:${2.2 + 0.1 * i}s"><span class="qzh-rank__no">${i + 4}</span><span>${esc(p.name)}</span><span class="qzh-rank__score">${p.score.toLocaleString()}</span></li>`).join("")}</ol>` : ""}
      <div class="qzh-foot" style="width:min(100%,900px)"><a class="btn btn--ghost" href="admin.html">관리자 화면 (전체 결과·엑셀)</a></div>
    </div>`;
  }
  function confetti() {
    const box = document.createElement("div"); box.className = "qzh-confetti";
    const cs = ["#ec6fa3", "#8a5bd6", "#22a99a", "#e9a23b", "#c4a8f5"];
    box.innerHTML = Array.from({ length: 90 }, () => `<i style="left:${Math.random() * 100}%;background:${cs[Math.floor(Math.random() * cs.length)]};animation-duration:${2.5 + Math.random() * 2.5}s;animation-delay:${1 + Math.random() * 1.5}s"></i>`).join("");
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 8000);
  }

  root.addEventListener("click", async (e) => {
    const b = (s) => e.target.closest(s);
    if (b("[data-full]")) { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); return; }
    if (b("[data-board]")) { H.board = true; draw(); return; }
    if (b("[data-reveal]")) { H.autoRevealed = H.st.current; control("reveal"); return; }
    if (b("[data-next]")) {
      if (H.st.status === "lobby" && !H.st.players && !confirm("아직 입장한 학생이 없습니다. 그래도 시작할까요?")) return;
      b("[data-next]").disabled = true; control("next"); return;
    }
    if (b("[data-end]")) { if (confirm("퀴즈를 끝낼까요? 학생들에게 최종 결과가 표시됩니다.")) control("end"); }
  });
  // 키보드: → 또는 Space 로 다음 단계
  document.addEventListener("keydown", (e) => {
    if (!H.st || e.target.closest("input, textarea")) return;
    if (e.key !== "ArrowRight" && e.key !== " ") return;
    e.preventDefault();
    const btn = $("[data-next]:not(:disabled), [data-board], [data-reveal]", root);
    if (btn) btn.click();
  });

  App.on("auth", () => start());
  App.ready.then(start).catch(start);
})();
