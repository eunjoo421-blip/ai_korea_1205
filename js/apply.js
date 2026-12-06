/* 과목별 수강 신청서
 * 필수 항목을 화면에서 먼저 검증하고, 저장은 서버 함수(apply_course)가 다시 검증합니다.
 * 신청자는 이메일 인증으로 로그인한 뒤 신청하며, 수강 권한은 교수자 승인(또는 자동 승인 설정)으로 부여됩니다. */
(function () {
  "use strict";
  const { $, esc, now, fmtFull, hm, course, on, toast, goTo, busy, Rules } = App;
  const root = $("#applyApp");
  if (!root) return;
  const GRADES = ["1학년", "2학년", "3학년", "4학년", "대학원", "기타"];
  const FIELDS = ["name", "sid", "university", "dept", "grade", "email", "phone", "motive", "agree"];
  let draft = null; // 인증 단계에서 입력값 보관
  let stage = "form"; // form | verify | done

  const field = (name, label, input, hint = "") => `
    <div class="field" data-field="${name}">
      <label for="ap-${name}">${label} <span class="req" aria-hidden="true">*</span></label>
      ${input}
      ${hint ? `<p class="field__hint">${hint}</p>` : ""}
      <p class="field__error" id="ap-${name}-err" role="alert"></p>
    </div>`;

  async function headHTML(c) {
    const ap = c.application;
    const deadline = ap.deadline ? App.parseDate(ap.deadline) : null;
    const cap = +ap.capacity || 0;
    return `<div class="apply__head">
        <div>
          <span class="badge badge--sm">수강 신청서</span>
          <h3>${esc(c.name)}</h3>
          <p class="muted">${esc(c.term || "")} · 매주 ${c.dayText} ${c.timeText}${deadline ? ` · 신청 마감 ${fmtFull(deadline)} ${hm(deadline)}` : ""}</p>
        </div>
        <div class="capacity">
          <div class="capacity__row"><span>모집 정원</span><b>${cap ? cap + "명" : "제한 없음"}</b></div>
          <p class="field__hint">${ap.autoApprove ? "정원 안에서는 신청 즉시 수강이 확정됩니다." : "교수자가 신청 내역을 확인한 뒤 수강을 승인합니다."}</p>
        </div>
      </div>`;
  }

  async function render() {
    const c = course();
    if (!c) { root.innerHTML = ""; return; }
    const u = App.auth.user();
    const head = await headHTML(c);
    const mine = App.my.cid === c.id ? App.my.enrollment : null;

    if (mine) {
      const st = { 승인: ["🌸", "수강이 확정되었습니다."], 대기: ["⏳", "신청이 접수되어 승인을 기다리고 있습니다."], 거절: ["🙏", "이번 학기 수강이 승인되지 않았습니다."] }[mine.status] || ["📄", mine.status];
      root.innerHTML = `<div class="apply card">${head}
        <div class="apply-done">
          <div class="apply-done__icon">${st[0]}</div>
          <h4>${st[1]}</h4>
          <p class="muted">${esc(mine.name)} 님(${esc(mine.sid)}) · ${esc(c.name)} · 신청일 ${esc(String(mine.created_at).slice(0, 10))}</p>
          <div class="apply-done__actions"><button class="btn btn--primary" data-act="enter">내 강의실로 →</button></div>
        </div></div>`;
      return;
    }
    const closed = Rules.applyClosed(c);
    if (closed) { root.innerHTML = `<div class="apply card">${head}<div class="apply-closed">🔒 ${esc(closed)}</div></div>`; return; }

    if (stage === "verify" && draft) {
      root.innerHTML = `<div class="apply card">${head}<div id="applyLogin"></div></div>`;
      App.renderLogin($("#applyLogin", root), {
        email: draft.email, icon: "📧", title: "이메일 인증 후 신청이 완료됩니다",
        desc: "본인 확인을 위해 입력한 이메일로 받은 인증 코드를 입력해 주세요.",
        onDone: () => submitDraft(),
      });
      return;
    }

    const ap = c.application;
    root.innerHTML = `<div class="apply card">${head}
      <form class="apply__form" id="applyForm" novalidate>
        <div class="form-grid">
          ${field("name", "이름", `<input id="ap-name" name="name" type="text" autocomplete="name" placeholder="홍길동" />`)}
          ${field("sid", "학번", `<input id="ap-sid" name="sid" type="text" inputmode="numeric" placeholder="2024123456" />`, esc(ap.studentIdHint || ""))}
          ${field("university", "대학", `<input id="ap-university" name="university" type="text" autocomplete="organization" value="${esc((App.C.site || {}).university || "")}" placeholder="고려대학교" />`)}
          ${field("dept", "소속 학과", `<input id="ap-dept" name="dept" type="text" placeholder="영어교육학과" />`)}
          ${field("grade", "학년", `<select id="ap-grade" name="grade"><option value="">선택하세요</option>${GRADES.map((g) => `<option>${g}</option>`).join("")}</select>`)}
          ${field("email", "이메일", `<input id="ap-email" name="email" type="email" autocomplete="email" placeholder="${ap.emailDomain ? "id@" + esc(ap.emailDomain) : "id@example.com"}" ${u ? `value="${esc(u.email)}" readonly` : ""} />`, u ? "로그인한 이메일로 신청합니다." : ap.emailDomain ? `학교 이메일(@${esc(ap.emailDomain)})만 가능합니다. 제출 시 이 주소로 인증 코드를 보냅니다.` : "제출 시 이 주소로 인증 코드를 보냅니다.")}
          ${field("phone", "연락처", `<input id="ap-phone" name="phone" type="tel" autocomplete="tel" placeholder="010-1234-5678" />`)}
        </div>
        ${field("motive", "수강 동기", `<textarea id="ap-motive" name="motive" rows="4" maxlength="500" placeholder="이 강의를 통해 배우고 싶은 점을 20자 이상 적어 주세요."></textarea>`, '<span id="motiveCount">0</span> / 500자')}
        <div class="field field--check" data-field="agree">
          <label class="check"><input id="ap-agree" name="agree" type="checkbox" />
            <span>[필수] 수강 관리를 위한 개인정보(이름·학번·대학·학과·학년·이메일·연락처) 수집·이용에 동의합니다. 정보는 학기 종료 후 파기됩니다.</span></label>
          <p class="field__error" id="ap-agree-err" role="alert"></p>
        </div>
        <div class="apply__submit">
          <p class="field__hint"><span class="req">*</span> 표시는 필수 항목입니다.</p>
          <button class="btn btn--primary" type="submit">${u ? "신청서 제출" : "이메일 인증하고 신청하기"}</button>
        </div>
      </form></div>`;
    bindForm(c);
  }

  function bindForm(c) {
    const form = $("#applyForm", root);
    if (draft) FIELDS.forEach((n) => { if (n === "agree") form.agree.checked = !!draft.agree; else if (!form[n].readOnly) form[n].value = draft[n] || ""; });
    else if (App.myMember) ["name", "sid", "university", "dept", "phone"].forEach((n) => { if (App.myMember[n]) form[n].value = App.myMember[n]; }); // 회원가입 정보 자동 입력
    let tried = false;
    const values = () => { const v = {}; FIELDS.forEach((n) => (v[n] = n === "agree" ? form.agree.checked : String(form[n].value || "").trim())); return v; };
    const show = (errs, only) => {
      FIELDS.forEach((n) => {
        if (only && n !== only) return;
        const box = $(`[data-field="${n}"]`, form), msg = errs[n] || "";
        box.classList.toggle("has-error", !!msg);
        box.classList.toggle("is-valid", !msg && !!values()[n]);
        $(".field__error", box).textContent = msg;
        form[n].setAttribute("aria-invalid", !!msg);
      });
    };
    FIELDS.forEach((n) => {
      form[n].addEventListener("blur", () => { if (values()[n] || tried) show(Rules.applyErrors(c, values()), n); });
      form[n].addEventListener(n === "agree" || n === "grade" ? "change" : "input", () => {
        if (n === "motive") $("#motiveCount", form).textContent = form.motive.value.trim().length;
        if (tried || $(`[data-field="${n}"]`, form).classList.contains("has-error")) show(Rules.applyErrors(c, values()), n);
      });
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      tried = true;
      const v = values();
      const errs = Rules.applyErrors(c, v);
      show(errs);
      const bad = FIELDS.filter((n) => errs[n]);
      if (bad.length) { form[bad[0]].focus(); toast(`필수 항목 ${bad.length}개를 확인해 주세요.`, "error"); return; }
      draft = v;
      const u = App.auth.user();
      if (u && u.email !== v.email.toLowerCase()) { toast("로그인한 이메일로만 신청할 수 있습니다.", "error"); return; }
      if (!u) { stage = "verify"; render(); return; }
      await busy(form.querySelector("button[type=submit]"), submitDraft).catch(() => {});
    });
  }

  async function submitDraft() {
    const c = course();
    try {
      const r = await App.db.rpc("apply_course", Object.assign({ course_id: c.id }, draft, { phone: draft.phone.replace(/-/g, "").replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3"), agree: undefined }));
      draft = null; stage = "form";
      toast(r.status === "승인" ? "수강 신청이 완료되어 수강이 확정되었습니다." : "수강 신청이 접수되었습니다. 승인을 기다려 주세요.", "success");
      await App.loadMine();
      $("#apply").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      toast(e.message, "error");
      stage = "form"; render();
    }
  }

  root.addEventListener("click", (e) => { if (e.target.closest("[data-act=enter]")) goTo("classroom"); });
  on("course", () => { draft = null; stage = "form"; render(); });
  on("mine", () => { if (stage !== "verify") render(); });
  on("member", () => { if (stage !== "verify" && !draft) render(); }); // 가입 직후 신청서에 회원 정보 채우기
  App.ready.then(render);
})();
