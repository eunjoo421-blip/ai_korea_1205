/* 공통 모듈: 날짜 계산, 과목별 일정 생성, 화면 설정 저장, 알림
 * 과목·수강·제출 데이터는 js/db.js(데모 저장소 또는 Supabase)를 통해 읽고 씁니다.
 * 테스트용으로 주소 뒤에 ?now=2027-03-02T14:05 를 붙이면 그 시각 기준으로 동작합니다. */
(function () {
  "use strict";
  const C = window.SITE_CONFIG || {};

  /* ---------- 이벤트 ---------- */
  const listeners = {};
  const on = (ev, fn) => (listeners[ev] = listeners[ev] || []).push(fn);
  const emit = (ev, data) => (listeners[ev] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } });

  /* ---------- DOM·문자열 ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");

  /* ---------- 날짜 ---------- */
  const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
  function parseDate(s) {
    const m = String(s || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null;
  }
  let offset = 0;
  const nowParam = new URLSearchParams(location.search).get("now");
  if (nowParam && parseDate(nowParam)) offset = parseDate(nowParam) - Date.now();
  const now = () => new Date(Date.now() + offset);
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const sameDay = (a, b) => ymd(a) === ymd(b);
  const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const withTime = (d, t) => { const [h, m] = String(t || "00:00").split(":"); const x = startOfDay(d); x.setHours(+h || 0, +m || 0); return x; };
  const fmtDate = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일(${DAYS[d.getDay()]})`;
  const fmtFull = (d) => `${d.getFullYear()}년 ${fmtDate(d)}`;
  const fmtDT = (d) => `${fmtDate(d)} ${hm(d)}`;
  function remaining(due) {
    const ms = due - now();
    if (ms <= 0) return { past: true, urgent: false, text: "마감됨", dday: "마감" };
    const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    const text = d > 0 ? `${d}일 ${h}시간 남음` : h > 0 ? `${h}시간 ${mm}분 남음` : mm > 0 ? `${mm}분 남음` : "1분 미만 남음";
    const dd = Math.round((startOfDay(due) - startOfDay(now())) / 86400000);
    return { past: false, urgent: ms < 48 * 3600000, text, dday: dd === 0 ? "D-day" : `D-${dd}` };
  }
  const dueHTML = (due) => { const r = remaining(due); return `<span class="due ${r.urgent ? "is-urgent" : ""} ${r.past ? "is-past" : ""}" data-due="${+due}">${r.text}</span>`; };
  setInterval(() => {
    $$("[data-due]").forEach((el) => {
      const r = remaining(new Date(+el.dataset.due));
      if (el.textContent !== r.text) el.textContent = r.text;
      el.classList.toggle("is-urgent", r.urgent);
      el.classList.toggle("is-past", r.past);
    });
  }, 1000);

  /* ---------- 화면 설정 저장소 (팝업 숨김·읽은 공지 등 이 브라우저 전용 값) ---------- */
  const NS = "aiet:ui:";
  const Store = {
    get(k, def) { try { const v = localStorage.getItem(NS + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) {} emit("ui", k); },
    del(k) { try { localStorage.removeItem(NS + k); } catch (e) {} emit("ui", k); },
  };

  /* ---------- 과목 일정 생성 ---------- */
  const DAY_KEYS = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6, sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  const toDay = (v) => (typeof v === "number" ? v : DAY_KEYS[String(v).trim()[0]] ?? DAY_KEYS[String(v).trim().toLowerCase().slice(0, 3)]);
  const monFirst = (d) => (d + 6) % 7;

  function buildCourse(raw) {
    const c = Object.assign({}, raw);
    c.weeks = Math.min(52, Math.max(1, parseInt(raw.weeks, 10) || 15));
    c.classDays = [...new Set((raw.classDays || ["화"]).map(toDay).filter((d) => d !== undefined))].sort((a, b) => monFirst(a) - monFirst(b));
    if (!c.classDays.length) c.classDays = [2];
    c.dayText = c.classDays.map((d) => DAYS[d]).join("·");
    const [ts, te] = String(raw.time || "09:00-12:00").split(/\s*[-~]\s*/);
    c.timeText = `${ts}~${te}`;
    const start = parseDate(raw.startDate) || startOfDay(now());
    const monday = addDays(start, -monFirst(start.getDay()));
    const holidays = {};
    (raw.holidays || []).forEach((h) => (holidays[h.date] = h.name || "휴강"));
    const plan = {};
    (raw.weekPlan || []).forEach((w) => (plan[w.week] = w));

    c.weekList = [];
    c.sessions = [];
    for (let w = 1; w <= c.weeks; w++) {
      const p = plan[w] || {};
      const wk = {
        no: w, title: p.title || "추후 공지", desc: p.desc || "", content: p.content || [], videos: p.videos || [],
        location: p.location || raw.location || "", sessions: [], assignments: [], start: addDays(monday, (w - 1) * 7),
      };
      wk.end = addDays(wk.start, 6);
      c.classDays.forEach((day) => {
        const date = addDays(monday, (w - 1) * 7 + monFirst(day));
        if (date < start) return;
        const s = { week: w, key: ymd(date), date, start: withTime(date, ts), end: withTime(date, te), location: wk.location, title: wk.title, cancelled: holidays[ymd(date)] || null };
        wk.sessions.push(s);
        c.sessions.push(s);
      });
      c.weekList.push(wk);
    }

    c.assignments = (raw.assignments || []).map((a) => {
      const x = Object.assign({ week: 1, checklist: [], accept: "", maxSizeMB: 20, allowLate: false }, a);
      let due = a.due ? parseDate(a.due) : null;
      if (!due) {
        const wk = c.weekList[(a.dueWeek || x.week) - 1] || c.weekList[c.weeks - 1];
        const last = wk.sessions.length ? wk.sessions[wk.sessions.length - 1].date : wk.end;
        due = withTime(addDays(last, a.dueAfterDays ?? 6), a.dueTime || "23:59");
      }
      x.dueDate = due;
      const wk = c.weekList[x.week - 1];
      if (wk) wk.assignments.push(x);
      return x;
    }).sort((a, b) => a.dueDate - b.dueDate);

    c.polls = raw.polls || [];
    c.phases = raw.phases && raw.phases.length ? raw.phases : [{ name: "", weeks: [1, c.weeks] }];
    c.application = Object.assign({ open: true, capacity: 0, emailDomain: "", autoApprove: false, studentIdPattern: "^\\d{10}$", studentIdHint: "학번 10자리 숫자" }, raw.application);
    c.attendance = Object.assign({ requireCode: false, openBeforeMin: 10, lateAfterMin: 10 }, raw.attendance);
    c.aiSupport = Object.assign({ enabled: false, discussion: true, writing: true, papers: true, reviewRequired: true, dailyLimit: 30, topics: [], rubric: [], writingPrompts: [] }, raw.aiSupport);
    c.firstDate = c.sessions.length ? c.sessions[0].date : start;
    c.lastSession = c.sessions.length ? c.sessions[c.sessions.length - 1].date : start;
    c.lastDate = new Date(Math.max(c.lastSession, ...c.assignments.map((a) => a.dueDate)));
    return c;
  }

  /* 과목 원본(설정 객체) → DB 행. 출석 코드는 공개 데이터에서 빼서 비공개 테이블로 보냅니다.
   * 과제 마감 시각(dueAt)을 계산해 넣어, 서버가 마감·자가 점검 기준을 직접 확인할 수 있게 합니다. */
  function packCourse(raw, sort, published) {
    const data = JSON.parse(JSON.stringify(raw));
    const id = data.id;
    delete data.id;
    delete data.notices;
    const code = data.attendance ? data.attendance.code : "";
    if (data.attendance) delete data.attendance.code;
    const built = buildCourse(Object.assign({ id }, data));
    (data.assignments || []).forEach((a) => { const b = built.assignments.find((x) => x.id === a.id); if (b) a.dueAt = b.dueDate.toISOString(); });
    return {
      course: { id, sort: sort || 0, published: !!published, data, updated_at: now().toISOString() },
      secret: { course_id: id, data: { defaultCode: code || "", sessionCodes: {} } },
    };
  }

  /* ---------- 과목 목록 (공개 과목) ---------- */
  const courses = []; // 공개 과목 (같은 배열을 계속 사용)
  const allCourses = []; // 읽을 수 있는 모든 과목 (관리자는 비공개 포함)
  let currentId = new URLSearchParams(location.search).get("course") || Store.get("currentCourse");
  async function loadCourses() {
    const rows = await App.db.select("courses", {}, { order: "sort" });
    const built = rows.map((r) => Object.assign(buildCourse(Object.assign({ id: r.id }, r.data)), { published: r.published, sort: r.sort, row: r }));
    allCourses.length = 0; allCourses.push(...built);
    courses.length = 0; courses.push(...built.filter((c) => c.published));
    if (!courses.some((c) => c.id === currentId)) currentId = courses[0] ? courses[0].id : null;
    emit("courses", courses);
  }
  const course = () => courses.find((c) => c.id === currentId) || null;
  const courseById = (id, any) => (any ? allCourses : courses).find((c) => c.id === id) || null;
  function setCourse(id) {
    if (id === currentId || !courses.some((c) => c.id === id)) return;
    currentId = id;
    Store.set("currentCourse", id);
    emit("course", course());
    loadMine();
  }
  const currentWeek = (c) => {
    const t = now();
    const w = c.weekList.find((w) => t >= w.start && t < addDays(w.end, 1));
    return w ? w.no : null;
  };

  /* ---------- 현재 과목의 내 수강·출석·제출 정보 ---------- */
  let mineToken = 0;
  async function loadMine() {
    const c = course(), u = App.auth && App.auth.user();
    const my = { cid: c && c.id, enrollment: null, subs: {}, att: {} };
    const t = ++mineToken;
    if (c && u) {
      const [en, subs, att] = await Promise.all([
        App.db.select("enrollments", { course_id: c.id, user_id: u.id }),
        App.db.select("submissions", { course_id: c.id, user_id: u.id }),
        App.db.select("attendance", { course_id: c.id, user_id: u.id }),
      ]);
      my.enrollment = en[0] || null;
      subs.forEach((s) => (my.subs[s.assignment_id] = s));
      att.forEach((a) => (my.att[a.session_key] = a));
    }
    if (t !== mineToken) return;
    App.my = my;
    emit("mine", my);
  }
  const approved = () => !!(App.my.enrollment && App.my.enrollment.status === "승인");
  on("auth", () => loadMine());
  on("db", (e) => {
    if (e.table === "courses") loadCourses().then(() => emit("course", course())).then(loadMine);
    else if (["enrollments", "submissions", "attendance"].includes(e.table)) loadMine();
  });

  /* ---------- 알림·이동 ---------- */
  function toast(msg, type = "info") {
    let box = $("#toasts");
    if (!box) { box = document.createElement("div"); box.id = "toasts"; box.className = "toasts"; box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = `toast toast--${type}`;
    t.textContent = msg;
    box.appendChild(t);
    requestAnimationFrame(() => t.classList.add("is-in"));
    setTimeout(() => { t.classList.remove("is-in"); setTimeout(() => t.remove(), 400); }, type === "welcome" || type === "error" ? 4200 : 3200);
  }
  /* 부드럽게 이동. 과목 전환 직후 화면이 다시 그려지면 스크롤이 끊길 수 있어 도착 여부를 확인해 다시 이동합니다. */
  const goTo = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    let tries = 0;
    const check = () => {
      const top = el.getBoundingClientRect().top;
      const want = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      if (Math.abs(top - want) > 40 && ++tries <= 3) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        setTimeout(check, 700);
      }
    };
    setTimeout(check, 700);
  };
  const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
  /* 비동기 작업 중 버튼 잠금 + 오류 알림 */
  async function busy(btn, fn) {
    if (btn) { btn.disabled = true; btn.dataset.label = btn.innerHTML; btn.innerHTML = '<span class="spin"></span> 처리 중…'; }
    try { return await fn(); }
    catch (e) { toast(e.message || "오류가 발생했습니다.", "error"); throw e; }
    finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = btn.dataset.label; } }
  }

  window.App = {
    C, on, emit, $, $$, esc, pad, DAYS, parseDate, now, ymd, addDays, startOfDay, sameDay, hm, withTime,
    fmtDate, fmtFull, fmtDT, remaining, dueHTML, Store, buildCourse, packCourse,
    courses, allCourses, loadCourses, course, courseById, setCourse, currentWeek, loadMine, approved,
    my: { cid: null, enrollment: null, subs: {}, att: {} },
    toast, goTo, fmtSize, busy, isDemoTime: offset !== 0,
  };

  /* ---------- 모션 그래픽 (대문 슬라이드·교과목 배너·관리자 배너 공용) ---------- */
  let gradSeq = 0;
  const VIZ = {
    orbit() {
      const sat = (arr) => arr.map((ic, i) => `<span class="orbit__sat" style="--a:${(i * 360) / arr.length}deg"><b><em>${ic}</em></b></span>`).join("");
      return `<div class="viz viz--orbit" aria-hidden="true">
        <i class="orbit__pulse"></i><i class="orbit__pulse" style="--d:1.4s"></i>
        <div class="orbit__ring orbit__ring--1">${sat(["💬", "✍️", "🎧"])}</div>
        <div class="orbit__ring orbit__ring--2">${sat(["📊", "🔎", "🧠", "📝", "🎙️"])}</div>
        <div class="orbit__core"><span>AI</span></div>
      </div>`;
    },
    wave() {
      const hs = [30, 52, 74, 45, 88, 60, 96, 70, 40, 82, 58, 100, 66, 44, 86, 54, 76, 36, 64, 48, 80, 42];
      return `<div class="viz viz--wave" aria-hidden="true">
        <div class="wave__ripples"><i></i><i style="--d:.8s"></i><i style="--d:1.6s"></i></div>
        <div class="wave__bars">${hs.map((v, i) => `<i style="--i:${i};--h:${v}%"></i>`).join("")}</div>
        <div class="wave__mic">🎙️</div>
        <div class="wave__bubble wave__bubble--a">Hello! 👋</div>
        <div class="wave__bubble wave__bubble--b">/θ/ 발음 92% ✓</div>
      </div>`;
    },
    chart() {
      const vals = [42, 58, 50, 72, 66, 88];
      const W = 300, H = 190, base = 170, bw = 30, gap = 18, x0 = 36;
      const gid = "chartGrad" + ++gradSeq;
      const bars = vals.map((v, i) => {
        const x = x0 + i * (bw + gap), hgt = (v / 100) * 140;
        return `<rect class="chart__bar" style="--i:${i};fill:url(#${gid})" x="${x}" y="${base - hgt}" width="${bw}" height="${hgt}" rx="7"/>`;
      }).join("");
      const pts = vals.map((v, i) => [x0 + i * (bw + gap) + bw / 2, base - (v / 100) * 140 - 16]);
      const path = pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join(" ");
      const dots = pts.map((p, i) => `<circle class="chart__dot" style="--i:${i}" cx="${p[0]}" cy="${p[1]}" r="5"/>`).join("");
      return `<div class="viz viz--chart" aria-hidden="true">
        <svg viewBox="0 0 ${W} ${H + 10}">
          <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ec6fa3"/><stop offset="1" stop-color="#9b6bdf"/></linearGradient></defs>
          ${[50, 90, 130].map((y) => `<line class="chart__grid" x1="24" x2="${W - 6}" y1="${y}" y2="${y}"/>`).join("")}
          <line class="chart__axis" x1="24" x2="${W - 6}" y1="${base}" y2="${base}"/>
          ${bars}
          <path class="chart__line" d="${path}" pathLength="1"/>
          ${dots}
        </svg>
        <div class="chart__card chart__card--a">📈 평균 성취도 <b>+18%</b></div>
        <div class="chart__card chart__card--b">🤖 AI 문항 분석</div>
      </div>`;
    },
  };
  /* 과목별 모션 그래픽: 대문 슬라이드에 지정한 visual → 과목 설정의 visual → 순서대로 돌아가며 */
  function courseVisual(id) {
    const s = ((C.hero && C.hero.slides) || []).find((x) => x.type === "course" && x.courseId === id && VIZ[x.visual]);
    if (s) return s.visual;
    const c = courseById(id, true);
    const v = c && c.row && c.row.data && c.row.data.visual;
    if (VIZ[v]) return v;
    const keys = ["orbit", "wave", "chart"];
    const i = allCourses.findIndex((x) => x.id === id);
    return keys[(i < 0 ? 0 : i) % keys.length];
  }
  /* 벚꽃잎 */
  function petals(el, n = 12) {
    if (!el || el.childElementCount) return;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("span");
      p.style.left = Math.random() * 100 + "%";
      p.style.animationDuration = 9 + Math.random() * 9 + "s";
      p.style.animationDelay = -Math.random() * 15 + "s";
      p.style.setProperty("--drift", Math.random() * 160 - 40 + "px");
      const s = 9 + Math.random() * 10;
      p.style.width = p.style.height = s + "px";
      el.appendChild(p);
    }
  }
  Object.assign(window.App, { VIZ, courseVisual, petals });

  /* 웹앱 제목(로고) 오른쪽 버전 표시: config.js의 site.version */
  const ver = C.site && C.site.version;
  if (ver) $$(".logo").forEach((a) => {
    if (a.querySelector(".logo__ver")) return;
    const s = document.createElement("span");
    s.className = "logo__ver";
    s.textContent = ver;
    s.title = "버전 " + ver + (C.site.updated ? " · " + C.site.updated : "");
    a.appendChild(s);
  });
})();
