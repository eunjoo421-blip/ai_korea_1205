/* 과목별 월간 달력: 수업·휴강·과제 마감 표시, 날짜 클릭 시 상세 */
(function () {
  "use strict";
  const { $, esc, ymd, addDays, sameDay, hm, fmtFull, now, course, on, emit, dueHTML } = App;
  const root = $("#calendarApp");
  if (!root) return;
  let view = null, selected = null, shownCourse = null;

  function eventsMap(c) {
    const map = {};
    const add = (k, ev) => (map[k] = map[k] || []).push(ev);
    c.sessions.forEach((s) => add(s.key, s.cancelled ? { type: "cancel", s } : { type: "class", s }));
    c.assignments.forEach((a) => add(ymd(a.dueDate), { type: "due", a }));
    Object.values(map).forEach((list) => list.sort((x, y) => (x.s ? x.s.start : x.a.dueDate) - (y.s ? y.s.start : y.a.dueDate)));
    return map;
  }

  function initialView(c) {
    const t = now();
    const base = t >= new Date(c.firstDate.getFullYear(), c.firstDate.getMonth(), 1) && t <= addDays(c.lastDate, 1) ? t : c.firstDate;
    return new Date(base.getFullYear(), base.getMonth(), 1);
  }

  function pillHTML(ev) {
    if (ev.type === "class") return `<span class="cal-ev cal-ev--class">${ev.s.week}주차 수업</span>`;
    if (ev.type === "cancel") return `<span class="cal-ev cal-ev--cancel">휴강</span>`;
    return `<span class="cal-ev cal-ev--due">마감 · ${esc(ev.a.title)}</span>`;
  }

  function detailHTML(c, key, list) {
    const d = App.parseDate(key);
    const items = (list || []).map((ev) => {
      if (ev.type === "class") return `
        <li class="cal-detail__item cal-detail__item--class">
          <span class="cal-detail__tag">${ev.s.week}주차 수업</span>
          <b>${esc(ev.s.title)}</b>
          <span>🕑 ${hm(ev.s.start)}~${hm(ev.s.end)} · 📍 ${esc(ev.s.location || "추후 공지")}</span>
          <button class="link-btn" data-week="${ev.s.week}">주차 상세 보기 →</button>
        </li>`;
      if (ev.type === "cancel") return `
        <li class="cal-detail__item cal-detail__item--cancel">
          <span class="cal-detail__tag">휴강</span><b>${ev.s.week}주차 수업 휴강</b><span>${esc(ev.s.cancelled)}</span>
        </li>`;
      const done = App.my.cid === c.id && App.my.subs[ev.a.id];
      return `
        <li class="cal-detail__item cal-detail__item--due">
          <span class="cal-detail__tag">과제 마감 ${hm(ev.a.dueDate)}</span>
          <b>${esc(ev.a.title)}</b>
          <span>${done ? "✅ 제출 완료" : dueHTML(ev.a.dueDate)}</span>
          <button class="link-btn" data-submit="${esc(ev.a.id)}">${done ? "제출 내역 보기" : "제출하기"} →</button>
        </li>`;
    }).join("");
    return `<h4 class="cal-detail__date">${fmtFull(d)}</h4>
      ${items ? `<ul class="cal-detail__list">${items}</ul>` : '<p class="muted">이 날은 일정이 없습니다.</p>'}`;
  }

  function render() {
    const c = course();
    if (!c) { root.innerHTML = ""; return; }
    if (shownCourse !== c.id) { view = initialView(c); selected = null; shownCourse = c.id; }
    const map = eventsMap(c);
    const y = view.getFullYear(), m = view.getMonth();
    const first = new Date(y, m, 1);
    const gridStart = addDays(first, -first.getDay());
    const lastDay = new Date(y, m + 1, 0);
    const cells = Math.ceil((first.getDay() + lastDay.getDate()) / 7) * 7;
    const today = now();

    if (!selected || App.parseDate(selected).getMonth() !== m || App.parseDate(selected).getFullYear() !== y) {
      // 선택일 기본값: 이번 달에 오늘이 있으면 오늘, 아니면 그 달의 첫 일정
      const firstEv = Object.keys(map).sort().find((k) => k.startsWith(`${y}-${App.pad(m + 1)}`));
      selected = today.getMonth() === m && today.getFullYear() === y ? ymd(today) : firstEv || ymd(first);
    }

    let grid = "";
    for (let i = 0; i < cells; i++) {
      const d = addDays(gridStart, i), k = ymd(d), evs = map[k] || [];
      const cls = ["cal__cell", d.getMonth() !== m ? "is-other" : "", sameDay(d, today) ? "is-today" : "", k === selected ? "is-selected" : "",
        d.getDay() === 0 ? "is-sun" : "", d.getDay() === 6 ? "is-sat" : "", evs.length ? "has-ev" : ""].join(" ");
      const label = `${d.getMonth() + 1}월 ${d.getDate()}일${evs.length ? `, 일정 ${evs.length}개` : ""}`;
      grid += `<button class="${cls}" data-date="${k}" aria-label="${label}" aria-pressed="${k === selected}">
        <span class="cal__num">${d.getDate()}</span>
        <span class="cal__evs">${evs.slice(0, 2).map(pillHTML).join("")}${evs.length > 2 ? `<span class="cal-ev cal-ev--more">+${evs.length - 2}</span>` : ""}</span>
        <span class="cal__dots">${evs.map((ev) => `<i class="dot dot--${ev.type}"></i>`).join("")}</span>
      </button>`;
    }

    root.innerHTML = `
      <div class="cal-wrap">
        <div class="cal card">
          <div class="cal__bar">
            <button class="cal__nav" data-nav="-1" aria-label="이전 달">‹</button>
            <h3 class="cal__title">${y}년 ${m + 1}월</h3>
            <button class="cal__nav" data-nav="1" aria-label="다음 달">›</button>
            <button class="link-btn cal__today" data-nav="today">오늘</button>
          </div>
          <div class="cal__legend">
            <span><i class="dot dot--class"></i>수업</span><span><i class="dot dot--due"></i>과제 마감</span><span><i class="dot dot--cancel"></i>휴강</span>
          </div>
          <div class="cal__week">${App.DAYS.map((d, i) => `<span class="${i === 0 ? "is-sun" : i === 6 ? "is-sat" : ""}">${d}</span>`).join("")}</div>
          <div class="cal__grid">${grid}</div>
        </div>
        <aside class="cal-detail card" aria-live="polite">${detailHTML(c, selected, map[selected])}</aside>
      </div>`;
  }

  root.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-nav]");
    if (nav) {
      if (nav.dataset.nav === "today") { const t = now(); view = new Date(t.getFullYear(), t.getMonth(), 1); selected = ymd(t); }
      else { view = new Date(view.getFullYear(), view.getMonth() + +nav.dataset.nav, 1); selected = null; }
      render();
      return;
    }
    const cell = e.target.closest("[data-date]");
    if (cell) {
      selected = cell.dataset.date;
      const d = App.parseDate(selected);
      if (d.getMonth() !== view.getMonth()) view = new Date(d.getFullYear(), d.getMonth(), 1);
      render();
      if (window.innerWidth < 900) $(".cal-detail", root).scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
    const wk = e.target.closest("[data-week]");
    if (wk) { emit("openWeek", +wk.dataset.week); return; }
    const sb = e.target.closest("[data-submit]");
    if (sb) emit("openAssignment", sb.dataset.submit);
  });

  on("course", render);
  on("mine", render);
  App.ready.then(render);
})();
