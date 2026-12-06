/* 대문 페이지 · 회원가입
 * 1) 성명·대학·학과·학번·휴대폰·이메일 입력 → 2) 이메일 인증 코드 확인(비밀번호 없음) → 3) 서버 함수 register_member 가 다시 검증해 저장
 * 가입한 회원 정보는 관리자 화면 「회원 관리」 명부에 바로 나타나고, 수강 신청서에 자동으로 채워집니다. */
(function () {
  "use strict";
  const { $, esc, toast, busy, on, Rules } = App;
  const C = window.SITE_CONFIG || {};
  const SU = C.signup || {};
  const root = $("#signupApp");
  if (!root) return;
  const FIELDS = ["name", "university", "dept", "sid", "phone", "email", "agree"];
  let draft = null;      // 인증 단계 동안만 메모리에 보관 (저장하지 않음)
  let stage = "form";    // form | verify
  let editing = false;

  $("#signupBenefits").innerHTML = (SU.benefits || []).map((b) =>
    `<li class="card"><span class="signup__icon">${esc(b.icon || "")}</span><div><b>${esc(b.title)}</b><p>${esc(b.text)}</p></div></li>`).join("");

  async function loadMember() {
    const u = App.auth && App.auth.user();
    App.myMember = null;
    if (u) {
      try { App.myMember = (await App.db.select("members", { user_id: u.id }))[0] || null; } catch (e) { App.myMember = null; }
    }
    const nb = $("#navSignup");
    if (nb) nb.textContent = App.myMember ? "내 정보" : "회원가입";
    App.emit("member", App.myMember);
  }

  const field = (name, label, input, hint = "") => `
    <div class="field" data-field="${name}">
      <label for="su-${name}">${label} <span class="req" aria-hidden="true">*</span></label>
      ${input}
      ${hint ? `<p class="field__hint">${hint}</p>` : ""}
      <p class="field__error" id="su-${name}-err" role="alert"></p>
    </div>`;

  function render() {
    const u = App.auth && App.auth.user();
    const m = App.myMember;
    if (m && !editing) {
      root.innerHTML = `<div class="signup__card card apply-done">
        <div class="apply-done__icon">🌸</div>
        <h4>${esc(m.name)} 님, 회원가입이 완료되었습니다</h4>
        <dl class="signup__info">
          <dt>대학·학과</dt><dd>${esc(m.university)} ${esc(m.dept)}</dd>
          <dt>학번</dt><dd>${esc(m.sid)}</dd>
          <dt>휴대폰</dt><dd>${esc(m.phone)}</dd>
          <dt>이메일</dt><dd>${esc(m.email)}</dd>
        </dl>
        <div class="apply-done__actions">
          <a class="btn btn--primary" href="#apply">수강 신청하기 →</a>
          <button class="btn btn--ghost" type="button" data-su-edit>정보 수정</button>
        </div></div>`;
      return;
    }
    if (stage === "verify" && draft && !u) {
      root.innerHTML = `<div class="signup__card" id="signupLogin"></div>`;
      App.renderLogin($("#signupLogin", root), {
        email: draft.email, icon: "📧", title: "이메일 인증 후 가입이 완료됩니다",
        desc: "본인 확인을 위해 입력한 이메일로 받은 6자리 인증 코드를 입력해 주세요.",
        footer: '<button class="link-btn" type="button" data-su-back>← 입력 내용 고치기</button>',
        onDone: () => submit(),
      });
      return;
    }
    const v = draft || (m ? Object.assign({}, m, { agree: true }) : { university: (C.site || {}).university || "" });
    root.innerHTML = `<form class="signup__card card" id="signupForm" novalidate>
      <h3 class="signup__title">${m ? "회원 정보 수정" : "회원가입 신청서"}</h3>
      <div class="form-grid">
        ${field("name", "성명", `<input id="su-name" name="name" autocomplete="name" placeholder="홍길동" value="${esc(v.name || "")}" />`)}
        ${field("university", "대학", `<input id="su-university" name="university" autocomplete="organization" placeholder="고려대학교" value="${esc(v.university || "")}" />`)}
        ${field("dept", "학과", `<input id="su-dept" name="dept" placeholder="영어교육학과" value="${esc(v.dept || "")}" />`)}
        ${field("sid", "학번", `<input id="su-sid" name="sid" inputmode="numeric" placeholder="2027123456" value="${esc(v.sid || "")}" />`)}
        ${field("phone", "휴대폰 번호", `<input id="su-phone" name="phone" type="tel" autocomplete="tel" placeholder="010-1234-5678" value="${esc(v.phone || "")}" />`)}
        ${field("email", "이메일", `<input id="su-email" name="email" type="email" autocomplete="email" placeholder="id@korea.ac.kr" value="${esc(u ? u.email : v.email || "")}" ${u ? "readonly" : ""} />`, u ? "로그인한 이메일로 가입합니다." : "가입 시 이 주소로 인증 코드를 보냅니다.")}
      </div>
      <div class="field field--check" data-field="agree">
        <label class="check"><input id="su-agree" name="agree" type="checkbox" ${v.agree ? "checked" : ""} /><span>${esc(SU.privacy || "[필수] 개인정보 수집·이용에 동의합니다.")}</span></label>
        <p class="field__error" id="su-agree-err" role="alert"></p>
      </div>
      <div class="apply__submit">
        <p class="field__hint"><span class="req">*</span> 표시는 필수 항목입니다. 비밀번호는 만들지 않습니다.</p>
        <div class="apply-done__actions">
          ${m ? '<button class="btn btn--ghost" type="button" data-su-cancel>취소</button>' : ""}
          <button class="btn btn--primary" type="submit">${m ? "수정 저장" : u ? "가입하기" : "이메일 인증하고 가입하기"}</button>
        </div>
      </div>
    </form>`;
    bindForm();
  }

  function bindForm() {
    const form = $("#signupForm", root);
    let tried = false;
    const values = () => { const v = {}; FIELDS.forEach((n) => (v[n] = n === "agree" ? form.agree.checked : String(form[n].value || "").trim())); return v; };
    const show = (errs, only) => FIELDS.forEach((n) => {
      if (only && n !== only) return;
      const box = $(`[data-field="${n}"]`, form), msg = errs[n] || "";
      box.classList.toggle("has-error", !!msg);
      box.classList.toggle("is-valid", !msg && !!values()[n]);
      $(".field__error", box).textContent = msg;
      form[n].setAttribute("aria-invalid", !!msg);
      form[n].setAttribute("aria-describedby", `su-${n}-err`);
    });
    form.addEventListener("input", (e) => { if (tried && e.target.name) show(Rules.memberErrors(values()), e.target.name); });
    form.addEventListener("change", (e) => { if (e.target.name === "agree" && tried) show(Rules.memberErrors(values()), "agree"); });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      tried = true;
      const v = values();
      const errs = Rules.memberErrors(v);
      show(errs);
      const first = FIELDS.find((n) => errs[n]);
      if (first) { form[first].focus(); toast("입력 내용을 확인해 주세요.", "error"); return; }
      draft = v;
      if (App.auth.user()) { await submit(form.querySelector("[type=submit]")); return; }
      stage = "verify";
      render();
    });
  }

  async function submit(btn) {
    const u = App.auth.user();
    if (!u || !draft) return;
    if (draft.email && draft.email.toLowerCase() !== u.email.toLowerCase()) {
      toast("인증한 이메일과 입력한 이메일이 다릅니다. 로그인한 이메일로 가입합니다.", "info");
    }
    const was = !!App.myMember;
    const args = { name: draft.name, university: draft.university, dept: draft.dept, sid: draft.sid, phone: draft.phone };
    await busy(btn || null, () => App.db.rpc("register_member", args))
      .then(async () => {
        draft = null; stage = "form"; editing = false;
        await loadMember();
        toast(was ? "회원 정보를 수정했습니다." : "회원가입이 완료되었습니다. 환영합니다!", "success");
        render();
      })
      .catch(() => { stage = "form"; render(); });
  }

  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-su-edit]")) { editing = true; render(); }
    else if (e.target.closest("[data-su-cancel]")) { editing = false; draft = null; render(); }
    else if (e.target.closest("[data-su-back]")) { stage = "form"; render(); }
  });

  const refresh = async () => { await loadMember(); if (!App.auth.user()) editing = false; render(); };
  on("auth", refresh);
  on("db", (d) => { if (d && d.table === "members") loadMember().then(render); });
  App.ready.then(refresh).catch(refresh);
})();
