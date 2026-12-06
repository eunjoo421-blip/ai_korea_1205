/* 관리자 화면 · AI 페이지 생성
 * - API 연결: OpenAI·Anthropic 키를 입력하면 서버 함수(studio)로 보내 서버에만 저장합니다.
 *   이 화면은 키를 변수·localStorage 에 남기지 않고, 저장 직후 입력 칸을 비웁니다. 서버는 끝 4자리만 돌려줍니다.
 * - 이미지 스타일: 실사 / 일러스트 / 실사+일러스트 혼합, 혼합 비율, 그림체, 색감, 비율, 품질, 분위기 등
 * - 페이지 생성·관리: 생성(초안) → 미리보기 → 공개, 이미지 다시 생성, 삭제 */
(function () {
  "use strict";
  const { $, $$, esc, toast, busy, ymd, hm } = App;
  const SD = App.Studio;
  const db = () => App.db;
  const ST = { tab: "api", settings: null, status: null, sample: null, sel: null, box: null, fmt: "page", job: null };
  const TABS = [["api", "🔑 API 연결"], ["style", "🎨 이미지 스타일"], ["create", "✨ 페이지 생성"], ["pages", "📄 생성된 페이지"]];
  const stamp = (s) => { const d = new Date(s); return isNaN(d) ? "" : `${ymd(d)} ${hm(d)}`; };
  const isDemo = () => db().mode === "demo";
  const pageUrl = (slug) => new URL(`page.html?p=${encodeURIComponent(slug)}`, location.href).href;

  async function loadSettings() {
    const row = (await db().select("site_settings", { key: "studio" }))[0];
    ST.settings = SD.merge(row && row.data);
  }
  async function loadStatus() {
    try { ST.status = await db().studio({ action: "status" }); }
    catch (e) { ST.status = { error: e.message, openai: {}, anthropic: {} }; }
  }
  async function saveSettings(btn, msg) {
    await busy(btn, () => db().upsert("site_settings", { key: "studio", data: ST.settings, updated_at: new Date().toISOString() }, ["key"]))
      .then(() => toast(msg || "설정을 저장했습니다.", "success")).catch(() => {});
  }

  /* ---------- 1) API 연결 ---------- */
  function keyCard(provider, title, use, rule) {
    const s = (ST.status && ST.status[provider]) || {};
    const state = s.set
      ? `<span class="pill pill--ok">등록됨</span> <code>••••${esc(s.last4)}</code> <small class="muted">${esc(stamp(s.updated_at))}</small>`
      : s.env ? '<span class="pill pill--ok">서버 비밀 값 사용 중</span> <small class="muted">ANTHROPIC_API_KEY</small>' : '<span class="pill pill--gray">미등록</span>';
    return `<div class="st-key card">
      <div class="st-key__head"><h4>${title}</h4><div>${state}</div></div>
      <p class="muted small">${use}</p>
      <form class="st-key__form" data-st-keyform="${provider}" autocomplete="off">
        <input type="password" name="k" placeholder="${rule}" autocomplete="new-password" spellcheck="false" ${isDemo() ? "disabled" : ""} aria-label="${title} API 키" />
        <button class="btn btn--primary btn--sm" type="submit" ${isDemo() ? "disabled" : ""}>${s.set ? "키 교체" : "서버에 저장"}</button>
        ${s.set || s.env ? `<button class="btn btn--ghost btn--sm" type="button" data-st-test="${provider}" ${isDemo() ? "disabled" : ""}>연결 확인</button>` : ""}
        ${s.set ? `<button class="btn btn--ghost btn--sm danger" type="button" data-st-delkey="${provider}">삭제</button>` : ""}
      </form>
    </div>`;
  }
  function apiView() {
    const S = ST.settings;
    return `${isDemo() ? `<div class="warn-box"><p><b>데모 모드</b>에서는 API 키를 받지 않습니다. 키가 브라우저에 남지 않도록 운영 모드(Supabase 연결)에서만 서버에 저장됩니다.</p><p>대신 「페이지 생성」은 브라우저 안의 <b>견본 생성기</b>로 동작해 화면 흐름을 미리 확인할 수 있습니다.</p></div>` : ""}
      ${ST.status && ST.status.error ? `<div class="warn-box"><p>서버 함수(studio)에 연결하지 못했습니다: ${esc(ST.status.error)}</p><p>배포 안내서의 「AI 페이지 생성 설정」대로 함수를 배포했는지 확인해 주세요.</p></div>` : ""}
      <div class="ok-box">🔒 입력한 키는 이 화면에 저장되지 않고 서버로만 전송됩니다. 서버는 키를 브라우저가 읽을 수 없는 곳에 보관하고, 화면에는 끝 4자리만 표시합니다.</div>
      <div class="st-keys">
        ${keyCard("openai", "OpenAI API", "이미지 생성(필수)과, 아래에서 선택하면 페이지 글 생성에 사용합니다.", "sk-로 시작하는 키")}
        ${keyCard("anthropic", "Anthropic (Claude) API", "페이지 글 생성에 사용합니다. 서버 비밀 값 ANTHROPIC_API_KEY 가 있으면 등록하지 않아도 됩니다.", "sk-ant-로 시작하는 키")}
      </div>
      <h4 class="mini-title">생성 모델</h4>
      <div class="form-grid">
        <div class="field"><label>페이지 글을 쓸 AI</label>
          <div class="st-seg">${[["anthropic", "Claude (Anthropic)"], ["openai", "OpenAI"]].map(([v, l]) => `<label class="check"><input type="radio" name="stProvider" value="${v}" ${S.textProvider === v ? "checked" : ""} data-st-set="textProvider" /><span>${l}</span></label>`).join("")}</div></div>
        <div class="field"><label>이미지 모델 (OpenAI)</label><input data-st-set="imageModel" value="${esc(S.imageModel)}" /><p class="field__hint">예: gpt-image-1</p></div>
        <div class="field"><label>Claude 모델</label><input data-st-set="textModel.anthropic" value="${esc(S.textModel.anthropic)}" /></div>
        <div class="field"><label>OpenAI 글 모델</label><input data-st-set="textModel.openai" value="${esc(S.textModel.openai)}" /><p class="field__hint">계정에서 쓸 수 있는 모델 이름을 입력합니다.</p></div>
      </div>
      <div class="apply-done__actions st-actions"><button class="btn btn--primary btn--sm" data-st-save>모델 설정 저장</button></div>`;
  }

  /* ---------- 2) 이미지 스타일 ---------- */
  function styleView() {
    const st = ST.settings.imageStyle;
    const showIl = st.preset !== "photo";
    const subject = "Graduate students and an instructor using AI tools in an English teaching methods class";
    return `<p class="muted">여기서 정한 스타일은 페이지 대표 이미지를 만들 때 서버가 프롬프트로 조립해 사용합니다. 현재: <b id="stStyleLabel">${esc(SD.styleLabel(st))}</b></p>
      <h4 class="mini-title">기본 스타일</h4>
      <div class="st-presets" role="radiogroup" aria-label="기본 스타일">${SD.PRESETS.map((p) => `<label class="st-preset ${st.preset === p.id ? "is-on" : ""}">
        <input type="radio" name="stPreset" value="${p.id}" ${st.preset === p.id ? "checked" : ""} data-st-style="preset" />
        <span class="st-preset__thumb"><img src="${SD.sampleImage(Object.assign({}, st, { preset: p.id, ratio: "1536x1024" }), 4242)}" alt="" /></span>
        <b>${p.icon} ${esc(p.label)}</b><small>${esc(p.desc)}</small></label>`).join("")}</div>
      ${st.preset === "mixed" ? `<div class="field st-ratio"><label>실사 : 일러스트 비율 — <b id="stRatioOut">실사 ${st.photoRatio}% · 일러스트 ${100 - st.photoRatio}%</b></label>
        <input type="range" min="10" max="90" step="10" value="${st.photoRatio}" data-st-style="photoRatio" aria-label="실사 비율" /></div>` : ""}
      ${showIl ? `<div class="field"><label>일러스트 그림체</label><div class="st-chips">${SD.ILLUST_STYLES.map((x) => `<label class="st-chip ${st.illustStyle === x.id ? "is-on" : ""}"><input type="radio" name="stIl" value="${x.id}" ${st.illustStyle === x.id ? "checked" : ""} data-st-style="illustStyle" />${esc(x.label)}</label>`).join("")}</div></div>` : ""}
      <div class="field"><label>색감</label><div class="st-chips">${SD.PALETTES.map((x) => `<label class="st-chip ${st.palette === x.id ? "is-on" : ""}"><input type="radio" name="stPal" value="${x.id}" ${st.palette === x.id ? "checked" : ""} data-st-style="palette" /><span class="st-sw">${x.colors.map((c) => `<i style="background:${c}"></i>`).join("")}</span>${esc(x.label)}</label>`).join("")}</div></div>
      <div class="form-grid">
        <div class="field"><label>이미지 비율</label><select data-st-style="ratio">${SD.RATIOS.map((x) => `<option value="${x.id}" ${st.ratio === x.id ? "selected" : ""}>${esc(x.label)} (${x.id})</option>`).join("")}</select></div>
        <div class="field"><label>품질</label><select data-st-style="quality">${SD.QUALITIES.map((x) => `<option value="${x.id}" ${st.quality === x.id ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select><p class="field__hint">품질이 높을수록 비용과 시간이 늘어납니다.</p></div>
        <div class="field"><label>분위기</label><input data-st-style="mood" value="${esc(st.mood)}" /></div>
        <div class="field"><label>배경·등장 요소</label><input data-st-style="setting" value="${esc(st.setting)}" /></div>
        <div class="field"><label>추가 지시 (선택)</label><input data-st-style="extra" value="${esc(st.extra)}" placeholder="예: 노트북 화면에 그래프가 보이게" /></div>
        <div class="field"><label>피할 요소</label><input data-st-style="avoid" value="${esc(st.avoid)}" /></div>
      </div>
      <details class="st-prompt"><summary>서버가 만들 이미지 프롬프트 보기</summary><pre id="stPrompt">${esc(SD.buildImagePrompt(st, subject))}</pre></details>
      <div class="apply-done__actions st-actions">
        <button class="btn btn--primary btn--sm" data-st-save>스타일 저장</button>
        <button class="btn btn--ghost btn--sm" data-st-sample>샘플 이미지 만들기${isDemo() ? " (데모 견본)" : ""}</button>
      </div>
      ${ST.sample ? `<figure class="st-sample"><img src="${esc(SD.safeImg(ST.sample.image_url))}" alt="스타일 샘플 이미지" /><figcaption class="muted small">${esc(SD.styleLabel(st))} · 저장된 스타일 기준</figcaption></figure>` : ""}`;
  }

  /* ---------- 3) 페이지 생성 ---------- */
  function createView() {
    const S = ST.settings;
    const d = new Date();
    const slug = `page-${ymd(d).replace(/-/g, "")}-${hm(d).replace(":", "")}`;
    const openaiOk = isDemo() || (ST.status && ST.status.openai && ST.status.openai.set);
    const textOk = isDemo() || (S.textProvider === "openai" ? ST.status && ST.status.openai && ST.status.openai.set : ST.status && ST.status.anthropic && (ST.status.anthropic.set || ST.status.anthropic.env));
    return `${!textOk ? `<div class="warn-box"><p>글 생성에 쓸 ${S.textProvider === "openai" ? "OpenAI" : "Anthropic"} 키가 없습니다. 「API 연결」에서 먼저 등록해 주세요.</p></div>` : ""}
      <p class="muted">입력한 내용으로 AI가 페이지 문구와 대표 이미지를 만들어 <b>초안</b>으로 저장합니다. 미리 보고 고친 뒤 공개하세요.
        글: <b>${isDemo() ? "데모 견본 생성기" : esc(S.textProvider === "openai" ? `OpenAI · ${S.textModel.openai}` : `Claude · ${S.textModel.anthropic}`)}</b> · 이미지 스타일: <b>${esc(SD.styleLabel(S.imageStyle))}</b> <button class="link-btn" data-st-tab="style">바꾸기</button></p>
      ${jobHTML()}
      <form id="stCreate" class="st-create ${ST.fmt === "ebook" ? "is-ebook" : ""}" novalidate>
        <div class="field"><label>만들 결과물</label>
          <div class="st-fmt" role="radiogroup" aria-label="만들 결과물">
            <label class="st-fmt__opt"><input type="radio" name="fmt" value="page" ${ST.fmt !== "ebook" ? "checked" : ""} /><span><b>📄 웹페이지</b><small>주제 하나로 소개·안내 페이지 1개</small></span></label>
            <label class="st-fmt__opt"><input type="radio" name="fmt" value="ebook" ${ST.fmt === "ebook" ? "checked" : ""} /><span><b>📘 eBook · 전체 주차 한번에</b><small>교과목의 모든 주차를 장(章)으로 엮은 eBook — 대문 「eBook 뷰어」에 embed 로 서비스</small></span></label>
          </div></div>
        <div class="form-grid">
          <div class="field" data-fmt="page"><label>페이지 종류</label><select name="pageType"><option value="course">교과목 소개</option><option value="event">행사·특강 안내</option><option value="notice">공지·안내</option><option value="general">일반 소개</option></select></div>
          <div class="field"><label>교과목 <span data-fmt="page">(선택)</span><span data-fmt="ebook">*</span></label><select name="course_id"><option value="">선택 안 함</option>${App.allCourses.map((c) => `<option value="${esc(c.id)}" ${ST.course === c.id ? "selected" : ""}>${esc(c.name)} · ${c.weeks}주</option>`).join("")}</select>
            <p class="field__hint" data-fmt="page">선택하면 학기·요일·시간·장소를 사실 정보로 사용합니다.</p><p class="field__hint" data-fmt="ebook">이 과목의 주차 계획(주제·개요·학습 내용·과제)으로 모든 주차의 원고를 만듭니다.</p></div>
          <div class="field field--wide" data-fmt="page"><label>주제 (페이지 제목) *</label><input name="topic" maxlength="120" placeholder="예: AI 기반 영어 말하기·발음 지도 과목 소개" /></div>
          <div class="field field--wide" data-fmt="ebook"><label>eBook 제목 (선택)</label><input name="ebookTitle" maxlength="120" placeholder="비워 두면 AI가 과목명을 바탕으로 정합니다" /></div>
          <div class="field"><label>대상 독자</label><input name="audience" value="교육대학원 영어교육전공 대학원생" /></div>
          <div class="field"><label>어조</label><select name="tone"><option>정중하고 명료한</option><option>친근하고 따뜻한</option><option>간결한 공지체</option><option>홍보용으로 생동감 있는</option></select></div>
          <div class="field field--wide" data-fmt="page"><label>핵심 내용 (한 줄에 하나)</label><textarea name="keyPoints" rows="5" placeholder="음성 인식으로 발음 오류를 진단합니다&#10;AI 대화 파트너로 롤플레이 수업을 설계합니다&#10;말하기 평가 루브릭을 직접 만듭니다"></textarea></div>
          <div class="field" data-fmt="page"><label>섹션 수</label><select name="sections">${[2, 3, 4, 5].map((n) => `<option ${n === 3 ? "selected" : ""}>${n}</option>`).join("")}</select></div>
          <div class="field" data-fmt="page"><label>버튼 연결</label><select name="ctaTarget">${Object.entries(SD.CTA_TARGETS).map(([v, l]) => `<option value="${v}">${esc(l)}${v ? ` (${v})` : ""}</option>`).join("")}</select></div>
          <div class="field" data-fmt="ebook"><label>주차별 분량</label><select name="depth"><option value="brief">간단히 (섹션 2개)</option><option value="standard" selected>보통 (섹션 3개)</option><option value="detailed">자세히 (섹션 4개)</option></select><p class="field__hint">각 주차 = 학습 목표 · 본문 섹션 · 핵심 용어 · 수업 활동 · 성찰 질문</p></div>
          <div class="field" data-fmt="ebook"><label>한 번에 만들 주차 수</label><select name="batch">${[2, 3, 4].map((n) => `<option ${n === 3 ? "selected" : ""}>${n}</option>`).join("")}</select><p class="field__hint">서버 시간 제한 안에서 나눠 요청하고 자동으로 이어 갑니다.</p></div>
          <div class="field field--wide" data-fmt="ebook"><label>추가 요청 (선택)</label><textarea name="extra" rows="3" placeholder="예: 각 장에 초등·중등 수업 적용 예시를 하나씩 넣어 주세요"></textarea></div>
          <div class="field"><label>주소 *</label><input name="slug" value="${slug}" pattern="[a-z0-9][a-z0-9-]{1,60}" /><p class="field__hint">영문 소문자·숫자·하이픈. <span data-fmt="page">page.html?p=<b>주소</b></span><span data-fmt="ebook">ebook.html?p=<b>주소</b></span></p></div>
          <div class="field"><label><span data-fmt="page">대표 이미지</span><span data-fmt="ebook">표지 이미지</span></label><label class="check"><input type="checkbox" name="withImage" ${openaiOk ? "checked" : "disabled"} /><span>현재 스타일로 이미지도 생성${openaiOk ? "" : " (OpenAI 키 필요)"}</span></label></div>
        </div>
        <div class="apply-done__actions st-actions"><button class="btn btn--primary" type="submit" ${textOk && !(ST.job && ST.job.running) ? "" : "disabled"}><span data-fmt="page">✨ 페이지 생성</span><span data-fmt="ebook">📘 전체 주차 eBook 만들기</span></button></div>
        <p class="field__hint">생성에는 수십 초가 걸릴 수 있으며, 외부 AI 사용 요금이 발생합니다(운영 모드). <span data-fmt="ebook">eBook은 주차 수만큼 나눠 요청하므로 몇 분 걸릴 수 있습니다. 이 화면을 닫지 마세요.</span></p>
      </form>`;
  }

  /* ---------- eBook: 전체 주차 한번에 만들기 ----------
   * 서버 함수 실행 시간 제한 때문에 ① 표지·머리말(ebook_start) → ② 남은 주차를 몇 개씩(ebook_chapters) 차례로 요청합니다.
   * 중간에 실패해도 만든 주차는 저장되어 있으므로 「생성된 페이지」에서 이어서 만들 수 있습니다. */
  function jobHTML() {
    const j = ST.job;
    if (!j) return '<div id="stJob"></div>';
    const pct = j.total ? Math.round((j.done / j.total) * 100) : 0;
    const msg = j.error ? `⚠️ 멈춤: ${esc(j.error)}` : j.running ? (j.stage === "start" ? "표지·머리말을 만드는 중…" : `${(j.current || []).join(", ")}주차 원고를 만드는 중… (${j.done}/${j.total})`) : `완료 — ${j.total}주차 원고를 모두 만들었습니다.`;
    return `<div id="stJob" class="st-job ${j.error ? "is-err" : j.running ? "is-run" : "is-done"}">
      <div class="st-job__head"><b>📘 ${esc(j.title || "eBook")}</b><span>${pct}%</span></div>
      <div class="st-job__bar"><i style="width:${pct}%"></i></div>
      <p class="small">${j.running ? '<span class="spin"></span> ' : ""}${msg}</p>
      ${!j.running ? `<div class="st-job__actions">${j.error ? `<button class="btn btn--primary btn--sm" data-st-ebresume="${esc(j.id)}">남은 주차 이어서 만들기</button>` : ""}<button class="btn btn--ghost btn--sm" data-st-sel="${esc(j.id)}">미리보기·embed 코드</button></div>` : ""}
    </div>`;
  }
  function updateJob() {
    const el = $("#stJob", ST.box);
    if (el) el.outerHTML = jobHTML();
  }
  async function runEbook(row, batch) {
    const total = row.data.weeks || 0;
    ST.job = { id: row.id, title: row.title, total, done: (row.data.chapters || []).length, running: true, stage: "chapters", error: null, batch };
    updateJob();
    let cur = row;
    try {
      for (;;) {
        const have = new Set((cur.data.chapters || []).map((c) => c.week));
        const missing = [];
        for (let w = 1; w <= total; w++) if (!have.has(w)) missing.push(w);
        if (!missing.length) break;
        ST.job.current = missing.slice(0, batch);
        updateJob();
        cur = await db().studio({ action: "ebook_chapters", page_id: row.id, weeks: ST.job.current });
        const n = (cur.data.chapters || []).length;
        if (n <= ST.job.done) throw new Error("원고가 늘지 않았습니다. 잠시 후 이어서 만들어 주세요.");
        ST.job.done = n;
        updateJob();
      }
      ST.job.running = false;
      updateJob();
      toast("eBook 원고를 모두 만들었습니다. 미리 보고 공개하면 대문 「eBook 뷰어」에 표시됩니다.", "success");
    } catch (e) {
      Object.assign(ST.job, { running: false, error: e.message || "오류가 발생했습니다." });
      updateJob();
      toast(`eBook 생성이 멈췄습니다: ${ST.job.error}`, "error");
    }
    if (ST.tab === "pages") render();
  }

  /* ---------- 4) 생성된 페이지 ---------- */
  async function pagesView() {
    const list = (await db().select("pages", {}, { order: "-created_at" }));
    const sel = list.find((p) => p.id === ST.sel) || null;
    const kind = (p) => {
      if (!SD.isEbook(p)) return '<span class="pill pill--gray">📄 웹페이지</span>';
      const g = SD.ebookProgress(p);
      return `<span class="pill pill--purple">📘 eBook</span> <small class="${g.complete ? "muted" : "st-warn"}">${g.done}/${g.total}주</small>`;
    };
    const ebook = sel && SD.isEbook(sel);
    const prog = ebook && SD.ebookProgress(sel);
    const running = ST.job && ST.job.running;
    return `${jobHTML()}
      <div class="table-wrap"><table class="admin-table"><thead><tr><th>제목</th><th>형식</th><th>주소</th><th>상태</th><th>이미지</th><th>만든 일시</th><th></th></tr></thead><tbody>
      ${list.map((p) => `<tr class="${sel && sel.id === p.id ? "is-sel" : ""}"><td><b>${esc(p.title)}</b><br/><small class="muted">${esc((p.data && p.data.engine) || "")}</small></td><td class="small">${kind(p)}</td><td><code>${esc(p.slug)}</code></td>
        <td>${p.status === "published" ? '<span class="pill pill--ok">공개</span>' : '<span class="pill pill--gray">초안</span>'}</td>
        <td class="small">${p.image_url ? esc(SD.styleLabel(p.data && p.data.style)) : '<span class="muted">이미지 없음</span>'}</td><td class="small">${esc(stamp(p.created_at))}</td>
        <td><button class="link-btn" data-st-sel="${esc(p.id)}">미리보기</button></td></tr>`).join("") || '<tr><td colspan="7" class="muted">아직 생성한 페이지가 없습니다. 「페이지 생성」에서 만들어 보세요.</td></tr>'}
      </tbody></table></div>
      ${sel ? `<div class="st-preview-bar">
          <div><b>${esc(sel.title)}</b> ${sel.status === "published" ? `· <a href="${esc(ebook ? SD.ebookUrl(sel.slug, false) : pageUrl(sel.slug))}" target="_blank" rel="noopener">공개 주소 열기 ↗</a>${ebook ? " · 대문 「eBook 뷰어」에 표시 중" : ""}` : "· 초안(관리자만 볼 수 있음)"}</div>
          <div class="course-bar__actions">
            <button class="btn btn--primary btn--sm" data-st-pub="${sel.status === "published" ? "0" : "1"}">${sel.status === "published" ? "비공개로 전환" : "공개하기"}</button>
            ${ebook && !prog.complete ? `<button class="btn btn--primary btn--sm" data-st-ebresume="${esc(sel.id)}" ${running ? "disabled" : ""}>남은 ${prog.total - prog.done}주차 이어서 만들기</button>` : ""}
            <button class="btn btn--ghost btn--sm" data-st-copy="${esc(sel.slug)}" data-st-ebook="${ebook ? 1 : 0}">주소 복사</button>
            <button class="btn btn--ghost btn--sm" data-st-regen ${isDemo() || (ST.status && ST.status.openai && ST.status.openai.set) ? "" : "disabled title=\"OpenAI 키 필요\""}>${ebook ? "표지" : "이미지"} 다시 생성</button>
            <button class="btn btn--ghost btn--sm danger" data-st-del>삭제</button>
          </div></div>
        ${ebook ? `<div class="st-embed">
            <div class="st-embed__code"><label for="stEmbed"><b>embed 코드</b> <small class="muted">다른 페이지·LMS에 붙여 넣으면 eBook 뷰어가 그대로 들어갑니다. 공개한 뒤에만 다른 사람이 볼 수 있습니다.</small></label>
              <textarea id="stEmbed" rows="3" readonly>${esc(SD.embedCode(sel))}</textarea>
              <button class="btn btn--ghost btn--sm" data-st-embed>embed 코드 복사</button></div>
            <iframe class="st-embed__frame" src="${esc(SD.ebookUrl(sel.slug, true))}&t=${encodeURIComponent(sel.updated_at || "")}" title="${esc(sel.title)} eBook 미리보기" loading="lazy" allow="fullscreen" allowfullscreen></iframe>
          </div>` : `<div class="st-preview">${SD.renderPage(sel)}</div>`}` : ""}`;
  }

  /* ---------- 그리기 ---------- */
  async function render(box) {
    ST.box = box || ST.box;
    if (!ST.settings) await loadSettings();
    if (!ST.status) await loadStatus();
    let body = "";
    try {
      body = ST.tab === "api" ? apiView() : ST.tab === "style" ? styleView() : ST.tab === "create" ? createView() : await pagesView();
    } catch (e) { body = `<p class="empty">불러오지 못했습니다: ${esc(e.message)}</p>`; }
    const keys = ["openai", "anthropic"].filter((p) => ST.status && ST.status[p] && (ST.status[p].set || ST.status[p].env)).length;
    ST.box.innerHTML = `${App.adminHero("studio", { badge: "🎨 AI 페이지 생성", title: "AI로 소개 페이지 만들기", desc: "관리자 전용 · API 키와 권한은 서버에서만 확인합니다.", chips: ["실사+일러스트 이미지", "초안 → 공개", keys ? `연결된 API ${keys}개` : "API 연결 필요"], visual: "orbit" })}
      <div class="tabs">${TABS.map(([id, l]) => `<button class="tab ${ST.tab === id ? "is-active" : ""}" data-st-tab="${id}">${l}</button>`).join("")}</div>
      <div class="card tab-panel st-panel">${body}</div>`;
    bind();
  }

  const setPath = (obj, path, v) => { const ks = path.split("."); const last = ks.pop(); ks.reduce((o, k) => o[k], obj)[last] = v; };

  function bind() {
    const box = ST.box;
    // 키 저장: 입력값은 지역 변수로만 쓰고 전송 직후 칸을 비웁니다.
    $$("[data-st-keyform]", box).forEach((f) => f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const provider = f.dataset.stKeyform;
      const input = f.elements.k;
      const key = input.value.trim();
      input.value = "";
      if (!key) return toast("API 키를 입력해 주세요.", "error");
      await busy(f.querySelector("[type=submit]"), () => db().studio({ action: "set_key", provider, api_key: key }))
        .then((st) => { ST.status = st; toast("키를 확인하고 서버에 저장했습니다.", "success"); render(); }).catch(() => {});
    }));
    const cf = $("#stCreate", box);
    if (cf) {
      // 결과물 형식 전환 · eBook 주소 제안 (직접 고친 주소는 건드리지 않음)
      const suggest = () => {
        const f = cf.elements;
        if (f.slug.dataset.touched) return;
        const d = new Date();
        f.slug.value = ST.fmt === "ebook"
          ? `ebook-${(f.course_id.value || "course").toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 40)}-${ymd(d).slice(2).replace(/-/g, "")}`
          : `page-${ymd(d).replace(/-/g, "")}-${hm(d).replace(":", "")}`;
      };
      cf.elements.slug.addEventListener("input", (e) => { e.target.dataset.touched = "1"; });
      $$('[name="fmt"]', cf).forEach((r) => r.addEventListener("change", () => { ST.fmt = r.value; cf.classList.toggle("is-ebook", ST.fmt === "ebook"); suggest(); }));
      cf.elements.course_id.addEventListener("change", suggest);
      if (ST.fmt === "ebook") suggest();
    }
    if (cf) cf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = cf.elements;
      if (ST.fmt === "ebook") {
        const input = {
          course_id: f.course_id.value || null, topic: f.ebookTitle.value.trim(), audience: f.audience.value.trim(), tone: f.tone.value,
          depth: f.depth.value, extra: f.extra.value.trim(), slug: f.slug.value.trim().toLowerCase(), withImage: f.withImage.checked,
        };
        if (!input.course_id) { f.course_id.focus(); return toast("eBook으로 만들 교과목을 선택해 주세요.", "error"); }
        if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(input.slug)) { f.slug.focus(); return toast("주소는 영문 소문자·숫자·하이픈 2~61자로 입력해 주세요.", "error"); }
        const c = App.courseById(input.course_id, true);
        if (!confirm(`「${c.name}」 ${c.weeks}주차 전체를 eBook으로 만듭니다.${isDemo() ? "" : `\n표지 1회 + 주차 ${Math.ceil(c.weeks / +f.batch.value)}회 AI 요청이 나가며 사용 요금이 발생합니다.`}\n계속할까요?`)) return;
        const btn = cf.querySelector("[type=submit]");
        ST.job = { title: input.topic || c.name, total: c.weeks, done: 0, running: true, stage: "start" };
        updateJob();
        await busy(btn, async () => {
          let row;
          try { row = await db().studio({ action: "ebook_start", input }); }
          catch (x) { ST.job = null; updateJob(); throw x; }
          await runEbook(row, +f.batch.value);
        }).catch(() => {});
        return;
      }
      const input = {
        pageType: f.pageType.value, course_id: f.course_id.value || null, topic: f.topic.value.trim(), audience: f.audience.value.trim(), tone: f.tone.value,
        keyPoints: f.keyPoints.value, sections: +f.sections.value, ctaTarget: f.ctaTarget.value, slug: f.slug.value.trim().toLowerCase(), withImage: f.withImage.checked,
      };
      if (!input.topic) { f.topic.focus(); return toast("주제를 입력해 주세요.", "error"); }
      if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(input.slug)) { f.slug.focus(); return toast("페이지 주소는 영문 소문자·숫자·하이픈 2~61자로 입력해 주세요.", "error"); }
      await busy(cf.querySelector("[type=submit]"), () => db().studio({ action: "generate_page", input }))
        .then((row) => { ST.sel = row.id; ST.tab = "pages"; toast("페이지 초안을 만들었습니다. 확인 후 공개하세요.", "success"); render(); }).catch(() => {});
    });
    if (box._stBound) return; // 같은 영역에 입력 감지를 여러 번 붙이지 않음
    box._stBound = true;
    box.addEventListener("input", (e) => {
      const t = e.target;
      if (t.matches("[data-st-set]") && t.type !== "radio") setPath(ST.settings, t.dataset.stSet, t.value.trim());
      if (t.matches("[data-st-style]") && t.type !== "radio") {
        ST.settings.imageStyle[t.dataset.stStyle] = t.type === "range" ? +t.value : t.value;
        if (t.type === "range") { const o = $("#stRatioOut", box); if (o) o.textContent = `실사 ${t.value}% · 일러스트 ${100 - t.value}%`; }
        refreshPrompt();
      }
    });
    box.addEventListener("change", (e) => {
      const t = e.target;
      if (t.matches("[data-st-set]") && t.type === "radio") ST.settings[t.dataset.stSet] = t.value;
      if (t.matches("[data-st-style]") && (t.type === "radio" || t.tagName === "SELECT")) {
        ST.settings.imageStyle[t.dataset.stStyle] = t.value;
        if (t.type === "radio") render(); else refreshPrompt();
      }
    });
  }
  function refreshPrompt() {
    const pre = $("#stPrompt", ST.box), lab = $("#stStyleLabel", ST.box);
    if (pre) pre.textContent = SD.buildImagePrompt(ST.settings.imageStyle, "Graduate students and an instructor using AI tools in an English teaching methods class");
    if (lab) lab.textContent = SD.styleLabel(ST.settings.imageStyle);
  }

  // 버튼 동작 (관리 화면 전체에 한 번만 연결)
  document.addEventListener("click", async (e) => {
    if (!ST.box || !ST.box.isConnected || !ST.box.contains(e.target)) return;
    const b = (s) => e.target.closest(s);
    if (b("[data-st-tab]")) { ST.tab = b("[data-st-tab]").dataset.stTab; render(); return; }
    if (b("[data-st-save]")) { await saveSettings(b("[data-st-save]")); render(); return; }
    if (b("[data-st-test]")) {
      await busy(b("[data-st-test]"), () => db().studio({ action: "test_key", provider: b("[data-st-test]").dataset.stTest })).then(() => toast("연결을 확인했습니다. 키가 정상입니다.", "success")).catch(() => {});
      return;
    }
    if (b("[data-st-delkey]")) {
      const p = b("[data-st-delkey]").dataset.stDelkey;
      if (!confirm(`${p === "openai" ? "OpenAI" : "Anthropic"} 키를 서버에서 삭제할까요? 삭제하면 이 키로 하는 생성이 멈춥니다.`)) return;
      await busy(b("[data-st-delkey]"), () => db().studio({ action: "delete_key", provider: p })).then((st) => { ST.status = st; toast("키를 삭제했습니다.", "success"); render(); }).catch(() => {});
      return;
    }
    if (b("[data-st-sample]")) {
      // 샘플은 저장된 스타일 기준으로 만들므로 먼저 저장
      await saveSettings(null, "스타일을 저장했습니다.");
      await busy(b("[data-st-sample]"), () => db().studio({ action: "preview_image" })).then((r) => { ST.sample = r; render(); }).catch(() => {});
      return;
    }
    if (b("[data-st-sel]")) { ST.sel = b("[data-st-sel]").dataset.stSel; ST.tab = "pages"; await render(); const pv = $(".st-preview-bar", ST.box); if (pv) pv.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (b("[data-st-pub]")) {
      const on = b("[data-st-pub]").dataset.stPub === "1";
      await busy(b("[data-st-pub]"), () => db().update("pages", { id: ST.sel }, { status: on ? "published" : "draft", updated_at: new Date().toISOString() }))
        .then(() => { toast(on ? "공개했습니다. 주소로 누구나 볼 수 있습니다." : "초안으로 돌렸습니다.", "success"); render(); }).catch(() => {});
      return;
    }
    if (b("[data-st-embed]")) {
      const t = $("#stEmbed", ST.box);
      try { await navigator.clipboard.writeText(t.value); toast("embed 코드를 복사했습니다.", "success"); } catch (x) { t.select(); }
      return;
    }
    if (b("[data-st-ebresume]")) {
      if (ST.job && ST.job.running) return;
      const row = (await db().select("pages", { id: b("[data-st-ebresume]").dataset.stEbresume }))[0];
      if (!row) return toast("eBook을 찾을 수 없습니다.", "error");
      ST.sel = row.id;
      await runEbook(row, (ST.job && ST.job.batch) || 3);
      return;
    }
    if (b("[data-st-copy]")) {
      const s = b("[data-st-copy]").dataset.stCopy;
      const u = b("[data-st-copy]").dataset.stEbook === "1" ? SD.ebookUrl(s, false) : pageUrl(s);
      try { await navigator.clipboard.writeText(u); toast("주소를 복사했습니다.", "success"); } catch (x) { prompt("페이지 주소", u); }
      return;
    }
    if (b("[data-st-regen]")) {
      await saveSettings(null, "스타일을 저장했습니다.");
      await busy(b("[data-st-regen]"), () => db().studio({ action: "regenerate_image", page_id: ST.sel })).then(() => { toast("현재 스타일로 이미지를 다시 만들었습니다.", "success"); render(); }).catch(() => {});
      return;
    }
    if (b("[data-st-del]")) {
      if (!confirm("이 페이지를 삭제할까요? 되돌릴 수 없습니다.")) return;
      await busy(b("[data-st-del]"), () => db().remove("pages", { id: ST.sel })).then(() => { ST.sel = null; toast("삭제했습니다.", "success"); render(); }).catch(() => {});
    }
  });

  App.on("auth", () => { ST.settings = null; ST.status = null; ST.sample = null; });
  // 다른 화면(교과목 → 📘 eBook 탭)에서 특정 탭·형식·과목을 골라 둔 채로 열기
  const open = (o) => { Object.assign(ST, o || {}); };
  App.AdminStudio = { render, open };
})();
