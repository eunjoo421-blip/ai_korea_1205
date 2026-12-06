/* AI 페이지 생성 공용 모듈 (관리자 화면·page.html 공통)
 * - 이미지 스타일 프리셋과 프롬프트 조립 규칙 (서버 supabase/functions/studio 와 같은 규칙)
 * - 생성된 페이지를 화면에 그리는 renderPage (모든 글자는 escape, 링크·이미지 주소는 허용 목록만)
 * - 데모 모드용 견본 생성기 local(): 외부 API를 부르지 않고, API 키도 받지 않습니다. */
(function () {
  "use strict";
  const App = window.App;
  const esc = App.esc;

  const DEFAULTS = {
    textProvider: "anthropic",
    textModel: { anthropic: "claude-opus-5-5", openai: "gpt-4.1" },
    imageModel: "gpt-image-1",
    imageStyle: {
      preset: "mixed", photoRatio: 60, illustStyle: "flat", palette: "brand",
      mood: "밝고 따뜻한, 희망찬", setting: "한국 대학의 밝은 강의실, 교사와 대학원생",
      ratio: "1536x1024", quality: "medium", extra: "", avoid: "글자, 로고, 워터마크, 실존 인물",
    },
  };
  const merge = (s) => Object.assign({}, DEFAULTS, s || {}, {
    textModel: Object.assign({}, DEFAULTS.textModel, (s && s.textModel) || {}),
    imageStyle: Object.assign({}, DEFAULTS.imageStyle, (s && s.imageStyle) || {}),
  });

  /* 화면 표시용 선택지 */
  const PRESETS = [
    { id: "mixed", icon: "🖼️✏️", label: "실사 + 일러스트", desc: "실제 사진 위에 손그림 아이콘·말풍선·화살표를 겹친 콜라주" },
    { id: "photo", icon: "📷", label: "실사", desc: "자연광의 사실적인 사진" },
    { id: "illustration", icon: "🎨", label: "일러스트", desc: "그림체로 표현한 이미지" },
  ];
  const ILLUST_STYLES = [
    { id: "flat", label: "플랫 벡터" }, { id: "watercolor", label: "수채화" }, { id: "line", label: "라인 아트" }, { id: "3d", label: "3D 클레이" },
  ];
  const PALETTES = [
    { id: "brand", label: "벚꽃 분홍·보라 (사이트 색)", colors: ["#ec6fa3", "#9b6bdf", "#fff5f8"] },
    { id: "warm", label: "따뜻한 피치·코랄", colors: ["#f59e7b", "#f7c59f", "#fff7ef"] },
    { id: "cool", label: "차분한 하늘·민트", colors: ["#6aa9e9", "#7fd6c2", "#f2f8fb"] },
    { id: "mono", label: "무채색 + 분홍 포인트", colors: ["#6b6b78", "#ec6fa3", "#f6f6f8"] },
  ];
  const RATIOS = [{ id: "1536x1024", label: "가로형 3:2" }, { id: "1024x1024", label: "정사각 1:1" }, { id: "1024x1536", label: "세로형 2:3" }];
  const QUALITIES = [{ id: "low", label: "빠름(low)" }, { id: "medium", label: "보통(medium)" }, { id: "high", label: "고화질(high)" }];

  const ILLUST = {
    flat: "clean flat vector illustration with simple rounded shapes and soft gradients",
    watercolor: "soft watercolor illustration with gentle washes and subtle paper texture",
    line: "minimal line-art illustration with thin outlines and light color fills",
    "3d": "soft 3D clay-style illustration with rounded, friendly forms",
  };
  const PALETTE_TEXT = {
    brand: "cherry-blossom pink (#ec6fa3) and lavender purple (#9b6bdf) accents on a soft white background",
    warm: "warm peach, coral and cream tones",
    cool: "calm sky blue, mint and soft gray tones",
    mono: "neutral monochrome tones with a single pink accent",
  };
  const clip = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
  function buildImagePrompt(st, subject) {
    st = Object.assign({}, DEFAULTS.imageStyle, st || {});
    const r = Math.min(90, Math.max(10, Math.round(+st.photoRatio || 60)));
    const il = ILLUST[st.illustStyle] || ILLUST.flat;
    const style = st.preset === "photo"
      ? "Photorealistic photograph, natural soft lighting, realistic textures, shallow depth of field, 35mm lens."
      : st.preset === "illustration"
        ? il[0].toUpperCase() + il.slice(1) + "."
        : `Mixed-media image: a photorealistic photograph (about ${r}% of the composition) combined with ${il} overlays (about ${100 - r}%) — hand-drawn icons, doodles, arrows and speech bubbles layered over the real scene. Collage style; the photo and the illustration are clearly distinguishable yet harmonious.`;
    return [
      style,
      `Subject: ${clip(subject, 400)}.`,
      st.setting ? `Setting: ${clip(st.setting, 200)}.` : "",
      st.mood ? `Mood: ${clip(st.mood, 120)}.` : "",
      `Color palette: ${PALETTE_TEXT[st.palette] || PALETTE_TEXT.brand}.`,
      st.extra ? `Additional direction: ${clip(st.extra, 300)}.` : "",
      `Avoid: ${clip(st.avoid || "text, logos, watermarks", 200)}. Do not render any letters or words in the image.`,
    ].filter(Boolean).join(" ");
  }
  const styleLabel = (st) => {
    st = Object.assign({}, DEFAULTS.imageStyle, st || {});
    const p = PRESETS.find((x) => x.id === st.preset) || PRESETS[0];
    const il = (ILLUST_STYLES.find((x) => x.id === st.illustStyle) || ILLUST_STYLES[0]).label;
    return p.id === "photo" ? "실사" : p.id === "illustration" ? `일러스트 · ${il}` : `실사 ${st.photoRatio}% + 일러스트(${il}) ${100 - st.photoRatio}%`;
  };

  /* ---------- 안전한 주소만 허용 ---------- */
  const safeImg = (u) => {
    u = String(u || "");
    if (/^https:\/\/[^\s"'<>]+$/i.test(u)) return u;
    if (/^data:image\/(png|jpeg|webp|svg\+xml);/i.test(u)) return u;
    return "";
  };
  const CTA_TARGETS = { "#apply": "수강 신청", "#curriculum": "커리큘럼", "#classroom": "내 강의실", "#calendar": "달력", "": "버튼 없음" };

  /* ---------- 페이지 그리기 ---------- */
  function renderPage(row, opt = {}) {
    const d = (row && row.data) || {};
    const img = safeImg(row.image_url);
    const target = Object.prototype.hasOwnProperty.call(CTA_TARGETS, d.cta_target) ? d.cta_target : "#apply";
    const href = (opt.base || "index.html") + target;
    return `<article class="gp">
      <header class="gp-hero ${img ? "" : "gp-hero--noimg"}">
        <div class="gp-hero__text">
          ${d.badge ? `<span class="badge">${esc(d.badge)}</span>` : ""}
          <h1 class="gp-hero__title">${esc(d.title || row.title)}</h1>
          ${d.subtitle ? `<p class="gp-hero__subtitle">${esc(d.subtitle)}</p>` : ""}
          ${d.summary ? `<p class="gp-hero__summary">${esc(d.summary)}</p>` : ""}
          ${target && d.cta_label ? `<a class="btn btn--primary" href="${esc(href)}">${esc(d.cta_label)} →</a>` : ""}
        </div>
        ${img ? `<figure class="gp-hero__fig"><img src="${esc(img)}" alt="${esc(d.image_alt || "")}" loading="lazy" /></figure>` : ""}
      </header>
      ${(d.highlights || []).length ? `<ul class="gp-highlights">${d.highlights.map((h) => `<li><small>${esc(h.label)}</small><b>${esc(h.value)}</b></li>`).join("")}</ul>` : ""}
      <div class="gp-sections">${(d.sections || []).map((s, i) => `<section class="gp-section card">
        <span class="gp-section__no">${String(i + 1).padStart(2, "0")}</span>
        <h2>${esc(s.heading)}</h2><p>${esc(s.body)}</p>
        ${(s.bullets || []).filter(Boolean).length ? `<ul class="bullet">${s.bullets.filter(Boolean).map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}
      </section>`).join("")}</div>
      ${target && d.cta_label ? `<div class="gp-cta"><a class="btn btn--primary" href="${esc(href)}">${esc(d.cta_label)} →</a></div>` : ""}
    </article>`;
  }

  /* =====================================================================
   * 데모 모드 견본 생성기 (외부 호출 없음)
   * ===================================================================== */
  let seedN = 1;
  const rnd = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

  // 스타일 설정을 반영한 견본 이미지(SVG). 실제 운영 모드에서는 OpenAI 이미지 API가 그립니다.
  function sampleImage(st, seed) {
    st = Object.assign({}, DEFAULTS.imageStyle, st || {});
    const [W, H] = st.ratio.split("x").map((n) => Math.round(+n / 4));
    const pal = (PALETTES.find((p) => p.id === st.palette) || PALETTES[0]).colors;
    const R = rnd(seed || seedN++ * 7919);
    const photoW = st.preset === "photo" ? W : st.preset === "illustration" ? 0 : Math.round((W * (+st.photoRatio || 60)) / 100);
    const il = st.illustStyle;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}">
      <defs>
        <filter id="blur"><feGaussianBlur stdDeviation="${Math.round(W / 60)}"/></filter>
        <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" result="n"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 .08"/></feComponentTransfer><feBlend in="SourceGraphic" mode="multiply"/></filter>
        <filter id="wc"><feTurbulence baseFrequency=".03" numOctaves="3" seed="${Math.round(R() * 99)}"/><feDisplacementMap in="SourceGraphic" scale="8"/></filter>
        <filter id="sh"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-opacity=".25"/></filter>
        <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdf6ef"/><stop offset="1" stop-color="#e9dfd6"/></linearGradient>
        <linearGradient id="ill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal[2]}"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
        <clipPath id="photoClip"><rect width="${photoW}" height="${H}"/></clipPath>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#ill)"/>`;
    // 실사 영역 — 흐린 창빛·책상·사람 실루엣으로 사진 느낌을 흉내
    if (photoW > 0) {
      s += `<g clip-path="url(#photoClip)" filter="url(#grain)"><rect width="${W}" height="${H}" fill="url(#sky)"/>
        <g filter="url(#blur)" opacity=".9">
          <rect x="${W * 0.05}" y="${H * 0.08}" width="${W * 0.28}" height="${H * 0.45}" fill="#fffdf8"/>
          <rect x="${W * 0.38}" y="${H * 0.08}" width="${W * 0.28}" height="${H * 0.45}" fill="#fffaf2"/>
          <ellipse cx="${W * 0.3}" cy="${H * 0.62}" rx="${W * 0.1}" ry="${H * 0.2}" fill="#7a6a72"/>
          <circle cx="${W * 0.3}" cy="${H * 0.38}" r="${H * 0.09}" fill="#c7a593"/>
          <ellipse cx="${W * 0.55}" cy="${H * 0.66}" rx="${W * 0.09}" ry="${H * 0.18}" fill="${pal[1]}" opacity=".75"/>
          <circle cx="${W * 0.55}" cy="${H * 0.44}" r="${H * 0.08}" fill="#b89482"/>
          <rect x="0" y="${H * 0.74}" width="${W}" height="${H * 0.3}" fill="#a88a76"/>
          <rect x="${W * 0.4}" y="${H * 0.68}" width="${W * 0.16}" height="${H * 0.08}" rx="4" fill="#40404a"/>
        </g>
        <rect width="${W}" height="${H}" fill="${pal[0]}" opacity=".08"/></g>`;
      if (photoW < W) s += `<line x1="${photoW}" y1="0" x2="${photoW}" y2="${H}" stroke="#fff" stroke-width="3" stroke-dasharray="6 5"/>`;
    }
    // 일러스트 요소
    const stroke = il === "line" ? `fill="none" stroke="${pal[1]}" stroke-width="2.5"` : "";
    const fill = (c) => (il === "line" ? `fill="#fff" stroke="${c}" stroke-width="2.5"` : `fill="${c}"`);
    const fx = il === "watercolor" ? ' filter="url(#wc)" opacity=".85"' : il === "3d" ? ' filter="url(#sh)"' : "";
    const x0 = st.preset === "photo" ? -1 : st.preset === "illustration" ? W * 0.1 : Math.max(photoW * 0.55, W * 0.35);
    if (x0 >= 0) {
      const bx = Math.min(x0, W * 0.62);
      s += `<g${fx}>
        <rect x="${bx}" y="${H * 0.14}" width="${W * 0.3}" height="${H * 0.36}" rx="16" ${fill("#ffffff")} ${il === "line" ? "" : 'stroke="' + pal[1] + '" stroke-width="2"'}/>
        <circle cx="${bx + W * 0.15}" cy="${H * 0.32}" r="${H * 0.1}" ${fill(pal[1])}/>
        <path d="M${bx + W * 0.11} ${H * 0.32} h${W * 0.08} M${bx + W * 0.15} ${H * 0.27} v${H * 0.1}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
        <path d="M${bx + W * 0.02} ${H * 0.62} q${W * 0.06} -${H * 0.12} ${W * 0.16} -${H * 0.08}" ${stroke || `fill="none" stroke="${pal[0]}" stroke-width="3"`} stroke-dasharray="5 4" stroke-linecap="round"/>
        <rect x="${bx + W * 0.04}" y="${H * 0.6}" width="${W * 0.16}" height="${H * 0.14}" rx="14" ${fill(pal[0])}/>
        <path d="M${bx + W * 0.07} ${H * 0.74} l-6 14 l18 -14" ${fill(pal[0])}/>
        <circle cx="${bx + W * 0.08}" cy="${H * 0.67}" r="3.5" fill="#fff"/><circle cx="${bx + W * 0.12}" cy="${H * 0.67}" r="3.5" fill="#fff"/><circle cx="${bx + W * 0.16}" cy="${H * 0.67}" r="3.5" fill="#fff"/>
        ${[0, 1, 2].map((k) => `<path d="M${bx + W * (0.24 + k * 0.035)} ${H * (0.86 - k * 0.1)} v-${H * (0.06 + k * 0.05)}" stroke="${pal[k % 2]}" stroke-width="${W / 60}" stroke-linecap="round"/>`).join("")}
        <path d="M${W * 0.08} ${H * 0.1} l6 12 l12 2 l-9 8 l2 13 l-11 -7 l-11 7 l2 -13 l-9 -8 l12 -2 z" ${fill(pal[2] === "#ffffff" ? pal[0] : "#ffd166")}/>
      </g>`;
    }
    s += `<rect x="${W - 74}" y="${H - 22}" width="68" height="16" rx="8" fill="#000" opacity=".35"/><text x="${W - 40}" y="${H - 10.5}" font-size="9" text-anchor="middle" fill="#fff" font-family="sans-serif">DEMO PREVIEW</text></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
  }

  // 견본 문구 생성 (입력 내용을 정리해 섹션으로 배치)
  function samplePage(input) {
    const pts = String(input.keyPoints || "").split("\n").map((x) => x.replace(/^[-•*\d.)\s]+/, "").trim()).filter(Boolean);
    const n = Math.min(5, Math.max(2, +input.sections || 3));
    const cc = input.course_id ? App.courseById(input.course_id, true) : null;
    const c = cc ? Object.assign({ name: cc.name }, (cc.row && cc.row.data) || {}) : null; // 원본 설정값(요일은 "수" 같은 글자)
    const topic = clip(input.topic, 80);
    const groups = Array.from({ length: n }, (_, i) => pts.filter((_, k) => k % n === i));
    const heads = { course: ["과목 소개", "이렇게 배웁니다", "수업 결과물", "평가와 피드백", "수강 안내"], event: ["행사 소개", "프로그램", "참여 방법", "준비물", "문의"], notice: ["안내 내용", "세부 사항", "유의 사항", "일정", "문의"], general: ["개요", "핵심 내용", "활용 방법", "기대 효과", "더 알아보기"] }[input.pageType] || ["개요", "핵심 내용", "활용 방법", "기대 효과", "더 알아보기"];
    return {
      badge: c ? c.term || "개설 교과목" : { course: "교과목 소개", event: "행사 안내", notice: "공지", general: "소개" }[input.pageType] || "소개",
      title: topic,
      subtitle: c ? c.name : clip(input.audience ? `${input.audience}을(를) 위한 안내` : "고려대학교 영어교육학과", 60),
      summary: `${topic}에 대한 안내 페이지입니다. ${pts[0] ? pts[0] + "." : ""} (데모 모드 견본 문구 — 운영 모드에서는 AI가 작성합니다.)`,
      highlights: c
        ? [{ label: "학기", value: c.term || "-" }, { label: "시간", value: `${(c.classDays || []).join("·")} ${c.time || ""}` }, { label: "장소", value: c.location || "-" }]
        : [{ label: "대상", value: clip(input.audience || "누구나", 30) }, { label: "형식", value: { course: "교과목", event: "행사", notice: "공지", general: "소개" }[input.pageType] || "소개" }],
      sections: groups.map((g, i) => ({ heading: heads[i] || `섹션 ${i + 1}`, body: g.length ? `${g[0]}에 대해 안내합니다. 자세한 내용은 아래 항목을 참고해 주세요.` : `${topic}의 ${heads[i] || "내용"}을(를) 정리했습니다.`, bullets: g.slice(0, 4) })),
      cta_label: input.ctaTarget === "#curriculum" ? "커리큘럼 보기" : input.ctaTarget === "#classroom" ? "내 강의실 가기" : input.ctaTarget === "#calendar" ? "달력 보기" : "수강 신청하기",
      image_subject: `Graduate students and an instructor working with AI tools in a bright university classroom, topic: ${topic}`,
      image_alt: `${topic}을(를) 표현한 대표 이미지`,
    };
  }

  /* 데모 eBook 견본: 과목의 주차 계획을 정리해 서버와 같은 모양으로 만듭니다 */
  const DEPTH_N = { brief: 2, standard: 3, detailed: 4 };
  function sampleEbookMeta(cc, input) {
    const d = (cc.row && cc.row.data) || {};
    return {
      title: clip(input.topic, 120) || `${cc.name} 학습 eBook`,
      subtitle: [d.term, `${cc.weeks}주 과정`].filter(Boolean).join(" · "),
      intro: `이 eBook은 「${cc.name}」의 ${cc.weeks}주 수업을 주차별로 정리한 학습 자료입니다. 각 장은 학습 목표, 핵심 내용, 핵심 용어, 수업 활동, 성찰 질문으로 구성됩니다. 수업 전에 미리 읽고, 수업 후에는 성찰 질문으로 배운 내용을 정리해 보세요. (데모 모드 견본 원고 — 운영 모드에서는 AI가 작성합니다.)`,
      image_subject: `An open digital textbook on a tablet in a bright university classroom, course theme: ${cc.name}`,
      image_alt: `${cc.name} eBook 표지 이미지`,
    };
  }
  function sampleChapter(cc, week, depth) {
    const d = (cc.row && cc.row.data) || {};
    const w = (d.weekPlan || []).find((x) => +x.week === week) || {};
    const ph = (d.phases || []).find((p) => week >= p.weeks[0] && week <= p.weeks[1]);
    const items = (w.content || []).length ? w.content : ["주차 주제의 핵심 개념", "수업 적용 사례", "정리와 질의응답"];
    const n = DEPTH_N[depth] || 3;
    const title = w.title || `${week}주차 학습`;
    const asg = (d.assignments || []).filter((a) => +a.week === week);
    return {
      week, title,
      overview: `${w.desc || title}. ${ph ? `「${ph.name}」 단원의 한 부분입니다. ` : ""}이번 장의 중심 내용: ${items.slice(0, 2).join(", ")}.`,
      objectives: items.slice(0, Math.max(2, n)).map((t) => `「${t}」 — 핵심을 설명하고 수업에 적용할 수 있다.`),
      sections: Array.from({ length: n }, (_, i) => {
        const t = items[i % items.length];
        return { heading: t, body: `「${t}」: 이번 주차에서 다루는 중요한 내용입니다. 개념을 먼저 이해한 뒤, 실제 영어 수업에서 어떻게 활용할 수 있을지 예시와 함께 생각해 봅니다.`, bullets: i === 0 ? ["정의와 특징", "수업 적용 시 유의점"] : [] };
      }),
      key_terms: items.slice(0, Math.max(2, n)).map((t) => ({ term: clip(t, 24), definition: `${clip(t, 40)}에 관한 핵심 개념` })),
      activity: { title: asg[0] ? `연계 과제: ${asg[0].title}` : `${title} 실습`, steps: ["개인별로 핵심 내용을 정리합니다.", "모둠에서 수업 적용 아이디어를 나눕니다.", "AI 도구로 자료를 만들어 보고 정확성을 검토합니다.", "결과를 공유하고 피드백을 받습니다."].slice(0, n + 1) },
      reflection: [`${title}에서 가장 인상 깊었던 점은 무엇인가요?`, "내 수업에 적용한다면 어떤 점을 바꾸겠습니까?", "AI 활용 시 주의해야 할 점은 무엇인가요?"].slice(0, n - 1 || 1),
    };
  }

  /* 데모 퀴즈 견본: 그 주차 eBook 원고(핵심 용어·섹션)와 주차 계획으로 4지선다를 만듭니다 (운영 모드는 AI가 출제) */
  function sampleQuiz(cc, week, ch, count, time) {
    const d = (cc.row && cc.row.data) || {};
    const plan = (d.weekPlan || []);
    const w = plan.find((x) => +x.week === week) || {};
    const others = plan.filter((x) => +x.week !== week).flatMap((x) => [x.title, ...(x.content || [])]).filter(Boolean);
    const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const make = (q, right, wrongs, explain) => {
      const opts = shuffle([right, ...shuffle([...new Set(wrongs.filter((x) => x && x !== right))]).slice(0, 3)]);
      if (opts.length < 2) return null;
      return { q: clip(q, 200), options: opts.map((o) => clip(o, 80)), answer: opts.indexOf(right), explain: clip(explain, 300), time };
    };
    const out = [];
    const terms = (ch && ch.key_terms) || [];
    terms.forEach((t) => out.push(make(`「${t.term}」에 대한 설명으로 가장 알맞은 것은?`, t.definition, terms.filter((x) => x !== t).map((x) => x.definition).concat(["학생 평가에서 AI 사용을 전면 금지하는 원칙", "교사 없이 AI가 수업 전체를 진행하는 방식"]), `「${t.term}」: ${t.definition}`)));
    const items = (w.content || []).concat(ch ? (ch.sections || []).map((s) => s.heading) : []);
    const asks = [`${week}주차 「${w.title || "수업"}」에서 다룬 내용은?`, `다음 중 ${week}주차 학습 내용에 해당하는 것은?`, `${week}주차 수업 주제와 가장 관련 깊은 활동은?`];
    [...new Set(items)].forEach((it, k) => out.push(make(asks[k % asks.length], it, others, `${week}주차 학습 내용: 「${it}」`)));
    if (others.length && items.length) out.push(make(`다음 중 ${week}주차에서 다루지 않은 내용은?`, others[Math.floor(Math.random() * others.length)], items, "나머지는 모두 이번 주차에서 다룬 내용입니다."));
    const bank = [
      ["AI가 만든 영어 읽기 자료를 수업에 쓰기 전 교사가 가장 먼저 할 일은?", "내용 정확성과 수준 적합성 검토", ["바로 학생에게 배포", "분량을 두 배로 늘리기", "정답만 지우고 사용"], "AI 생성 자료는 사실 오류·수준 불일치가 있을 수 있어 교사 검토가 먼저입니다."],
      ["학생이 AI 피드백을 받은 뒤 바람직한 다음 단계는?", "피드백을 근거로 스스로 고쳐 쓰고 이유를 기록", ["AI 수정본을 그대로 제출", "피드백을 무시", "다른 AI에 같은 질문만 반복"], "AI 피드백은 학습자의 자기 수정과 성찰로 이어질 때 효과적입니다."],
      ["프롬프트에 학습자 수준(CEFR 등)을 밝히는 주된 이유는?", "결과물의 난이도를 학습자에게 맞추기 위해", ["응답 속도를 높이기 위해", "저작권을 피하기 위해", "글자 수를 줄이기 위해"], "수준 정보를 주면 어휘·문장 난이도가 조정됩니다."],
      ["수업에서 생성형 AI를 쓸 때 개인정보 보호를 위해 피해야 할 것은?", "학생 실명·성적을 그대로 입력", ["가상의 예시 문장 사용", "익명화한 글 사용", "교사가 만든 지문 사용"], "실명·성적 등 개인정보는 외부 AI 서비스에 입력하지 않습니다."],
      ["AI 말하기 연습 도구의 장점으로 가장 알맞은 것은?", "부담 없이 반복 연습할 기회 제공", ["교사의 평가를 완전히 대체", "발음 오류가 전혀 없음", "모든 학생의 동기를 보장"], "AI는 연습 기회를 늘리지만 평가·동기 부여는 교사의 역할이 큽니다."],
      ["AI 활용 과제에서 학문적 정직성을 지키는 방법은?", "AI 사용 범위와 방법을 밝히기", ["AI 사용을 숨기기", "출처 없이 붙여넣기", "다른 학생 결과물 공유"], "어디에 어떻게 AI를 썼는지 투명하게 밝히는 것이 원칙입니다."],
    ];
    shuffle(bank).forEach(([q, r, wr, ex]) => out.push(make(q, r, wr, ex)));
    return out.filter(Boolean).slice(0, count);
  }

  function local(p, ctx) {
    const { T, W, uuid, iso, changed, user } = ctx;
    const settings = merge(((T("site_settings").find((x) => x.key === "studio")) || {}).data);
    const noKey = () => { throw new Error("데모 모드에서는 API 키를 받지 않습니다. 키가 브라우저에 남지 않도록, 운영 모드(Supabase 연결)에서만 서버에 저장됩니다."); };
    switch (p.action) {
      case "status": return { demo: true, openai: { set: false, last4: "" }, anthropic: { set: false, last4: "", env: false } };
      case "set_key": case "delete_key": case "test_key": return noKey();
      case "preview_image": {
        const subject = clip(p.subject, 400) || "Graduate students and an instructor using AI tools";
        return { image_url: sampleImage(settings.imageStyle), prompt: buildImagePrompt(settings.imageStyle, subject) };
      }
      case "generate_page": {
        const input = p.input || {};
        if (!clip(input.topic, 300)) throw new Error("주제를 입력해 주세요.");
        const slug = String(input.slug || "").trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug)) throw new Error("페이지 주소는 영문 소문자·숫자·하이픈 2~61자로 입력해 주세요.");
        const rows = T("pages");
        if (rows.some((r) => r.slug === slug)) throw new Error("같은 주소의 페이지가 이미 있습니다. 다른 주소를 입력해 주세요.");
        const page = samplePage(input);
        const cta = Object.prototype.hasOwnProperty.call(CTA_TARGETS, input.ctaTarget) ? input.ctaTarget : "#apply";
        const row = {
          id: uuid(), slug, title: page.title, status: "draft", course_id: input.course_id || null, created_by: user.id,
          image_url: input.withImage ? sampleImage(settings.imageStyle) : null,
          data: Object.assign({}, page, { cta_target: cta, style: settings.imageStyle, engine: "데모 견본 생성기", image_model: input.withImage ? "데모 견본(SVG)" : null, input }),
          created_at: iso(), updated_at: iso(),
        };
        W("pages", [...rows, row]); changed("pages", row);
        return row;
      }
      case "ebook_start": {
        const input = p.input || {};
        if (!input.course_id) throw new Error("eBook으로 만들 교과목을 선택해 주세요.");
        const slug = String(input.slug || "").trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug)) throw new Error("페이지 주소는 영문 소문자·숫자·하이픈 2~61자로 입력해 주세요.");
        const rows = T("pages");
        if (rows.some((r) => r.slug === slug)) throw new Error("같은 주소의 페이지가 이미 있습니다. 다른 주소를 입력해 주세요.");
        const cc = App.courseById(input.course_id, true);
        if (!cc) throw new Error("교과목을 찾을 수 없습니다.");
        const meta = sampleEbookMeta(cc, input);
        const depth = DEPTH_N[input.depth] ? input.depth : "standard";
        const row = {
          id: uuid(), slug, title: meta.title, status: "draft", course_id: cc.id, created_by: user.id,
          image_url: input.withImage ? sampleImage(Object.assign({}, settings.imageStyle, { ratio: "1024x1536" })) : null,
          data: Object.assign({}, meta, { kind: "ebook", weeks: cc.weeks, chapters: [], depth, style: settings.imageStyle, engine: "데모 견본 생성기", image_model: input.withImage ? "데모 견본(SVG)" : null, input: Object.assign({}, input, { depth }) }),
          created_at: iso(), updated_at: iso(),
        };
        W("pages", [...rows, row]); changed("pages", row);
        return row;
      }
      case "ebook_chapters": {
        const rows = T("pages"); const i = rows.findIndex((r) => r.id === p.page_id);
        if (i < 0 || !rows[i].data || rows[i].data.kind !== "ebook") throw new Error("eBook을 찾을 수 없습니다.");
        const cc = App.courseById(rows[i].course_id, true);
        if (!cc) throw new Error("교과목을 찾을 수 없습니다.");
        const weeks = [...new Set((p.weeks || []).map(Number))].filter((w) => Number.isInteger(w) && w >= 1 && w <= cc.weeks).slice(0, 4);
        if (!weeks.length) throw new Error("만들 주차가 없습니다.");
        const got = weeks.map((w) => sampleChapter(cc, w, rows[i].data.depth));
        const chapters = [...(rows[i].data.chapters || []).filter((x) => !weeks.includes(x.week)), ...got].sort((a, b) => a.week - b.week);
        rows[i] = Object.assign({}, rows[i], { updated_at: iso(), data: Object.assign({}, rows[i].data, { chapters }) });
        W("pages", rows); changed("pages", rows[i]);
        return rows[i];
      }
      case "quiz_generate": {
        const input = p.input || {};
        const cc = App.courseById(input.course_id, true);
        if (!cc) throw new Error("교과목을 찾을 수 없습니다.");
        const week = +input.week;
        if (!(Number.isInteger(week) && week >= 1 && week <= cc.weeks)) throw new Error("주차를 선택해 주세요.");
        const count = Math.min(20, Math.max(3, +input.count || 10));
        const time = Math.min(120, Math.max(5, +input.time || 20));
        const books = T("pages").filter((r) => r.course_id === cc.id && isEbook(r)).sort((a, b) => (b.status === "published") - (a.status === "published"));
        const ch = books.map((b) => (b.data.chapters || []).find((x) => x.week === week)).find(Boolean);
        const questions = sampleQuiz(cc, week, ch, count, time);
        const wk = (((cc.row && cc.row.data) || {}).weekPlan || []).find((x) => +x.week === week);
        const row = { id: uuid(), course_id: cc.id, week, title: `${week}주차 퀴즈${wk && wk.title ? ` · ${clip(wk.title, 60)}` : ""}`, questions, created_by: user.id,
          engine: `데모 견본 생성기${ch ? " · eBook 원고 참고" : " · 주차 계획 참고"}`, created_at: iso(), updated_at: iso() };
        W("quiz_sets", [...T("quiz_sets"), row]); changed("quiz_sets", row);
        return row;
      }
      case "regenerate_image": {
        const rows = T("pages"); const i = rows.findIndex((r) => r.id === p.page_id);
        if (i < 0) throw new Error("페이지를 찾을 수 없습니다.");
        rows[i] = Object.assign({}, rows[i], { image_url: sampleImage(settings.imageStyle), updated_at: iso(), data: Object.assign({}, rows[i].data, { style: settings.imageStyle, image_subject: clip(p.subject, 400) || rows[i].data.image_subject, image_model: "데모 견본(SVG)" }) });
        W("pages", rows); changed("pages", rows[i]);
        return rows[i];
      }
    }
    throw new Error("알 수 없는 요청입니다.");
  }

  /* eBook 공용 도우미 */
  const isEbook = (row) => !!(row && row.data && row.data.kind === "ebook");
  const ebookUrl = (slug, embed) => new URL(`ebook.html?p=${encodeURIComponent(slug)}${embed ? "&embed=1" : ""}`, location.href).href;
  const embedCode = (row) =>
    `<iframe src="${ebookUrl(row.slug, true)}" title="${String(row.title || "eBook").replace(/["<>&]/g, "")}" width="100%" height="720" style="border:0;border-radius:16px;max-width:100%" loading="lazy" allow="fullscreen" allowfullscreen></iframe>`;
  const ebookProgress = (row) => {
    const total = (row.data && row.data.weeks) || 0;
    const done = ((row.data && row.data.chapters) || []).length;
    return { total, done, complete: total > 0 && done >= total };
  };

  App.Studio = { DEFAULTS, merge, PRESETS, ILLUST_STYLES, PALETTES, RATIOS, QUALITIES, CTA_TARGETS, buildImagePrompt, styleLabel, renderPage, sampleImage, local, safeImg, isEbook, ebookUrl, embedCode, ebookProgress };
})();
