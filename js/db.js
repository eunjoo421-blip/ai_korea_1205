/* =====================================================================
 * 데이터 계층 (인증 · 테이블 · 파일 · 실시간 · AI)
 * ---------------------------------------------------------------------
 * config.js의 backend.supabaseUrl / supabaseAnonKey 가 있으면 Supabase(운영 모드),
 * 없으면 이 브라우저의 저장소를 쓰는 데모 모드로 동작합니다.
 * 두 모드는 같은 테이블 구조와 같은 권한 규칙을 따릅니다.
 *  - 운영 모드: 권한은 서버(Postgres RLS·RPC·Edge Function)가 확인합니다. → supabase/schema.sql
 *  - 데모 모드: 같은 규칙을 이 파일의 POLICY·RPC가 흉내 냅니다(점검용).
 * 관리자 비밀번호·AI API 키는 브라우저 코드에 두지 않습니다.
 * ===================================================================== */
(function () {
  "use strict";
  const C = window.SITE_CONFIG || {};
  const BK = C.backend || {};
  const wantSupabase = !!(BK.supabaseUrl && BK.supabaseAnonKey);
  const { emit, now, ymd, parseDate, withTime, addDays } = App;

  /* ---------- 공통 규칙 (UI 사전 검증 + 데모 서버 역할, SQL 함수와 같은 내용) ---------- */
  const Rules = {
    applyErrors(course, f, ctx) {
      const ap = course.application || {};
      const e = {};
      let idRe;
      try { idRe = new RegExp(ap.studentIdPattern || "^\\d{10}$"); } catch (x) { idRe = /^\d{10}$/; }
      const s = (v) => String(v ?? "").trim();
      if (!s(f.name)) e.name = "이름을 입력해 주세요.";
      else if (!/^[가-힣a-zA-Z\s.\-]{2,30}$/.test(s(f.name))) e.name = "이름은 한글 또는 영문 2~30자로 입력해 주세요.";
      if (!s(f.sid)) e.sid = "학번을 입력해 주세요.";
      else if (!idRe.test(s(f.sid))) e.sid = `학번 형식이 올바르지 않습니다. (${ap.studentIdHint || "형식 확인"})`;
      else if (ctx && ctx.sidTaken) e.sid = "이미 이 과목에 신청한 학번입니다.";
      if (!s(f.university)) e.university = "대학을 입력해 주세요.";
      else if (s(f.university).length > 40) e.university = "40자 이내로 입력해 주세요.";
      if (!s(f.dept)) e.dept = "소속 학과를 입력해 주세요.";
      else if (s(f.dept).length > 40) e.dept = "40자 이내로 입력해 주세요.";
      if (!s(f.grade)) e.grade = "학년을 선택해 주세요.";
      const em = s(f.email).toLowerCase();
      if (!em) e.email = "이메일을 입력해 주세요.";
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) e.email = "올바른 이메일 형식이 아닙니다.";
      else if (ap.emailDomain && !em.endsWith("@" + String(ap.emailDomain).toLowerCase())) e.email = `학교 이메일(@${ap.emailDomain})을 입력해 주세요.`;
      if (!s(f.phone)) e.phone = "연락처를 입력해 주세요.";
      else if (!/^01[016789]-?\d{3,4}-?\d{4}$/.test(s(f.phone))) e.phone = "010-1234-5678 형식으로 입력해 주세요.";
      const m = s(f.motive);
      if (!m) e.motive = "수강 동기를 입력해 주세요.";
      else if (m.length < 20) e.motive = `20자 이상 입력해 주세요. (현재 ${m.length}자)`;
      else if (m.length > 500) e.motive = "500자 이내로 입력해 주세요.";
      if (!f.agree) e.agree = "개인정보 수집·이용에 동의해야 신청할 수 있습니다.";
      return e;
    },
    // 회원가입 (SQL register_member 와 같은 검사)
    memberErrors(f) {
      const e = {};
      const s = (v) => String(v ?? "").trim();
      if (!s(f.name)) e.name = "이름을 입력해 주세요.";
      else if (!/^[가-힣a-zA-Z\s.\-]{2,30}$/.test(s(f.name))) e.name = "이름은 한글 또는 영문 2~30자로 입력해 주세요.";
      if (!s(f.university)) e.university = "대학을 입력해 주세요.";
      else if (s(f.university).length > 40) e.university = "40자 이내로 입력해 주세요.";
      if (!s(f.dept)) e.dept = "소속 학과를 입력해 주세요.";
      else if (s(f.dept).length > 40) e.dept = "40자 이내로 입력해 주세요.";
      if (!s(f.sid)) e.sid = "학번을 입력해 주세요.";
      else if (!/^[A-Za-z0-9-]{4,20}$/.test(s(f.sid))) e.sid = "학번은 영문·숫자 4~20자로 입력해 주세요.";
      if (!s(f.phone)) e.phone = "휴대폰 번호를 입력해 주세요.";
      else if (!/^01[016789]-?\d{3,4}-?\d{4}$/.test(s(f.phone))) e.phone = "010-1234-5678 형식으로 입력해 주세요.";
      if ("email" in f) {
        const em = s(f.email).toLowerCase();
        if (!em) e.email = "이메일을 입력해 주세요.";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) e.email = "올바른 이메일 형식이 아닙니다.";
      }
      if (!f.agree) e.agree = "개인정보 수집·이용에 동의해야 가입할 수 있습니다.";
      return e;
    },
    applyClosed(course) {
      const ap = course.application || {};
      if (!course.published) return "공개되지 않은 과목입니다.";
      if (ap.open === false) return "이 과목은 현재 수강 신청을 받지 않습니다.";
      const dl = ap.deadline && parseDate(ap.deadline);
      if (dl && now() > dl) return "수강 신청 기간이 끝났습니다.";
      return "";
    },
    submitError(a, checks, t) {
      if (!a) return "과제를 찾을 수 없습니다.";
      const due = new Date(a.dueAt || a.dueDate);
      if (t > due && !a.allowLate) return "마감되어 제출할 수 없습니다.";
      const req = (a.checklist || []).map((c, i) => (c.required ? i : -1)).filter((i) => i >= 0);
      const miss = req.filter((i) => !(checks || []).includes(i));
      if (miss.length) return `자가 점검 필수 항목 ${miss.length}개를 충족해야 제출할 수 있습니다.`;
      return "";
    },
  };

  /* ---------- 데모 어댑터 ---------- */
  const LS = "aiet:v3:";
  const lget = (k, d) => { try { const v = localStorage.getItem(LS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lset = (k, v) => localStorage.setItem(LS + k, JSON.stringify(v));
  const T = (t) => lget("t:" + t, []);
  const W = (t, rows) => lset("t:" + t, rows);
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36));
  const iso = () => now().toISOString();

  // IndexedDB: 데모 모드 제출 파일 보관
  const idb = (() => {
    let p;
    const open = () => p || (p = new Promise((res, rej) => {
      const r = indexedDB.open("aiet-files", 2); // v2: 저장소가 빠진 채 만들어진 경우에도 복구
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("files")) r.result.createObjectStore("files"); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction("files", mode); const q = fn(t.objectStore("files")); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
    return { put: (k, v) => tx("readwrite", (s) => s.put(v, k)), get: (k) => tx("readonly", (s) => s.get(k)) };
  })();

  function demoAdapter() {
    let user = lget("session", null);
    const isAdmin = (u = user) => !!u && u.role === "admin";
    const enrolled = (cid, status, u = user) => !!u && T("enrollments").some((e) => e.course_id === cid && e.user_id === u.id && (!status || e.status === status));
    const own = (r, u = user) => !!u && r.user_id === u.id;

    // 테이블별 접근 규칙 (supabase/schema.sql의 RLS 정책과 같은 내용)
    const POLICY = {
      courses: { read: (r) => r.published || isAdmin(), write: () => isAdmin() },
      course_secrets: { read: () => isAdmin(), write: () => isAdmin() },
      enrollments: { read: (r) => isAdmin() || own(r), write: () => isAdmin() },
      notices: { read: (r) => isAdmin() || enrolled(r.course_id), write: () => isAdmin() },
      attendance: { read: (r) => isAdmin() || own(r), write: () => isAdmin() },
      submissions: { read: (r) => isAdmin() || own(r), write: () => isAdmin() },
      poll_votes: { read: () => true, write: () => isAdmin() },
      posts: { read: (r) => isAdmin() || enrolled(r.course_id, "승인"), insert: (r) => own(r) && enrolled(r.course_id, "승인") && !r.topic, write: () => isAdmin(), del: (r) => isAdmin() || own(r) },
      writings: { read: (r) => isAdmin() || own(r), insert: (r) => own(r) && enrolled(r.course_id, "승인"), write: (r) => isAdmin() },
      ai_reviews: {
        read: (r) => isAdmin() || (r.status === "approved" && (r.owner_id ? own({ user_id: r.owner_id }) : enrolled(r.course_id, "승인"))) || (r.requested_by && user && r.requested_by === user.id && r.kind === "paper_insight"),
        write: () => isAdmin(),
      },
      profiles: { read: (r) => isAdmin() || (user && r.id === user.id), write: () => isAdmin() },
      // 회원 명부: 수강 신청 때 서버가 기록·갱신, 본인과 관리자만 조회
      members: { read: (r) => isAdmin() || own(r), write: () => isAdmin() },
      // 질의응답: 승인된 수강생·관리자 열람, 학생은 본인 질문만 작성(답변·분류 비움), 답변·분류는 관리자
      questions: {
        read: (r) => isAdmin() || enrolled(r.course_id, "승인"),
        insert: (r) => own(r) && enrolled(r.course_id, "승인") && !r.answer && !r.category && !r.answered_at,
        write: () => isAdmin(),
        del: (r) => isAdmin() || (own(r) && !r.answer),
      },
      // AI 분석 결과: 관리자 전용
      ai_analyses: { read: () => isAdmin(), write: () => isAdmin() },
      // AI 페이지 생성: 설정은 관리자만, 페이지는 공개된 것만 누구나 / 초안은 관리자만
      site_settings: { read: () => isAdmin(), write: () => isAdmin() },
      pages: { read: (r) => r.status === "published" || isAdmin(), write: () => isAdmin() },
      // API 키 테이블은 브라우저에서 읽기·쓰기 모두 불가 (운영: 정책 없음 + 권한 회수)
      ai_secrets: { read: () => false, write: () => false },
      // 실시간 퀴즈: 세트·판·참가자·답안은 관리자만 직접 조회, 정답표는 아무도 직접 못 읽음 (학생은 quiz_* RPC로만 참여)
      quiz_sets: { read: () => isAdmin(), write: () => isAdmin() },
      quiz_sessions: { read: () => isAdmin(), write: () => isAdmin() },
      quiz_players: { read: () => isAdmin(), write: () => isAdmin() },
      quiz_answers: { read: () => isAdmin(), write: () => isAdmin() },
      quiz_keys: { read: () => false, write: () => false },
    };
    const deny = () => { throw new Error("권한이 없습니다. (접근 규칙에 의해 거부됨)"); };
    const match = (r, m) => Object.entries(m || {}).every(([k, v]) => r[k] === v);
    const sortRows = (rows, order) => {
      if (!order) return rows;
      const desc = order.startsWith("-"), f = order.replace(/^-/, "");
      return rows.slice().sort((a, b) => (a[f] > b[f] ? 1 : a[f] < b[f] ? -1 : 0) * (desc ? -1 : 1));
    };
    const changed = (table, row) => emit("db", { table, course_id: row && row.course_id });

    /* 실시간 퀴즈 RPC — supabase/schema.sql 의 quiz_* 함수와 같은 규칙 (시각은 실제 시계 기준) */
    function quizRpc(name, a) {
      const err = (m) => { throw new Error(m); };
      const ms = () => Date.now();
      const S = T("quiz_sessions");
      const save = (s) => { const rows = T("quiz_sessions"); const i = rows.findIndex((x) => x.id === s.id); rows[i] = s; W("quiz_sessions", rows); changed("quiz_sessions", s); return s; };
      if (name === "quiz_open") {
        if (!isAdmin()) err("관리자만 사용할 수 있습니다.");
        const set = T("quiz_sets").find((x) => x.id === a.set);
        if (!set) err("문항 세트를 찾을 수 없습니다.");
        const qs = set.questions || [];
        if (qs.length < 1 || qs.length > 30) err("문항은 1~30개여야 합니다.");
        qs.forEach((q) => {
          if (!(q.options && q.options.length >= 2 && q.options.length <= 4)) err("선택지는 2~4개여야 합니다.");
          if (!(q.answer >= 0 && q.answer < q.options.length)) err("정답 번호가 선택지 범위를 벗어났습니다.");
        });
        let pin;
        do pin = String(Math.floor(Math.random() * 1e6)).padStart(6, "0"); while (S.some((x) => x.pin === pin));
        const s = { id: uuid(), set_id: set.id, course_id: set.course_id, week: set.week, title: set.title, pin, status: "lobby", current: -1, q_started_at: null,
          questions: qs.map((q) => ({ q: q.q, options: q.options, time: Math.max(5, Math.min(120, +q.time || 20)) })), reveal: null, created_by: user.id, created_at: iso() };
        W("quiz_sessions", [...S, s]);
        W("quiz_keys", [...T("quiz_keys"), { session_id: s.id, answers: qs.map((q) => ({ answer: +q.answer, explain: q.explain || "" })) }]);
        changed("quiz_sessions", s); return s;
      }
      if (name === "quiz_join") {
        const s = S.filter((x) => x.pin === String(a.pin || "").trim() && x.status !== "ended").sort((x, y) => (x.created_at < y.created_at ? 1 : -1))[0];
        if (!s) err("진행 중인 퀴즈가 없습니다. PIN을 확인해 주세요.");
        const nm = String(a.name || "").trim(), sid = String(a.sid || "").trim();
        if (!/^[가-힣a-zA-Z\s.\-]{2,30}$/.test(nm)) err("성명은 한글 또는 영문 2~30자로 입력해 주세요.");
        const c = App.courseById(s.course_id, true) || {}; const ap = c.application || {};
        let re; try { re = new RegExp(ap.studentIdPattern || "^\\d{10}$"); } catch (x) { re = /^\d{10}$/; }
        if (!re.test(sid)) err(`학번 형식이 올바르지 않습니다. (${ap.studentIdHint || "형식 확인"})`);
        const P = T("quiz_players");
        let p = P.find((x) => x.session_id === s.id && x.sid === sid);
        if (p) {
          if (!a.token || p.token !== a.token) err("이미 입장한 학번입니다. 처음 입장한 기기에서 계속해 주세요.");
          p.name = nm; W("quiz_players", P);
        } else {
          if (P.filter((x) => x.session_id === s.id).length >= 300) err("참가 인원(300명)이 가득 찼습니다.");
          p = { id: uuid(), session_id: s.id, name: nm, sid, token: uuid(), score: 0, streak: 0, created_at: iso() };
          W("quiz_players", [...P, p]);
        }
        changed("quiz_players", p);
        return { player: p.id, token: p.token, pin: s.pin, title: s.title, name: p.name };
      }
      if (name === "quiz_answer") {
        const P = T("quiz_players");
        const p = P.find((x) => x.id === a.player && x.token === a.token);
        if (!p) err("입장 정보가 없습니다. 다시 입장해 주세요.");
        const s = S.find((x) => x.id === p.session_id);
        if (s.status !== "question" || s.current !== a.q) err("지금은 답할 수 없습니다.");
        const q = s.questions[a.q], lim = q.time, el = (ms() - Date.parse(s.q_started_at)) / 1000;
        if (el > lim + 1.5) err("시간이 끝났습니다.");
        if (!(a.choice >= 0 && a.choice < q.options.length)) err("잘못된 선택지입니다.");
        const A = T("quiz_answers");
        if (A.some((x) => x.player_id === p.id && x.q === a.q)) err("이미 답했습니다.");
        const key = (T("quiz_keys").find((k) => k.session_id === s.id) || { answers: [] }).answers[a.q] || {};
        const ok = a.choice === key.answer;
        const st = ok ? p.streak + 1 : 0;
        const pts = ok ? Math.round(1000 * (1 - Math.min(el, lim) / lim / 2)) + Math.min(300, Math.max(0, st - 1) * 100) : 0;
        W("quiz_answers", [...A, { id: uuid(), session_id: s.id, player_id: p.id, q: a.q, choice: a.choice, correct: ok, points: pts, ms: Math.round(Math.min(el, lim) * 1000), created_at: iso() }]);
        p.score += pts; p.streak = st; W("quiz_players", P);
        changed("quiz_answers", { course_id: s.course_id });
        return { ok: true };
      }
      if (name === "quiz_control") {
        if (!isAdmin()) err("관리자만 사용할 수 있습니다.");
        const s = S.find((x) => x.id === a.session);
        if (!s) err("퀴즈를 찾을 수 없습니다.");
        const n = s.questions.length;
        if (a.action === "next") {
          if (s.status === "question") err("먼저 정답을 공개해 주세요.");
          if (s.current + 1 >= n) Object.assign(s, { status: "ended", ended_at: iso() });
          else Object.assign(s, { status: "question", current: s.current + 1, q_started_at: new Date(ms()).toISOString(), reveal: null });
        } else if (a.action === "reveal") {
          if (s.status !== "question") return s;
          const key = (T("quiz_keys").find((k) => k.session_id === s.id) || { answers: [] }).answers[s.current] || {};
          const A = T("quiz_answers").filter((x) => x.session_id === s.id && x.q === s.current);
          Object.assign(s, { status: "reveal", reveal: { answer: key.answer, explain: key.explain || "", counts: s.questions[s.current].options.map((_, i) => A.filter((x) => x.choice === i).length) } });
        } else if (a.action === "end") Object.assign(s, { status: "ended", ended_at: iso() });
        else err("알 수 없는 동작입니다.");
        return save(s);
      }
      if (name === "quiz_state") {
        const s = S.filter((x) => x.pin === String(a.pin || "").trim()).sort((x, y) => (x.created_at < y.created_at ? 1 : -1))[0];
        if (!s) err("퀴즈를 찾을 수 없습니다. PIN을 확인해 주세요.");
        const adm = isAdmin();
        const P = T("quiz_players").filter((x) => x.session_id === s.id);
        const p = a.player ? P.find((x) => x.id === a.player && x.token === a.token) : null;
        const A = T("quiz_answers").filter((x) => x.session_id === s.id);
        const out = { id: adm ? s.id : null, title: s.title, pin: s.pin, status: s.status, current: s.current, total: s.questions.length, players: P.length };
        if (s.status === "question" || s.status === "reveal") {
          const q = s.questions[s.current];
          Object.assign(out, { question: q, remaining_ms: Math.max(0, Math.round((q.time - (ms() - Date.parse(s.q_started_at)) / 1000) * 1000)), answered: A.filter((x) => x.q === s.current).length });
        }
        if (s.status === "reveal") out.reveal = s.reveal;
        const rankRows = P.slice().sort((x, y) => y.score - x.score || (x.created_at > y.created_at ? 1 : -1));
        if ((adm || p) && (s.status === "reveal" || s.status === "ended")) out.top = rankRows.slice(0, 5).map((x) => ({ name: x.name, score: x.score }));
        if (adm && s.status === "lobby") out.names = P.slice().sort((x, y) => (x.created_at > y.created_at ? 1 : -1)).map((x) => x.name);
        if (p) {
          const mine = A.find((x) => x.player_id === p.id && x.q === s.current);
          const shown = s.status === "reveal" || s.status === "ended";
          out.me = { name: p.name, score: p.score, rank: P.filter((x) => x.score > p.score).length + 1, streak: p.streak, answered: !!mine,
            choice: mine ? mine.choice : null, correct: shown && mine ? mine.correct : null, points: shown && mine ? mine.points : null };
        }
        return out;
      }
      err("알 수 없는 요청입니다: " + name);
    }

    // 첫 실행: config.js의 과목을 과목 테이블로 옮김
    function seed() {
      // config.js의 과목 설정이 바뀌었으면 같은 ID의 과목 정보를 다시 반영 (신청·출석·제출 기록은 유지)
      const sig = JSON.stringify(C.courses || []);
      if (lget("seeded", false)) {
        if (lget("seedSig", null) === sig) return;
        const rows = T("courses"), secs = T("course_secrets");
        (C.courses || []).forEach((raw, i) => {
          const pk = App.packCourse(raw, i, true);
          const k = rows.findIndex((r) => r.id === raw.id);
          if (k >= 0) rows[k] = Object.assign({}, pk.course, { sort: rows[k].sort, published: rows[k].published });
          else rows.push(pk.course);
          if (!secs.some((s) => s.course_id === raw.id)) secs.push(pk.secret);
        });
        W("courses", rows); W("course_secrets", secs); lset("seedSig", sig);
        return;
      }
      lset("seedSig", sig);
      const rows = (C.courses || []).map((raw, i) => App.packCourse(raw, i, true));
      W("courses", rows.map((r) => r.course));
      W("course_secrets", rows.map((r) => r.secret));
      W("notices", (C.courses || []).flatMap((raw) => (raw.notices || []).map((n) => ({ id: uuid(), course_id: raw.id, date: n.date, title: n.title, body: n.body, pinned: !!n.pinned, created_at: iso() }))));
      lset("seeded", true);
    }

    const api = {
      mode: "demo",
      async init() { seed(); },
      async select(table, m = {}, opt = {}) {
        const p = POLICY[table] || {};
        return sortRows(T(table).filter((r) => match(r, m) && (!p.read || p.read(r))), opt.order);
      },
      async insert(table, row) {
        const p = POLICY[table] || {};
        const r = Object.assign({ id: uuid(), created_at: iso() }, row);
        if (!(p.insert ? p.insert(r) : p.write && p.write(r))) deny();
        W(table, [...T(table), r]); changed(table, r); return r;
      },
      async update(table, m, patch) {
        const p = POLICY[table] || {};
        const rows = T(table); const out = [];
        rows.forEach((r, i) => { if (match(r, m)) { if (!(p.write && p.write(r))) deny(); rows[i] = Object.assign({}, r, patch); out.push(rows[i]); } });
        W(table, rows); out.forEach((r) => changed(table, r)); return out;
      },
      async upsert(table, row, keys) {
        const p = POLICY[table] || {};
        if (!(p.write && p.write(row))) deny();
        const rows = T(table); const k = keys || ["id"];
        const i = rows.findIndex((r) => k.every((x) => r[x] === row[x]));
        const r = i >= 0 ? Object.assign({}, rows[i], row) : Object.assign({ id: uuid(), created_at: iso() }, row);
        if (i >= 0) rows[i] = r; else rows.push(r);
        W(table, rows); changed(table, r); return r;
      },
      async remove(table, m) {
        const p = POLICY[table] || {};
        const rows = T(table);
        const gone = rows.filter((r) => match(r, m));
        gone.forEach((r) => { if (!((p.del || p.write) && (p.del || p.write)(r))) deny(); });
        W(table, rows.filter((r) => !match(r, m))); gone.forEach((r) => changed(table, r)); return gone.length;
      },
      /* 서버 함수(RPC) — 운영 모드에서는 Postgres 함수가 같은 일을 합니다. */
      async rpc(name, a) {
        if (/^quiz_/.test(name)) return quizRpc(name, a || {}); // 학생은 로그인 없이 PIN으로 참여
        if (!user) throw new Error("로그인이 필요합니다.");
        if (name === "register_member") {
          const errs = Rules.memberErrors(Object.assign({}, a, { agree: true }));
          if (Object.keys(errs).length) throw new Error(Object.values(errs)[0]);
          const ms = T("members"); const k = ms.findIndex((m) => m.user_id === user.id);
          const m = Object.assign({ id: uuid(), user_id: user.id, created_at: iso() }, k >= 0 ? ms[k] : {},
            { name: a.name.trim(), university: a.university.trim(), dept: a.dept.trim(), sid: a.sid.trim(), phone: a.phone.trim(), email: user.email, updated_at: iso() });
          if (k >= 0) ms[k] = m; else ms.push(m);
          W("members", ms); changed("members", m); return m;
        }
        const course = App.courseById(a.course_id, true);
        if (!course) throw new Error("과목을 찾을 수 없습니다.");
        if (name === "apply_course") {
          const closed = Rules.applyClosed(course); if (closed) throw new Error(closed);
          if (String(a.email).toLowerCase() !== user.email) throw new Error("로그인한 이메일과 신청서의 이메일이 같아야 합니다.");
          const list = T("enrollments").filter((e) => e.course_id === course.id);
          if (list.some((e) => e.user_id === user.id)) throw new Error("이미 이 과목에 신청했습니다.");
          const errs = Rules.applyErrors(course, Object.assign({}, a, { agree: true }),{ sidTaken: list.some((e) => e.sid === a.sid) });
          if (Object.keys(errs).length) throw new Error(Object.values(errs)[0]);
          const cap = +course.application.capacity || 0;
          const approved = list.filter((e) => e.status === "승인").length;
          const status = course.application.autoApprove && (!cap || approved < cap) ? "승인" : "대기";
          const r = { id: uuid(), course_id: course.id, user_id: user.id, sid: a.sid, name: a.name, university: a.university, dept: a.dept, grade: a.grade, email: user.email, phone: a.phone, motive: a.motive, status, created_at: iso() };
          W("enrollments", [...T("enrollments"), r]); changed("enrollments", r);
          // 회원 명부 갱신 (최초 가입 일시는 유지, 인적 사항은 최신 신청서 기준)
          const ms = T("members"); const k = ms.findIndex((m) => m.user_id === user.id);
          const m = Object.assign({ id: uuid(), user_id: user.id, created_at: iso() }, k >= 0 ? ms[k] : {}, { name: a.name, university: a.university, dept: a.dept, sid: a.sid, phone: a.phone, email: user.email, updated_at: iso() });
          if (k >= 0) ms[k] = m; else ms.push(m);
          W("members", ms); changed("members", m);
          return r;
        }
        if (!enrolled(course.id, "승인")) throw new Error("수강이 승인된 과목에서만 이용할 수 있습니다.");
        if (name === "check_in") {
          const s = course.sessions.find((x) => x.key === a.session_key);
          const t = now();
          if (!s || s.cancelled) throw new Error("출석할 수 있는 수업이 아닙니다.");
          if (t < new Date(s.start - course.attendance.openBeforeMin * 60000) || t > s.end) throw new Error("지금은 출석 체크 시간이 아닙니다.");
          const sec = (T("course_secrets").find((x) => x.course_id === course.id) || {}).data || {};
          const code = (sec.sessionCodes || {})[s.key] || sec.defaultCode || "";
          if (course.attendance.requireCode && String(a.code || "").trim().toUpperCase() !== String(code).toUpperCase()) throw new Error("출석 코드가 올바르지 않습니다.");
          const rows = T("attendance");
          if (rows.some((r) => r.course_id === course.id && r.user_id === user.id && r.session_key === s.key)) throw new Error("이미 출석 체크했습니다.");
          const late = t > new Date(s.start.getTime() + course.attendance.lateAfterMin * 60000);
          const r = { id: uuid(), course_id: course.id, user_id: user.id, session_key: s.key, at: t.toISOString(), status: late ? "지각" : "출석", created_at: iso() };
          W("attendance", [...rows, r]); changed("attendance", r); return r;
        }
        if (name === "submit_assignment") {
          const as = course.assignments.find((x) => x.id === a.assignment_id);
          const err = Rules.submitError(as, a.checks, now()); if (err) throw new Error(err);
          const rows = T("submissions");
          const i = rows.findIndex((r) => r.course_id === course.id && r.user_id === user.id && r.assignment_id === as.id);
          const r = Object.assign({ id: uuid(), created_at: iso(), count: 0 }, i >= 0 ? rows[i] : {}, {
            course_id: course.id, user_id: user.id, assignment_id: as.id, file_path: a.file_path, file_name: a.file_name, size: a.size, mime: a.mime,
            checks: a.checks, at: iso(), late: now() > as.dueDate,
          });
          r.count = (i >= 0 ? rows[i].count || 1 : 0) + 1;
          if (i >= 0) rows[i] = r; else rows.push(r);
          W("submissions", rows); changed("submissions", r); return r;
        }
        if (name === "cast_vote") {
          const poll = (course.polls || []).find((p) => p.id === a.poll_id);
          if (!poll || poll.open === false) throw new Error("마감된 투표입니다.");
          if (!(a.option >= 0 && a.option < poll.options.length)) throw new Error("잘못된 선택지입니다.");
          const rows = T("poll_votes").filter((v) => !(v.course_id === course.id && v.poll_id === poll.id && v.user_id === user.id));
          const r = { course_id: course.id, poll_id: poll.id, user_id: user.id, option: a.option, created_at: iso() };
          W("poll_votes", [...rows, r]); changed("poll_votes", r); return r;
        }
        throw new Error("알 수 없는 요청입니다: " + name);
      },
      async upload(path, file) {
        const [cid, uid] = String(path).split("/");
        if (!user || uid !== user.id || !enrolled(cid, "승인")) deny(); // 승인된 수강생이 자기 폴더에만
        await idb.put(path, file); return path;
      },
      async fileUrl(path) {
        // 저장소 규칙과 같게: 경로 {과목}/{사용자}/… 의 사용자 본인 또는 관리자만
        if (!user || !(isAdmin() || String(path).split("/")[1] === user.id)) deny();
        const f = await idb.get(path); return f ? URL.createObjectURL(f) : null;
      },
      /* AI — 데모 모드는 규칙 기반 분석(js/ai-local.js), 운영 모드는 Edge Function(Claude) */
      async ai(payload) {
        if (!user) throw new Error("로그인이 필요합니다.");
        return App.AILocal.run(payload, { user, isAdmin: isAdmin(), enrolled: (cid) => enrolled(cid, "승인"), T, W, uuid, iso, changed });
      },
      /* 제출물·퀴즈·질의응답 AI 분석 — 데모 모드는 규칙 기반 대체 분석(js/analysis-local.js) */
      async analyze(payload) {
        if (!isAdmin()) throw new Error("관리자만 사용할 수 있습니다.");
        if (!App.AnalysisLocal) throw new Error("analysis-local.js가 로드되지 않았습니다.");
        return App.AnalysisLocal.run(payload, { user, T, W, uuid, iso, changed, idbGet: (k) => idb.get(k) });
      },
      /* AI 페이지 생성 — 데모 모드는 브라우저 안의 견본 생성기(js/studio.js). API 키는 받지도 저장하지도 않습니다. */
      async studio(payload) {
        if (!isAdmin()) throw new Error("관리자만 사용할 수 있습니다.");
        if (!App.Studio) throw new Error("studio.js가 로드되지 않았습니다.");
        return App.Studio.local(payload, { user, T, W, uuid, iso, changed });
      },
      subscribe() { return () => {}; }, // 다른 탭의 변경은 storage 이벤트로 반영
      auth: {
        user: () => user,
        async sendCode(email) {
          email = String(email).trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("올바른 이메일을 입력해 주세요.");
          const code = String(Math.floor(100000 + Math.random() * 900000));
          lset("otp", { email, code, exp: Date.now() + 10 * 60000 });
          return { demoCode: code };
        },
        async verify(email, code) {
          const o = lget("otp", null);
          email = String(email).trim().toLowerCase();
          if (!o || o.email !== email || Date.now() > o.exp || String(code).trim() !== o.code) throw new Error("인증 코드가 올바르지 않거나 만료되었습니다.");
          localStorage.removeItem(LS + "otp");
          const admins = ((C.demo && C.demo.adminEmails) || []).map((x) => x.toLowerCase());
          const profs = T("profiles");
          let p = profs.find((x) => x.email === email);
          if (!p) { p = { id: "u-" + uuid(), email, role: admins.includes(email) ? "admin" : "student", created_at: iso() }; W("profiles", [...profs, p]); }
          user = { id: p.id, email: p.email, role: p.role };
          lset("session", user);
          emit("auth", user);
          return user;
        },
        async signOut() { user = null; localStorage.removeItem(LS + "session"); emit("auth", null); },
      },
    };
    // 다른 탭에서 바뀐 내용(투표·게시글 등) 실시간 반영
    window.addEventListener("storage", (e) => {
      if (!e.key || !e.key.startsWith(LS)) return;
      if (e.key === LS + "session") { user = lget("session", null); emit("auth", user); return; }
      if (e.key.startsWith(LS + "t:")) emit("db", { table: e.key.slice(LS.length + 2) });
    });
    return api;
  }

  /* ---------- Supabase 어댑터 (운영 모드) ---------- */
  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Supabase 라이브러리를 불러오지 못했습니다.")); document.head.appendChild(s); });
  }
  function supabaseAdapter(sb) {
    let user = null;
    const ok = ({ data, error }) => { if (error) throw new Error(error.message || "서버 오류"); return data; };
    async function loadProfile(session) {
      if (!session) { user = null; return null; }
      const { data } = await sb.from("profiles").select("id,email,role").eq("id", session.user.id).maybeSingle();
      user = { id: session.user.id, email: session.user.email, role: (data && data.role) || "student" };
      return user;
    }
    const channels = {};
    return {
      mode: "supabase",
      async init() {
        const { data } = await sb.auth.getSession();
        await loadProfile(data.session);
        sb.auth.onAuthStateChange(async (_ev, session) => { const before = user && user.id; await loadProfile(session); if ((user && user.id) !== before) emit("auth", user); });
      },
      async select(table, m = {}, opt = {}) {
        let q = sb.from(table).select("*");
        Object.entries(m).forEach(([k, v]) => (q = q.eq(k, v)));
        if (opt.order) q = q.order(opt.order.replace(/^-/, ""), { ascending: !opt.order.startsWith("-") });
        return ok(await q);
      },
      async insert(table, row) { const r = ok(await sb.from(table).insert(row).select().single()); emit("db", { table, course_id: r.course_id }); return r; },
      async update(table, m, patch) { const r = ok(await sb.from(table).update(patch).match(m).select()); emit("db", { table, course_id: m.course_id }); return r; },
      async upsert(table, row, keys) { const r = ok(await sb.from(table).upsert(row, keys ? { onConflict: keys.join(",") } : undefined).select().single()); emit("db", { table, course_id: r.course_id }); return r; },
      async remove(table, m) { ok(await sb.from(table).delete().match(m)); emit("db", { table, course_id: m.course_id }); return 1; },
      async rpc(name, a) {
        const args = {}; Object.entries(a).forEach(([k, v]) => (args["p_" + k] = v)); // SQL 함수 인자는 p_ 접두어
        const r = ok(await sb.rpc(name, args));
        emit("db", { table: { apply_course: "enrollments", check_in: "attendance", submit_assignment: "submissions", cast_vote: "poll_votes", register_member: "members" }[name], course_id: a.course_id });
        return r;
      },
      async upload(path, file) { ok(await sb.storage.from("submissions").upload(path, file, { upsert: true, contentType: file.type || "application/octet-stream" })); return path; },
      async fileUrl(path) { const d = ok(await sb.storage.from("submissions").createSignedUrl(path, 600)); return d.signedUrl; },
      async ai(payload) {
        const { data, error } = await sb.functions.invoke("ai", { body: payload });
        if (error) { let msg = error.message; try { const j = await error.context.json(); msg = j.error || msg; } catch (e) {} throw new Error(msg); }
        if (data && data.error) throw new Error(data.error);
        emit("db", { table: "ai_reviews", course_id: payload.course_id });
        if (payload.kind === "discussion_classify") emit("db", { table: "posts", course_id: payload.course_id });
        return data;
      },
      async analyze(payload) {
        const { data, error } = await sb.functions.invoke("analyze", { body: payload });
        if (error) { let msg = error.message; try { const j = await error.context.json(); msg = j.error || msg; } catch (e) {} throw new Error(msg); }
        if (data && data.error) throw new Error(data.error);
        emit("db", { table: "ai_analyses", course_id: payload.course_id });
        if (payload.action === "qna") emit("db", { table: "questions", course_id: payload.course_id });
        return data;
      },
      async studio(payload) {
        const { data, error } = await sb.functions.invoke("studio", { body: payload });
        if (error) { let msg = error.message; try { const j = await error.context.json(); msg = j.error || msg; } catch (e) {} throw new Error(msg); }
        if (data && data.error) throw new Error(data.error);
        if (/generate|image/.test(payload.action)) emit("db", { table: "pages" });
        return data;
      },
      subscribe(table, courseId) {
        const key = table + ":" + courseId;
        if (channels[key]) return () => {};
        channels[key] = sb.channel("rt-" + key)
          .on("postgres_changes", { event: "*", schema: "public", table, filter: `course_id=eq.${courseId}` }, () => emit("db", { table, course_id: courseId }))
          .subscribe();
        return () => { sb.removeChannel(channels[key]); delete channels[key]; };
      },
      auth: {
        user: () => user,
        async sendCode(email) { ok(await sb.auth.signInWithOtp({ email: String(email).trim().toLowerCase(), options: { shouldCreateUser: true } })); return {}; },
        async verify(email, code) { const d = ok(await sb.auth.verifyOtp({ email: String(email).trim().toLowerCase(), token: String(code).trim(), type: "email" })); await loadProfile(d.session); emit("auth", user); return user; },
        async signOut() { await sb.auth.signOut(); user = null; emit("auth", null); },
      },
    };
  }

  /* ---------- 초기화 ---------- */
  App.Rules = Rules;
  App.ready = (async () => {
    let db;
    if (wantSupabase) {
      try {
        if (!window.supabase) await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
        db = supabaseAdapter(window.supabase.createClient(BK.supabaseUrl, BK.supabaseAnonKey));
      } catch (e) {
        // 운영 설정이 있는데 연결이 안 되면 데모로 넘어가지 않습니다(데이터가 섞이지 않도록).
        App.bootError = "서버에 연결하지 못했습니다: " + e.message;
        throw e;
      }
    } else {
      db = demoAdapter();
    }
    App.db = db;
    App.auth = db.auth;
    await db.init();
    await App.loadCourses();
    await App.loadMine();
  })().catch((e) => { console.error(e); App.bootError = e.message; });
})();
