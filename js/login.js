/* 이메일 인증 코드 로그인 상자 (수강생·관리자 공통)
 * 운영 모드: Supabase가 메일로 6자리 코드를 보냅니다. 비밀번호는 쓰지 않습니다.
 * 데모 모드: 코드를 화면에 표시합니다(메일 발송 없음). */
(function () {
  "use strict";
  const { esc, toast, busy } = App;

  App.renderLogin = function (root, opts = {}) {
    let email = opts.email || "";
    let step = 1;
    let demoCode = "";
    const draw = () => {
      root.innerHTML = `<div class="class-login card">
        <div class="class-login__icon">${opts.icon || "🔐"}</div>
        <h3>${esc(opts.title || "로그인")}</h3>
        <p class="muted">${opts.desc || "학교 이메일로 받은 인증 코드로 로그인합니다."}</p>
        ${step === 1 ? `
        <form class="login-form" data-step="1" novalidate>
          <div class="field"><label for="lg-email">이메일</label>
            <input id="lg-email" name="email" type="email" autocomplete="email" placeholder="id@korea.ac.kr" value="${esc(email)}" required /></div>
          <p class="field__error" role="alert"></p>
          <button class="btn btn--primary" type="submit">인증 코드 받기</button>
        </form>` : `
        <form class="login-form" data-step="2" novalidate>
          <p class="login-sent">📧 <b>${esc(email)}</b>(으)로 인증 코드를 보냈습니다.</p>
          ${demoCode ? `<p class="demo-code">🧪 데모 모드 인증 코드: <b>${demoCode}</b></p>` : ""}
          <div class="field"><label for="lg-code">인증 코드 6자리</label>
            <input id="lg-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" required /></div>
          <p class="field__error" role="alert"></p>
          <button class="btn btn--primary" type="submit">확인</button>
          <button class="link-btn" type="button" data-back>이메일 다시 입력</button>
        </form>`}
        ${opts.footer || ""}
      </div>`;
      const f = root.querySelector("form");
      const err = root.querySelector(".field__error");
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        err.textContent = "";
        const btn = f.querySelector("button[type=submit]");
        try {
          if (step === 1) {
            email = f.email.value.trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = "올바른 이메일을 입력해 주세요."; return; }
            const r = await busy(btn, () => App.auth.sendCode(email));
            demoCode = r && r.demoCode ? r.demoCode : "";
            step = 2; draw();
            root.querySelector("#lg-code").focus();
          } else {
            const u = await busy(btn, () => App.auth.verify(email, f.code.value));
            toast(`${u.email} 로그인되었습니다.`, "success");
            if (opts.onDone) opts.onDone(u);
          }
        } catch (x) { err.textContent = x.message; }
      });
      const back = root.querySelector("[data-back]");
      if (back) back.addEventListener("click", () => { step = 1; draw(); });
    };
    draw();
  };
})();
