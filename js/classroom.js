/* 내 강의실 (과목별)
 * 로그인한 수강생 중 이 과목의 수강이 승인된 사람만 출석·과제 제출을 할 수 있고,
 * 본인의 출석·제출 기록만 볼 수 있습니다(서버 접근 규칙으로도 막혀 있음). */
(function () {
  "use strict";
  const { $, $$, esc, now, sameDay, hm, fmtDate, fmtFull, fmtDT, course, on, Store, dueHTML, toast, goTo, fmtSize, busy, Rules } = App;
  const root = $("#classroomApp");
  if (!root) return;
  let tab = "notice";
  let selectedAid = null;
  const openNotices = new Set();
  let pendingFile = null;
  let notices = [];
  let renderToken = 0;

  const readKey = (c, u) => `read:${c.id}:${u.id}`;

  function attStatus(s, rec) {
    if (s.cancelled) return { t: "휴강", cls: "gray" };
    if (rec) return { t: rec.status || "출석", cls: { 출석: "ok", 지각: "warn", 결석: "bad", 공결: "purple" }[rec.status || "출석"] || "ok" };
    const t = now();
    if (t > s.end) return { t: "결석", cls: "bad" };
    if (t >= s.start) return { t: "진행 중", cls: "pink" };
    return { t: "예정", cls: "light" };
  }

  function summary(c, u) {
    const att = App.my.att;
    const held = c.sessions.filter((s) => !s.cancelled && s.start <= now());
    const attended = held.filter((s) => att[s.key] && att[s.key].status !== "결석").length;
    const read = Store.get(readKey(c, u), []);
    return {
      held: held.length, attended, rate: held.length ? Math.round((attended / held.length) * 100) : null,
      submitted: c.assignments.filter((a) => App.my.subs[a.id]).length,
      unread: notices.filter((n) => !read.includes(n.id)).length,
    };
  }

  /* ---------- 공지 ---------- */
  function noticeHTML(c, u) {
    const read = Store.get(readKey(c, u), []);
    if (!notices.length) return '<p class="empty">등록된 공지가 없습니다.</p>';
    return `<div class="notice-tools"><button class="link-btn" data-act="readAll">모두 읽음으로 표시</button></div>
      <ul class="notice-list">${notices.map((n) => {
        const unread = !read.includes(n.id), open = openNotices.has(n.id);
        return `<li class="notice ${open ? "is-open" : ""} ${unread ? "is-unread" : ""}">
          <button class="notice__head" data-notice="${esc(n.id)}" aria-expanded="${open}">
            ${n.pinned ? '<span class="pill pill--purple">고정</span>' : ""}
            <span class="notice__title">${esc(n.title)}</span>
            ${unread ? '<span class="pill pill--hot">NEW</span>' : ""}
            <span class="notice__date">${esc(n.date || "")}</span>
          </button>
          <div class="notice__body"><div><p>${esc(n.body)}</p></div></div>
        </li>`;
      }).join("")}</ul>`;
  }

  /* ---------- 출석 ---------- */
  function attendanceHTML(c) {
    const t = now(), att = App.my.att, A = c.attendance;
    const today = c.sessions.filter((s) => sameDay(s.date, t));
    let box;
    if (!today.length) {
      const next = c.sessions.find((s) => !s.cancelled && s.start > t);
      box = `<div class="att-today att-today--none"><div class="att-today__icon">🌙</div><div>
        <b>오늘은 수업이 없습니다.</b>
        <p class="muted">${next ? `다음 수업: ${fmtFull(next.date)} ${hm(next.start)} · ${next.week}주차 「${esc(next.title)}」` : "남은 수업이 없습니다."}</p></div></div>`;
    } else {
      box = today.map((s) => {
        const rec = att[s.key];
        const openAt = new Date(s.start.getTime() - A.openBeforeMin * 60000);
        let inner;
        if (s.cancelled) inner = `<b>오늘 수업은 휴강입니다.</b><p class="muted">${esc(s.cancelled)}</p>`;
        else if (rec) inner = `<b>✅ ${esc(rec.status || "출석")} 처리되었습니다.</b><p class="muted">체크 시각 ${hm(new Date(rec.at))}</p>`;
        else if (t < openAt) inner = `<b>출석 체크는 ${hm(openAt)}부터 가능합니다.</b><p class="muted">수업 ${hm(s.start)}~${hm(s.end)} · ${esc(s.location)}</p>`;
        else if (t > s.end) inner = `<b>출석 체크 시간이 지났습니다.</b><p class="muted">수업은 ${hm(s.end)}에 끝났습니다.</p>`;
        else inner = `<b>${s.week}주차 수업 출석 체크</b>
          <p class="muted">${hm(s.start)}~${hm(s.end)} · ${esc(s.location)} · 시작 ${A.lateAfterMin}분 후부터 지각</p>
          <form class="att-form" data-session="${s.key}" novalidate>
            ${A.requireCode ? `<label class="sr-only" for="attCode">출석 코드</label><input id="attCode" name="code" autocomplete="off" placeholder="출석 코드 입력" maxlength="20" />` : ""}
            <button class="btn btn--primary" type="submit">출석 체크</button>
          </form>`;
        return `<div class="att-today"><div class="att-today__icon">${rec ? "🌸" : "🕑"}</div><div>${inner}</div></div>`;
      }).join("");
    }
    const rows = c.sessions.map((s) => {
      const st = attStatus(s, att[s.key]);
      return `<tr class="${sameDay(s.date, t) ? "is-today" : ""}"><td>${s.week}주차</td><td>${fmtDate(s.date)} ${hm(s.start)}</td>
        <td><span class="pill pill--${st.cls}">${st.t}</span>${att[s.key] && att[s.key].at ? ` <small class="muted">${hm(new Date(att[s.key].at))}</small>` : ""}</td></tr>`;
    }).join("");
    return `${box}<div class="table-wrap"><table class="att-table"><thead><tr><th>주차</th><th>수업 일시</th><th>출석 상태</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  /* ---------- 과제 ---------- */
  const extOk = (a, name) => !a.accept || a.accept.split(",").map((x) => x.trim().toLowerCase()).includes("." + String(name).split(".").pop().toLowerCase());

  function assignHTML(c) {
    if (!c.assignments.length) return '<p class="empty">등록된 과제가 없습니다.</p>';
    const subs = App.my.subs;
    if (!selectedAid || !c.assignments.some((a) => a.id === selectedAid)) {
      const next = c.assignments.find((a) => !subs[a.id] && !App.remaining(a.dueDate).past);
      selectedAid = (next || c.assignments[0]).id;
    }
    const a = c.assignments.find((x) => x.id === selectedAid);
    const sub = subs[a.id];
    const r = App.remaining(a.dueDate);
    const blocked = r.past && !a.allowLate;
    const reqCount = a.checklist.filter((x) => x.required).length;
    const checked = new Set(sub ? sub.checks || [] : []);
    const list = c.assignments.map((x) => {
      const s = subs[x.id], rr = App.remaining(x.dueDate);
      const st = s ? '<span class="pill pill--ok">제출</span>' : rr.past ? '<span class="pill pill--gray">마감</span>' : `<span class="pill ${rr.urgent ? "pill--hot" : "pill--pink"}">${rr.dday}</span>`;
      return `<button class="assign-item ${x.id === a.id ? "is-active" : ""}" data-aid="${esc(x.id)}">
        <span class="assign-item__week">${x.week}주차</span><span class="assign-item__title">${esc(x.title)}</span>
        <span class="assign-item__due">~ ${fmtDT(x.dueDate)}</span>${st}</button>`;
    }).join("");
    return `<div class="assign-layout">
      <div class="assign-items" role="list">${list}</div>
      <div class="assign-detail">
        <div class="assign-detail__head">
          <span class="pill pill--purple">${a.week}주차 과제</span>
          <h4>${esc(a.title)}</h4>
          <p>${esc(a.desc || "")}</p>
          <dl class="assign-card__meta">
            <div><dt>마감</dt><dd>${fmtFull(a.dueDate)} ${hm(a.dueDate)}</dd></div>
            <div><dt>남은 시간</dt><dd>${dueHTML(a.dueDate)}</dd></div>
            <div><dt>제출 형식</dt><dd>${esc(a.accept || "제한 없음")} · 최대 ${a.maxSizeMB}MB</dd></div>
          </dl>
        </div>
        ${sub ? `<div class="sub-done">✅ <div><b>제출 완료${sub.late ? " (지각 제출)" : ""}</b><span>${esc(sub.file_name)} · ${fmtSize(sub.size)} · ${fmtDT(new Date(sub.at))}${sub.count > 1 ? ` · ${sub.count}번째 제출` : ""}</span>
          <button class="link-btn" data-file="${esc(sub.file_path)}">내 제출 파일 열기</button>
          ${!blocked ? '<small class="muted">마감 전까지 다시 제출하면 기존 제출물이 대체됩니다.</small>' : ""}</div></div>` : ""}
        ${blocked ? `<div class="sub-blocked">🔒 마감되어 ${sub ? "더 이상 수정할 수 없습니다." : "제출할 수 없습니다."}</div>` : `
        <form class="submit-form" id="submitForm" novalidate>
          ${a.checklist.length ? `<fieldset class="checklist">
            <legend>자가 점검 <small>필수 ${reqCount}개를 모두 확인해야 제출할 수 있습니다.</small></legend>
            ${a.checklist.map((it, i) => `<label class="check ${it.required ? "is-req" : ""}">
              <input type="checkbox" name="chk" value="${i}" ${it.required ? "data-req" : ""} ${checked.has(i) ? "checked" : ""} />
              <span>${esc(it.text)}</span>${it.required ? '<span class="pill pill--hot">필수</span>' : '<span class="pill pill--light">선택</span>'}</label>`).join("")}
            <div class="chk-progress"><span id="chkBar"></span></div>
          </fieldset>` : ""}
          <label class="dropzone" id="dropzone">
            <input type="file" id="fileInput" ${a.accept ? `accept="${esc(a.accept)}"` : ""} />
            <span class="dropzone__icon">📎</span>
            <span class="dropzone__text" id="fileText">파일을 끌어다 놓거나 눌러서 선택하세요</span>
            <small class="muted">${esc(a.accept || "모든 형식")} · 최대 ${a.maxSizeMB}MB</small>
          </label>
          <p class="submit-hint" id="submitHint" aria-live="polite"></p>
          <button class="btn btn--primary" type="submit" id="submitBtn" disabled>${sub ? "다시 제출하기" : "제출하기"}</button>
        </form>`}
      </div>
    </div>`;
  }

  function bindSubmit(c, u) {
    const form = $("#submitForm", root);
    if (!form) return;
    const a = c.assignments.find((x) => x.id === selectedAid);
    const input = $("#fileInput", form), btn = $("#submitBtn", form), hint = $("#submitHint", form), text = $("#fileText", form);
    const setFile = (f) => { pendingFile = f || null; text.textContent = f ? `${f.name} (${fmtSize(f.size)})` : "파일을 끌어다 놓거나 눌러서 선택하세요"; $("#dropzone", form).classList.toggle("has-file", !!f); update(); };
    const checks = () => $$("input[name=chk]:checked", form).map((x) => +x.value);
    function problems() {
      const p = [];
      const miss = $$("input[data-req]", form).filter((x) => !x.checked).length;
      if (miss) p.push(`자가 점검 필수 항목 ${miss}개를 확인해 주세요.`);
      if (!pendingFile) p.push("제출할 파일을 선택해 주세요.");
      else {
        if (!extOk(a, pendingFile.name)) p.push(`허용되지 않는 파일 형식입니다. (${a.accept})`);
        if (pendingFile.size > a.maxSizeMB * 1048576) p.push(`파일이 ${a.maxSizeMB}MB를 넘습니다.`);
        if (pendingFile.size === 0) p.push("빈 파일은 제출할 수 없습니다.");
      }
      return p;
    }
    function update() {
      const req = $$("input[data-req]", form);
      const bar = $("#chkBar", form);
      if (bar) { const done = req.filter((x) => x.checked).length; bar.style.width = (req.length ? (done / req.length) * 100 : 100) + "%"; bar.parentElement.dataset.label = `필수 ${done}/${req.length}`; }
      const p = problems();
      btn.disabled = p.length > 0;
      hint.innerHTML = p.length ? p.map((x) => `<span>• ${esc(x)}</span>`).join("") : '<span class="ok">모든 필수 기준을 충족했습니다. 제출할 수 있어요!</span>';
    }
    form.addEventListener("change", (e) => { if (e.target === input) setFile(input.files[0]); else update(); });
    const dz = $("#dropzone", form);
    ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("is-drag"); }));
    ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("is-drag"); }));
    dz.addEventListener("drop", (e) => { if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const p = problems();
      if (p.length) { toast(p[0], "error"); return; }
      const err = Rules.submitError(a, checks(), now());
      if (err) { toast(err, "error"); return; }
      const file = pendingFile;
      const ext = (file.name.match(/\.[a-z0-9]+$/i) || [""])[0].toLowerCase();
      const path = `${c.id}/${u.id}/${a.id}/${Date.now()}${ext}`; // 파일 경로: 과목/수강생/과제 (저장소 권한 규칙과 일치)
      await busy(btn, async () => {
        await App.db.upload(path, file);
        await App.db.rpc("submit_assignment", { course_id: c.id, assignment_id: a.id, file_path: path, file_name: file.name, size: file.size, mime: file.type || "", checks: checks() });
        pendingFile = null;
        toast(`「${a.title}」 제출 완료!`, "success");
        await App.loadMine();
      }).catch(() => {});
    });
    if (pendingFile) setFile(pendingFile); else update();
  }

  /* ---------- 내 제출 내역 ---------- */
  async function historyHTML(c, u) {
    const subs = c.assignments.filter((a) => App.my.subs[a.id]).map((a) => ({ a, s: App.my.subs[a.id] }));
    const writings = await App.db.select("writings", { course_id: c.id, user_id: u.id }, { order: "-created_at" }).catch(() => []);
    return `<h4 class="mini-title">📝 과제 제출 (${subs.length}/${c.assignments.length})</h4>
      ${subs.length ? `<div class="table-wrap"><table class="att-table"><thead><tr><th>과제</th><th>파일</th><th>제출 시각</th><th>상태</th></tr></thead><tbody>
        ${subs.map(({ a, s }) => `<tr><td>${a.week}주차 · ${esc(a.title)}</td><td><button class="link-btn" data-file="${esc(s.file_path)}">${esc(s.file_name)}</button> <small class="muted">${fmtSize(s.size)}</small></td>
          <td>${fmtDT(new Date(s.at))}${s.count > 1 ? ` <small class="muted">(${s.count}회)</small>` : ""}</td><td><span class="pill ${s.late ? "pill--warn" : "pill--ok"}">${s.late ? "지각 제출" : "정상 제출"}</span></td></tr>`).join("")}
      </tbody></table></div>` : '<p class="muted">아직 제출한 과제가 없습니다.</p>'}
      <h4 class="mini-title">✍️ 글쓰기 제출 (${writings.length})</h4>
      ${writings.length ? `<ul class="history-list">${writings.map((w) => `<li><b>${esc(w.title || "제목 없음")}</b> <small class="muted">${fmtDT(new Date(w.created_at))}</small> <a class="link-btn" href="#learning" data-learn="writing">AI 학습 지원에서 보기 →</a></li>`).join("")}</ul>` : '<p class="muted">글쓰기 제출 내역이 없습니다.</p>'}
      <p class="muted small">본인 기록만 표시됩니다. 다른 수강생의 기록은 볼 수 없습니다.</p>`;
  }

  /* ---------- 전체 ---------- */
  async function render() {
    const token = ++renderToken;
    const c = course();
    if (!c) { root.innerHTML = ""; return; }
    const u = App.auth.user();
    if (!u) {
      App.renderLogin(root, {
        title: "내 강의실 로그인", desc: `<b>${esc(c.name)}</b> 수강 신청에 사용한 학교 이메일로 로그인하세요.`,
        footer: '<p class="muted small">아직 신청하지 않았다면 <a href="#apply" class="text-link">수강 신청서</a>를 먼저 작성하세요.</p>',
      });
      return;
    }
    const en = App.my.cid === c.id ? App.my.enrollment : null;
    if (!en) {
      root.innerHTML = `<div class="class-login card"><div class="class-login__icon">🔒</div><h3>이 과목의 수강 권한이 없습니다</h3>
        <p class="muted">${esc(u.email)} 계정으로 「${esc(c.name)}」에 신청한 기록이 없습니다.<br/>수강 신청 후 승인되면 강의실을 이용할 수 있습니다.</p>
        <div class="apply-done__actions"><a class="btn btn--primary" href="#apply">수강 신청하기</a><button class="btn btn--ghost" data-act="logout">로그아웃</button></div></div>`;
      return;
    }
    notices = await App.db.select("notices", { course_id: c.id }).catch(() => []);
    notices.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.date).localeCompare(String(a.date)));
    if (token !== renderToken) return;
    const ok = en.status === "승인";
    if (!ok) tab = "notice";
    const s = summary(c, u);
    const panel = tab === "notice" ? noticeHTML(c, u) : tab === "attendance" ? attendanceHTML(c) : tab === "assign" ? assignHTML(c) : await historyHTML(c, u);
    if (token !== renderToken) return;
    root.innerHTML = `
      <div class="class-head card">
        <div class="class-head__user">
          <span class="avatar">${esc(en.name.slice(0, 1))}</span>
          <div><b>${esc(en.name)}</b> 님의 강의실<small>${esc(en.sid)} · ${esc(en.dept)} · ${esc(c.name)}</small></div>
          <button class="link-btn" data-act="logout">로그아웃</button>
        </div>
        <div class="class-stats">
          <div><span>출석률</span><b>${s.rate === null ? "-" : s.rate + "%"}</b><small>${s.attended}/${s.held}회</small></div>
          <div><span>과제 제출</span><b>${s.submitted}/${c.assignments.length}</b><small>개</small></div>
          <div><span>새 공지</span><b>${s.unread}</b><small>개</small></div>
        </div>
      </div>
      ${!ok ? `<div class="wait-banner">${en.status === "거절" ? "🙏 이번 학기 수강이 승인되지 않았습니다." : "⏳ 현재 <b>승인 대기</b> 상태입니다."} 수강이 확정되면 출석·과제 제출을 이용할 수 있습니다. 공지는 지금 확인할 수 있어요.</div>` : ""}
      <div class="tabs" role="tablist">
        ${[["notice", "📢 공지", s.unread], ["attendance", "✅ 출석 체크"], ["assign", "📝 과제 제출"], ["history", "🗂️ 내 제출 내역"]].map(([id, label, badge]) =>
          `<button role="tab" class="tab ${tab === id ? "is-active" : ""}" aria-selected="${tab === id}" data-tab="${id}" ${!ok && id !== "notice" ? "disabled" : ""}>${label}${badge ? ` <span class="tab__badge">${badge}</span>` : ""}</button>`).join("")}
      </div>
      <div class="tab-panel card" role="tabpanel">${panel}</div>
      ${App.isDemoTime ? `<p class="demo-note">🧪 테스트 시각 ${fmtDT(now())} 기준으로 표시 중</p>` : ""}`;
    if (tab === "assign" && ok) bindSubmit(c, u);
  }

  root.addEventListener("click", async (e) => {
    const c = course(), u = App.auth.user();
    const tb = e.target.closest("[data-tab]");
    if (tb) { tab = tb.dataset.tab; render(); return; }
    const ai = e.target.closest("[data-aid]");
    if (ai) { if (ai.dataset.aid !== selectedAid) pendingFile = null; selectedAid = ai.dataset.aid; render(); return; }
    const fl = e.target.closest("[data-file]");
    if (fl) { const url = await App.db.fileUrl(fl.dataset.file).catch((x) => toast(x.message, "error")); if (url) window.open(url, "_blank", "noopener"); else toast("파일을 찾을 수 없습니다. (데모 모드에서는 이 브라우저에서 올린 파일만 열 수 있습니다)", "error"); return; }
    const nt = e.target.closest("[data-notice]");
    if (nt && u) {
      const id = nt.dataset.notice;
      openNotices.has(id) ? openNotices.delete(id) : openNotices.add(id);
      const read = Store.get(readKey(c, u), []);
      if (!read.includes(id)) Store.set(readKey(c, u), [...read, id]);
      render();
      return;
    }
    const act = e.target.closest("[data-act]");
    if (!act) return;
    if (act.dataset.act === "logout") { await App.auth.signOut(); toast("로그아웃되었습니다."); }
    if (act.dataset.act === "readAll" && u) { Store.set(readKey(c, u), notices.map((n) => n.id)); render(); }
  });

  root.addEventListener("submit", async (e) => {
    const f = e.target.closest(".att-form");
    if (!f) return;
    e.preventDefault();
    const c = course();
    const code = f.code ? f.code.value.trim() : "";
    if (c.attendance.requireCode && !code) { toast("출석 코드를 입력해 주세요.", "error"); f.code.focus(); return; }
    try {
      const r = await busy(f.querySelector("button"), () => App.db.rpc("check_in", { course_id: c.id, session_key: f.dataset.session, code }));
      if (document.activeElement) document.activeElement.blur();
      toast(r.status === "지각" ? "지각으로 출석 처리되었습니다." : "출석 체크 완료! 🌸", "success");
      await App.loadMine();
    } catch (x) { if (f.code) f.code.select(); }
  });

  on("openAssignment", (aid) => {
    if (aid !== selectedAid) pendingFile = null;
    selectedAid = aid;
    tab = "assign";
    render();
    goTo("classroom");
    if (!App.auth.user()) toast("내 강의실에 로그인한 뒤 제출할 수 있습니다.");
    else if (!App.approved()) toast("수강이 승인된 과목에서만 과제를 제출할 수 있습니다.");
  });
  on("course", () => { selectedAid = null; pendingFile = null; openNotices.clear(); tab = "notice"; render(); });
  on("mine", () => { if (!(document.activeElement && document.activeElement.closest(".att-form, #submitForm"))) render(); });
  on("db", (e) => { if (e.table === "notices" && course() && (!e.course_id || e.course_id === course().id)) render(); });
  App.ready.then(() => {
    render();
    setInterval(() => { if (tab === "attendance" && !(document.activeElement && document.activeElement.closest(".att-form"))) render(); }, 60000);
  });
})();
