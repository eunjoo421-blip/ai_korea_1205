/* =====================================================================
 * 사이트 설정 파일 (콘텐츠는 모두 이 파일 하나에서 관리합니다)
 * ---------------------------------------------------------------------
 * - 텍스트·숫자·목록을 수정한 뒤 index.html을 새로고침하면 바로 반영됩니다.
 * - 따옴표(" ") 안의 내용만 바꾸고, 쉼표(,)와 괄호는 지워지지 않게 주의하세요.
 * - [수정 필요] 표시는 실제 정보로 바꿔야 하는 예시 값입니다.
 * - 과목별 운영 정보(주차·요일·과제·공지·투표·팝업)는 맨 아래 courses 에 있습니다.
 * ===================================================================== */
window.SITE_CONFIG = {
  /* ---------- 기본 정보 ---------- */
  site: {
    title: "인공지능활용영어교수법 | 고려대학교 영어교육학과",
    university: "고려대학교",
    department: "영어교육학과",
    logoText: "AI × English Ed",
    // 버전 정보: 제목 오른쪽에 표시됩니다. 사이트를 수정할 때마다 0.01씩 올립니다.
    version: "v1.05",
    updated: "2026-12-06",
  },

  /* ---------- 상단 메뉴 (target은 각 섹션의 id와 일치해야 합니다) ---------- */
  nav: [
    { label: "소개", target: "about" },
    // 개설 교과목 드롭다운: courses에 적은 과목 ID만 표시합니다. (courses를 지우면 공개된 모든 과목 표시)
    { label: "개설 교과목", dropdown: "courses", courses: ["aispeak-2027s", "aidata-2027f"] },

    { label: "커리큘럼", target: "curriculum" },
    { label: "eBook", target: "ebook" },
    { label: "달력", target: "calendar" },
    { label: "수강 안내", target: "guide" },
    { label: "참여", target: "participate" },
    { label: "AI 학습", target: "learning" },
    { label: "FAQ", target: "faq" },
    // 관리자 화면 바로가기 (맨 오른쪽). 권한은 관리자 화면에서 서버가 확인합니다.
    { label: "관리자", href: "admin.html", icon: "🔐", className: "nav__admin" },
  ],
  navCta: { label: "내 강의실", target: "classroom" },

  /* ---------- 회원가입 (대문 페이지 섹션) ---------- */
  signup: {
    heading: "회원가입",
    lead: "이메일 인증으로 간단히 가입하고, 개설 교과목 수강 신청과 강의실 이용을 시작하세요.",
    benefits: [
      { icon: "📝", title: "빠른 수강 신청", text: "가입 정보가 수강 신청서에 자동으로 채워집니다." },
      { icon: "🏫", title: "내 강의실", text: "출석·과제 제출·공지를 한곳에서 확인합니다." },
      { icon: "🤖", title: "AI 학습 지원", text: "토론·글쓰기 피드백과 논문 검색 분석을 이용합니다." },
      { icon: "🔐", title: "비밀번호 없는 로그인", text: "이메일로 받은 6자리 인증 코드로 안전하게 로그인합니다." },
    ],
    privacy: "[필수] 회원 관리를 위한 개인정보(성명·대학·학과·학번·휴대폰 번호·이메일) 수집·이용에 동의합니다. 정보는 탈퇴 요청 시 또는 과정 종료 후 파기됩니다.",
  },

  /* ---------- 첫 화면 ---------- */
  hero: {
    badge: "2027 상반기 집중 프로그램",
    title: "인공지능활용영어교수법",
    titleEn: "AI-Assisted English Language Teaching",
    subtitle: "AI 기반 데이터 활용능력 배양",
    description:
      "생성형 AI와 교육 데이터를 활용해 영어 수업을 설계·실행·평가하는 실천적 역량을 기릅니다. 예비 영어교사가 교실에서 바로 쓸 수 있는 AI 활용 수업 모델을 직접 만들어 봅니다.",
    primaryButton: { label: "수강 신청하기", link: "#apply" },
    secondaryButton: { label: "커리큘럼 보기", link: "#curriculum" },

    /* 첫 화면 슬라이드 (모션 그래픽)
       - type "main"   : 위의 badge·title·버튼을 그대로 보여 주는 첫 장
       - type "feature": 교과목 특성 소개 (visual "orbit" = AI 도구 궤도 애니메이션)
       - type "course" : 개별 교과목 소개. courseId 의 과목 정보(학기·요일·시간·강의실)를 자동 표시
                         visual "wave" = 음파·마이크, "chart" = 막대·꺾은선 그래프
       - autoplaySec: 자동 넘김 간격(초). 0 이면 자동 넘김 없음 */
    autoplaySec: 7,
    slides: [
      { type: "main" },
      {
        type: "feature",
        visual: "orbit",
        badge: "교과목 특성",
        title: "AI와 함께 설계하는\n데이터 기반 영어 수업",
        description: "이론 강의에 그치지 않고, 매주 생성형 AI 도구를 직접 다뤄 보며 수업 설계 → 실행 → 평가의 전 과정을 실습합니다.",
        points: [
          { icon: "🤖", title: "생성형 AI 실습", text: "매주 실제 AI 도구로 수업 자료 제작" },
          { icon: "📊", title: "데이터 리터러시", text: "학습 데이터를 읽고 수업 개선에 활용" },
          { icon: "🧑‍🏫", title: "교실 적용", text: "현장에서 바로 쓰는 AI 수업 모델 완성" },
        ],
        button: { label: "커리큘럼 보기", link: "#curriculum" },
      },
      {
        type: "course",
        courseId: "aispeak-2027s",
        visual: "wave",
        badge: "개설 교과목 ①",
        title: "AI 기반 영어\n말하기·발음 지도",
        description: "음성 인식·합성과 AI 대화 파트너를 활용해 학습자의 발음·유창성을 진단하고 맞춤형 말하기 수업을 설계합니다.",
        points: ["음성 인식으로 발음 오류 진단", "AI 대화 파트너 롤플레이 설계", "말하기 평가 루브릭 제작"],
      },
      {
        type: "course",
        courseId: "aidata-2027f",
        visual: "chart",
        badge: "개설 교과목 ②",
        title: "교육 데이터 분석과\n영어 평가",
        description: "학습자 데이터를 수집·시각화하고 AI로 분석해, 근거에 기반한 영어 평가 문항과 피드백을 설계합니다.",
        points: ["성취도 데이터 시각화", "AI 활용 문항 분석", "데이터 기반 피드백 설계"],
      },
    ],
  },

  /* ---------- 강의 개요 (일정·시간·수업 방식·대상) ---------- */
  overview: {
    heading: "강의 소개",
    lead:
      "이론 강의와 실습 워크숍을 결합한 15주 과정으로, 매주 AI 도구를 활용한 영어 수업 활동을 설계하고 동료 피드백을 통해 개선합니다.",
    items: [
      { icon: "📅", label: "일정", value: "2027년 3월 5일 ~ 6월 11일 (15주)" },
      { icon: "⏰", label: "시간", value: "매주 금요일 08:10 ~ 09:40" },
      { icon: "💻", label: "수업 방식", value: "대면강의" },
      { icon: "🎓", label: "대상", value: "교육대학원 영어교육전공 대학원생" },
    ],
  },

  /* ---------- 통계 ----------
   * 비워 두면 숫자 통계 영역이 표시되지 않습니다.
   * 예: { value: "auto-weeks", suffix: "주", label: "커리큘럼" } ("auto-weeks" → 첫 과목 주차 수, "auto-tools" → AI 도구 개수) */
  stats: [],

  /* ---------- 강의 장점 (슬라이드) ---------- */
  advantages: {
    heading: "이 강의가 특별한 이유",
    slides: [
      { icon: "🤖", title: "실전형 AI 수업 설계", text: "ChatGPT·Claude 등 생성형 AI를 활용해 읽기·쓰기·말하기 수업 활동을 직접 설계하고 모의 수업으로 검증합니다." },
      { icon: "📊", title: "데이터 기반 교수 역량", text: "학습자 응답·코퍼스·평가 데이터를 수집·분석하여 근거 있는 교수 의사결정을 내리는 방법을 익힙니다." },
      { icon: "🧭", title: "AI 윤리와 리터러시", text: "저작권·개인정보·학업 윤리 등 교실 AI 활용의 쟁점을 다루고, 학생의 AI 리터러시를 기르는 지도법을 배웁니다." },
      { icon: "🗂️", title: "포트폴리오 완성", text: "학기 말에는 AI 활용 수업지도안과 교수자료로 구성된 개인 포트폴리오를 완성해 임용·취업에 활용할 수 있습니다." },
      { icon: "🤝", title: "협력 학습 공동체", text: "팀 프로젝트와 동료 피드백을 통해 함께 성장하며, 현장 교사 특강으로 학교 현장의 실제 사례를 접합니다." },
    ],
  },

  /* ---------- 섹션 제목 ---------- */
  sections: {
    curriculum: { heading: "과목별 커리큘럼", lead: "주차를 누르면 수업 일시·장소·학습 내용·참고 영상과 과제를 확인할 수 있습니다." },
    ebook: { heading: "eBook 뷰어", lead: "과목의 전체 주차를 한 권으로 엮은 eBook입니다. 책장을 넘기듯 주차별 학습 목표·핵심 내용·활동을 읽어 보세요." },
    calendar: { heading: "수업 달력", lead: "수업일과 과제 마감일을 한눈에 확인하고, 날짜를 눌러 상세 내용을 보세요." },
    classroom: { heading: "내 강의실", lead: "공지 확인, 출석 체크, 과제 제출을 과목별로 진행합니다." },
    participate: { heading: "실시간 참여", lead: "다음 수업에서 다룰 주제에 투표하고 결과를 바로 확인하세요." },
    learning: { heading: "AI 학습 지원", lead: "토론 게시판·글쓰기·논문 검색에서 AI 분석과 피드백을 받아 보세요. 평가와 피드백은 교수자가 검토합니다." },
  },

  /* ---------- 서비스 연동 (운영 모드) ----------
   * 비워 두면 '데모 모드'(이 브라우저에만 저장)로 동작합니다.
   * 여기에는 Supabase의 공개용 anon 키만 넣습니다.
   * service_role 키, 관리자 비밀번호, AI(Claude) API 키는 절대 이 파일에 넣지 마세요.
   * → AI 키는 Supabase Edge Function 비밀값(ANTHROPIC_API_KEY)으로만 저장합니다. (docs/배포_및_교과목등록_안내서.md 참고) */
  backend: {
    supabaseUrl: "",
    supabaseAnonKey: "",
  },

  /* 데모 모드 전용: 이 이메일로 인증하면 관리자 화면(admin.html)을 쓸 수 있습니다.
   * 운영 모드에서는 무시되며, 관리자는 데이터베이스의 profiles.role = 'admin' 으로만 지정됩니다. */
  demo: {
    adminEmails: ["admin@korea.ac.kr"],
  },

  /* ---------- 수강 안내 ---------- */
  guide: {
    heading: "수강 안내",
    lead: "아래 절차에 따라 수강 신청을 진행해 주세요.",
    steps: [
      { title: "수강 신청", text: "아래 수강 신청서를 작성한 뒤, 고려대학교 수강신청 시스템에서도 신청합니다." },
      { title: "사전 설문", text: "개강 1주 전 안내되는 사전 설문(AI 활용 경험·관심 분야)에 응답합니다." },
      { title: "계정 준비", text: "준비물 목록의 AI 도구 계정을 미리 만들어 첫 수업에 참여합니다." },
      { title: "첫 수업 참여", text: "내 강의실에 로그인해 공지를 확인하고, 첫 수업에서 출석 체크를 합니다." },
    ],
    enrollLink: "https://sugang.korea.ac.kr",
    enrollLabel: "수강신청 사이트 바로가기",
    evaluation: [
      { item: "출석 및 참여", ratio: 10 },
      { item: "주간 실습 과제", ratio: 30 },
      { item: "중간 수업 시연", ratio: 20 },
      { item: "최종 프로젝트·포트폴리오", ratio: 40 },
    ],
  },

  /* ---------- AI 도구 ---------- */
  aiTools: {
    heading: "수업에서 다루는 AI 도구",
    items: [
      { icon: "💬", name: "ChatGPT", category: "생성형 AI", desc: "수업 자료 생성, 대화 연습" },
      { icon: "🧠", name: "Claude", category: "생성형 AI", desc: "긴 텍스트 분석, 피드백 작성" },
      { icon: "✨", name: "Gemini", category: "생성형 AI", desc: "멀티모달 자료 제작" },
      { icon: "📝", name: "Grammarly", category: "쓰기 지원", desc: "문법·문체 자동 피드백" },
      { icon: "🎙️", name: "Speechify / TTS", category: "음성", desc: "듣기 자료 음성 합성" },
      { icon: "🔍", name: "Perplexity", category: "검색·리서치", desc: "출처 기반 자료 조사" },
      { icon: "🎨", name: "Canva AI", category: "디자인", desc: "수업 슬라이드·학습지 디자인" },
      { icon: "📈", name: "Google Sheets", category: "데이터 분석", desc: "학습 데이터 정리·시각화" },
    ],
  },

  /* ---------- 준비물 ---------- */
  materials: {
    heading: "준비물",
    items: [
      { icon: "💻", text: "노트북 (Windows/Mac, 웹 브라우저 최신 버전)" },
      { icon: "🔑", text: "Google 계정 및 주요 생성형 AI 서비스 무료 계정" },
      { icon: "🎧", text: "이어폰 또는 헤드셋 (말하기·듣기 실습용)" },
      { icon: "📚", text: "중·고등학교 영어 교과서 1권 (수업 설계용 자료)" },
    ],
  },

  /* ---------- FAQ ---------- */
  faq: {
    heading: "자주 묻는 질문",
    items: [
      { q: "AI나 코딩 경험이 없어도 수강할 수 있나요?", a: "네. 코딩 지식은 필요하지 않으며, 1~3주차에 AI 도구의 기초부터 차근차근 다룹니다." },
      { q: "유료 AI 서비스 구독이 필요한가요?", a: "모든 실습은 무료 버전으로 진행할 수 있도록 설계했습니다. 유료 기능이 필요한 경우 대체 방법을 안내합니다." },
      { q: "타 학과 학생도 수강할 수 있나요?", a: "영어교육학과 학생을 우선으로 하되, 교직이수자 및 관심 있는 타 학과 학생도 잔여석이 있으면 수강할 수 있습니다." },
      { q: "과제에 AI를 사용해도 되나요?", a: "과제별 AI 사용 허용 범위를 명시하며, 사용 시 활용 내역(프롬프트와 수정 과정)을 함께 제출해야 합니다." },
      { q: "내 강의실에는 어떻게 로그인하나요?", a: "수강 신청서에 입력한 학번과 학교 이메일로 로그인합니다. 과목마다 따로 신청·로그인합니다." },
      { q: "결석하면 수업 자료는 어떻게 받나요?", a: "모든 강의 자료와 실습 안내는 커리큘럼의 주차별 화면과 내 강의실 공지에 올라옵니다." },
    ],
  },

  /* ---------- 하단 ---------- */
  footer: {
    text: "고려대학교 사범대학 영어교육학과 · 인공지능활용영어교수법",
    copyright: "© 2027 Korea University Department of English Education",
  },

  /* =====================================================================
   * 과목별 운영 설정
   * ---------------------------------------------------------------------
   * id          : 영문·숫자로 된 고유 이름 (바꾸면 저장된 신청·제출 기록과 연결이 끊깁니다)
   * weeks       : 주차 수 (기본 15). weekPlan에 없는 주차는 "추후 공지"로 표시됩니다.
   * classDays   : 수업 요일 ["월","수"] 처럼 여러 개 가능
   * startDate   : 1주차가 시작되는 날짜 (YYYY-MM-DD)
   * time        : 수업 시간 "14:00-16:45"
   * holidays    : 휴강일 [{ date: "YYYY-MM-DD", name: "사유" }]
   * assignments : week(표시 주차), due(마감 "YYYY-MM-DD HH:mm") — due가 없으면
   *               dueWeek(기본 week)의 마지막 수업일 + dueAfterDays(기본 6)일 23:59
   *               checklist의 required:true 항목을 모두 체크해야 제출됩니다.
   * videos.url  : 유튜브 영상 주소(watch?v=…)를 넣으면 화면 안에서 재생되고,
   *               그 외 주소는 새 창 링크로 표시됩니다.
   * openingPopup.enabled / welcomeEffect.enabled : true(켜기) / false(끄기)
   * ===================================================================== */
  courses: [
    {
      id: "aielt-2027s",
      name: "인공지능활용영어교수법",
      term: "2027 상반기 집중 프로그램",
      summary: "생성형 AI와 교육 데이터를 활용한 영어 수업 설계·실행·평가",
      weeks: 15,
      classDays: ["금"],
      startDate: "2027-03-02",
      time: "08:10-09:40",
      location: "사범대학 본관 306호",
      holidays: [],
      application: {
        open: true,
        deadline: "2027-03-08 23:59",
        capacity: 30, // 정원
        autoApprove: false, // false: 교수자가 승인해야 강의실 권한 부여 / true: 정원 안에서 자동 승인
        emailDomain: "korea.ac.kr", // 비워 두면("") 모든 이메일 허용
        studentIdPattern: "^\\d{10}$",
        studentIdHint: "학번 10자리 숫자",
      },
      attendance: {
        requireCode: true,
        code: "AIENG", // 첫 등록 때만 쓰이는 기본 출석 코드. 등록 후에는 공개 데이터에서 빠지고 비공개 저장소(관리자 화면)에서 관리됩니다.
        openBeforeMin: 10, // 수업 시작 몇 분 전부터 출석 가능
        lateAfterMin: 10, // 시작 후 몇 분이 지나면 지각
      },
      phases: [
        { name: "Part 1. AI와 영어교육의 이해", weeks: [1, 3] },
        { name: "Part 2. 언어 기능별 AI 활용", weeks: [4, 8] },
        { name: "Part 3. 데이터 기반 수업과 평가", weeks: [9, 12] },
        { name: "Part 4. 통합 프로젝트", weeks: [13, 15] },
      ],
      weekPlan: [
        { week: 1, title: "오리엔테이션: AI 시대의 영어교육", desc: "강의 소개, AI 활용 경험 공유, 학습 목표 설정",
          content: ["강의 목표·평가 방법·팀 구성 안내", "AI 시대 영어교사의 역할 토론", "개인 학습 목표와 사전 진단"],
          videos: [{ title: "AI in the Language Classroom", url: "https://www.youtube.com/results?search_query=AI+in+the+language+classroom" }] },
        { week: 2, title: "생성형 AI의 원리와 한계", desc: "대규모 언어모델의 작동 원리, 환각과 편향 이해",
          content: ["대규모 언어모델(LLM)의 작동 원리", "환각(hallucination)·편향 사례 분석", "교실 활용 시 검증 절차 만들기"],
          videos: [{ title: "How Large Language Models Work", url: "https://www.youtube.com/results?search_query=how+large+language+models+work" }] },
        { week: 3, title: "프롬프트 엔지니어링 for 교사", desc: "수업 목적에 맞는 프롬프트 작성·개선 실습",
          content: ["역할·맥락·형식을 갖춘 프롬프트 구조", "수업 자료 생성 프롬프트 실습", "프롬프트 개선 전후 비교"],
          videos: [{ title: "Prompt Engineering for Teachers", url: "https://www.youtube.com/results?search_query=prompt+engineering+for+teachers" }] },
        { week: 4, title: "AI 활용 읽기 지도", desc: "수준별 지문 생성, 어휘·독해 문항 개발",
          content: ["CEFR 수준별 지문 생성과 난이도 조정", "독해 문항·어휘 활동 자동 생성", "생성 지문의 정확성 검토"] },
        { week: 5, title: "AI 활용 쓰기 지도", desc: "자동 피드백 도구 비교, 과정 중심 쓰기 설계",
          content: ["자동 쓰기 피드백(AWE) 도구 비교", "과정 중심 쓰기 단계별 AI 활용", "피드백 리터러시 지도"],
          videos: [{ title: "AI Feedback on Student Writing", url: "https://www.youtube.com/results?search_query=AI+feedback+student+writing+ESL" }] },
        { week: 6, title: "AI 활용 말하기·듣기 지도", desc: "음성 인식·합성 도구, AI 대화 파트너 활용",
          content: ["음성 인식으로 발음 피드백 주기", "TTS로 듣기 자료 제작", "AI 대화 파트너 활동 설계"] },
        { week: 7, title: "AI 활용 어휘·문법 지도", desc: "코퍼스 기반 어휘 선정, 맞춤형 문법 연습",
          content: ["코퍼스 빈도 기반 어휘 선정", "오류 유형별 맞춤형 문법 연습", "데이터 주도 학습(DDL) 활동"] },
        { week: 8, title: "중간 발표: 기능별 수업 시연", desc: "팀별 마이크로티칭 및 동료 피드백",
          content: ["팀별 15분 마이크로티칭", "루브릭 기반 동료 피드백", "개선 계획 작성"] },
        { week: 9, title: "교육 데이터의 이해", desc: "학습 데이터 유형, 수집 방법, 개인정보 보호",
          content: ["교실에서 생기는 학습 데이터 유형", "설문·로그·산출물 수집 설계", "개인정보 보호와 연구 윤리"] },
        { week: 10, title: "데이터 분석 기초 실습", desc: "스프레드시트·AI를 활용한 학습자 응답 분석",
          content: ["스프레드시트로 응답 데이터 정리", "기술통계와 시각화", "AI로 서술형 응답 범주화하기"],
          videos: [{ title: "Google Sheets for Teachers: Data Analysis", url: "https://www.youtube.com/results?search_query=google+sheets+data+analysis+for+teachers" }] },
        { week: 11, title: "코퍼스와 텍스트 분석", desc: "학습자 코퍼스 구축, 텍스트 난이도 분석",
          content: ["학습자 코퍼스 구축 절차", "어휘 다양도·텍스트 난이도 지표", "분석 결과를 수업에 반영하기"] },
        { week: 12, title: "AI 활용 평가와 피드백", desc: "루브릭 설계, 자동 채점의 타당성 검토",
          content: ["분석적·총체적 루브릭 설계", "AI 채점과 교사 채점 비교", "공정성과 타당성 검토"] },
        { week: 13, title: "AI 윤리와 디지털 시민성", desc: "학업 윤리, 저작권, AI 리터러시 교육",
          content: ["AI 사용 공개와 학업 윤리", "저작권·개인정보 쟁점", "학생용 AI 리터러시 수업 설계"] },
        { week: 14, title: "통합 프로젝트 워크숍", desc: "AI 활용 수업지도안 개발 및 컨설팅",
          content: ["팀별 수업지도안 개발", "교수자·동료 컨설팅", "최종 발표 리허설"] },
        { week: 15, title: "최종 발표 및 포트폴리오", desc: "모의 수업 발표, 포트폴리오 제출, 강의 성찰",
          content: ["모의 수업 발표", "포트폴리오 제출", "강의 성찰과 마무리"] },
      ],
      assignments: [], // 과제 없음 (관리자 화면 「편집 → 과제·자가 점검」에서 추가할 수 있습니다)
      notices: [
        { id: "n1", date: "2027-02-20", pinned: true, title: "개강 전 준비 사항 안내",
          body: "첫 수업 전까지 Google 계정과 생성형 AI 서비스 무료 계정을 만들어 오세요. 노트북을 꼭 지참해 주세요." },
        { id: "n2", date: "2027-02-25", title: "팀 구성 방법 안내",
          body: "1주차 수업에서 사전 설문 결과를 바탕으로 4인 1팀을 구성합니다." },
        { id: "n3", date: "2027-03-02", title: "1주차 강의 자료 업로드",
          body: "오리엔테이션 슬라이드와 사전 진단지를 커리큘럼 1주차에서 확인하세요." },
      ],
      polls: [
        { id: "p1", open: true, question: "현장 교사 특강에서 가장 듣고 싶은 주제는?",
          options: ["AI로 수준별 읽기 자료 만들기", "AI 쓰기 피드백 실제 사례", "말하기 수업과 AI 대화 파트너", "AI 활용 평가와 공정성"] },
        { id: "p2", open: true, question: "가장 먼저 깊이 배우고 싶은 AI 도구는?",
          options: ["ChatGPT", "Claude", "Gemini", "Canva AI"] },
      ],
      openingPopup: {
        enabled: true,
        badge: "개강 안내",
        title: "2027 상반기 개강을 환영합니다!",
        message: "첫 수업은 3월 5일(금) 08:10, 사범대학 본관 306호에서 시작합니다. 노트북과 AI 서비스 계정을 준비해 주세요.",
        buttonLabel: "커리큘럼 보기",
        buttonTarget: "curriculum",
      },
      welcomeEffect: { enabled: true, message: "인공지능활용영어교수법에 오신 것을 환영합니다! 🌸" },
      /* AI 학습 지원 (과목별 켜기/끄기) */
      aiSupport: {
        enabled: true,
        discussion: true, writing: true, papers: true, // 기능별 켜기/끄기
        reviewRequired: true, // true: AI 평가·피드백은 교수자 검토 후 학생에게 공개
        dailyLimit: 30, // 학생 1명당 하루 AI 요청 수
        topics: [ // 토론 글 자동 분류 주제와 참고 키워드
          { name: "AI 윤리·학업 정직성", keywords: ["윤리", "표절", "정직", "저작권", "부정행위", "공개"] },
          { name: "쓰기 피드백", keywords: ["쓰기", "피드백", "첨삭", "에세이", "writing", "grammarly"] },
          { name: "말하기·발음", keywords: ["말하기", "발음", "회화", "speaking", "음성"] },
          { name: "평가·데이터", keywords: ["평가", "채점", "루브릭", "데이터", "점수", "분석"] },
        ],
        rubric: [ // 평가 기준 (토론 글 분석과 글쓰기 피드백의 기본 기준)
          { name: "주장의 명확성", desc: "입장이 분명하게 드러나는가", keywords: ["생각한다", "주장", "입장", "따라서", "결론", "i think", "argue"] },
          { name: "근거와 사례", desc: "연구·경험·사례로 뒷받침하는가", keywords: ["예를 들어", "연구", "경험", "사례", "for example", "because", "때문"] },
          { name: "교육적 적용", desc: "실제 수업에 적용할 방안이 있는가", keywords: ["수업", "학생", "활동", "교실", "적용", "class", "students"] },
          { name: "비판적 관점", desc: "한계·우려를 함께 검토하는가", keywords: ["한계", "우려", "반면", "그러나", "however", "문제"] },
        ],
        writingPrompts: [
          { id: "w1", title: "AI 피드백과 교사 피드백", minWords: 150,
            instruction: "중·고등학생 영어 쓰기 수업에서 AI 피드백과 교사 피드백을 어떻게 나누어 쓸지 의견을 쓰세요. (영어 또는 한국어, 150단어 이상)" },
          { id: "w2", title: "My AI Lesson Plan (English)", minWords: 200,
            instruction: "Describe a 45-minute English lesson that uses one AI tool. Include goals, activities, and how you will check student learning." },
        ],
        paperQueries: ["AI writing feedback EFL", "ChatGPT language teaching", "automated writing evaluation"],
      },
    },

    /* ----- 두 번째 과목 (예시) : 주차 수·요일이 다른 과목 운영 예시입니다. 필요 없으면 이 블록을 지우세요. ----- */
    {
      id: "aiwrite-2026w",
      name: "AI 활용 영어 쓰기 지도 [예시 과목]",
      term: "2026 겨울 계절학기",
      summary: "AI 피드백 도구를 활용한 과정 중심 영어 쓰기 지도",
      weeks: 6,
      classDays: ["월", "목"],
      startDate: "2026-11-23",
      time: "10:00-12:30",
      location: "사범대학 신관 205호 [예시]",
      holidays: [{ date: "2026-12-24", name: "학과 행사로 휴강" }],
      application: { open: true, deadline: "2026-12-31 23:59", capacity: 20, autoApprove: true, emailDomain: "korea.ac.kr", studentIdPattern: "^\\d{10}$", studentIdHint: "학번 10자리 숫자" },
      attendance: { requireCode: true, code: "WRITE", openBeforeMin: 10, lateAfterMin: 10 },
      weekPlan: [
        { week: 1, title: "과정 중심 쓰기와 AI", desc: "쓰기 과정 모형과 AI의 역할",
          content: ["과정 중심 쓰기 단계 이해", "AI 활용 단계별 가능성과 한계"],
          videos: [{ title: "Process Writing in the ESL Classroom", url: "https://www.youtube.com/results?search_query=process+writing+ESL+classroom" }] },
        { week: 2, title: "아이디어 생성과 개요 짜기", desc: "브레인스토밍 프롬프트 설계", content: ["AI 브레인스토밍 활동", "개요 작성 피드백"] },
        { week: 3, title: "초고 피드백", desc: "자동 피드백과 교사 피드백 결합", content: ["AWE 도구 실습", "피드백 우선순위 정하기"] },
        { week: 4, title: "수정하기와 동료 피드백", desc: "AI 피드백을 활용한 동료 평가", content: ["동료 피드백 루브릭", "수정 전후 비교"] },
        { week: 5, title: "쓰기 평가", desc: "루브릭과 AI 채점 비교", content: ["분석적 루브릭", "AI 채점 신뢰도 점검"] },
        { week: 6, title: "최종 발표", desc: "쓰기 수업 설계안 발표", content: ["수업 설계안 발표", "성찰과 마무리"] },
      ],
      assignments: [
        { id: "b1", week: 1, title: "쓰기 수업 사전 진단지", desc: "본인의 쓰기 지도 경험과 AI 활용 경험을 정리합니다.",
          accept: ".pdf,.docx,.hwp", maxSizeMB: 10,
          checklist: [{ text: "진단지의 모든 문항에 답했다", required: true }] },
        { id: "b2", week: 2, title: "AI 브레인스토밍 활동지", desc: "중학생 대상 브레인스토밍 프롬프트와 활동지를 설계합니다.",
          accept: ".pdf,.docx,.hwp", maxSizeMB: 10,
          checklist: [
            { text: "대상 학년과 수준을 명시했다", required: true },
            { text: "프롬프트 원문과 AI 응답을 첨부했다", required: true },
            { text: "학생용 안내문을 포함했다", required: false },
          ] },
        { id: "b3", week: 4, title: "동료 피드백 루브릭", desc: "AI 피드백과 함께 쓰는 동료 피드백 루브릭을 만듭니다.",
          accept: ".pdf,.docx,.xlsx", maxSizeMB: 10,
          checklist: [{ text: "평가 기준이 4개 이상이다", required: true }, { text: "수준별 기술어를 넣었다", required: true }] },
        { id: "b4", week: 6, due: "2027-01-04 23:59", title: "쓰기 수업 설계안", desc: "AI를 활용한 과정 중심 쓰기 수업 설계안(2차시 분량)을 제출합니다.",
          accept: ".pdf,.docx,.hwp", maxSizeMB: 20,
          checklist: [{ text: "2차시 분량의 활동이 모두 들어 있다", required: true }, { text: "AI 사용 내역을 밝혔다", required: true }] },
      ],
      notices: [
        { id: "n1", date: "2026-11-20", pinned: true, title: "계절학기 수업 안내", body: "월·목 10:00~12:30에 진행합니다. 12월 24일(목)은 학과 행사로 휴강합니다." },
        { id: "n2", date: "2026-12-03", title: "2주차 과제 안내", body: "AI 브레인스토밍 활동지는 내 강의실에서 제출하세요." },
      ],
      polls: [
        { id: "p1", open: true, question: "다음 수업 실습에서 다룰 글의 장르는?",
          options: ["의견 글(Opinion)", "설명문(Expository)", "이야기 글(Narrative)", "이메일·편지"] },
      ],
      openingPopup: {
        enabled: false, // 끄기 예시
        badge: "개강 안내", title: "계절학기 개강 안내", message: "11월 23일(월)에 개강합니다.",
        buttonLabel: "커리큘럼 보기", buttonTarget: "curriculum",
      },
      welcomeEffect: { enabled: true, message: "AI 활용 영어 쓰기 지도 과목에 오신 것을 환영합니다! ✍️" },
      aiSupport: { enabled: false }, // 끄기 예시: 이 과목은 AI 학습 지원을 쓰지 않습니다.
    },

    /* ----- 세 번째 과목 (가상) : 저녁 수업, 교수자 승인제, AI 학습 지원 사용 ----- */
    {
      id: "aispeak-2027s",
      name: "AI 기반 영어 말하기·발음 지도 [가상 과목]",
      term: "2027 상반기 교육대학원",
      summary: "음성 인식·합성과 AI 대화 파트너를 활용한 말하기·발음 수업 설계",
      weeks: 15,
      classDays: ["수"],
      startDate: "2027-03-02",
      time: "18:30-21:00",
      location: "사범대학 본관 307호",
      holidays: [{ date: "2027-05-05", name: "어린이날 휴강" }],
      application: { open: true, deadline: "2027-03-09 23:59", capacity: 25, autoApprove: false, emailDomain: "korea.ac.kr", studentIdPattern: "^\\d{10}$", studentIdHint: "학번 10자리 숫자" },
      attendance: { requireCode: true, code: "SPEAK", openBeforeMin: 15, lateAfterMin: 10 },
      phases: [
        { name: "Part 1. 말하기 지도와 AI의 이해", weeks: [1, 4] },
        { name: "Part 2. 발음·유창성 지도 실습", weeks: [5, 10] },
        { name: "Part 3. 말하기 평가와 수업 설계", weeks: [11, 15] },
      ],
      weekPlan: [
        { week: 1, title: "오리엔테이션: 말하기 수업과 AI", desc: "강의 소개, 말하기 지도 경험 공유", content: ["강의 목표·평가 안내", "말하기 수업의 어려움 진단", "AI 음성 도구 둘러보기"] },
        { week: 2, title: "제2언어 말하기 이론", desc: "유창성·정확성·복잡성(CAF) 이해", content: ["말하기 능력의 구성 요소", "CAF 지표 이해", "교실 적용 사례"] },
        { week: 3, title: "음성 인식(ASR)의 원리와 한계", desc: "자동 음성 인식이 학습자 발화를 처리하는 방식", content: ["ASR 작동 원리", "비원어민 발화 인식 오류 분석", "교실 활용 시 유의점"],
          videos: [{ title: "How Speech Recognition Works", url: "https://www.youtube.com/results?search_query=how+speech+recognition+works" }] },
        { week: 4, title: "TTS로 듣기·말하기 자료 만들기", desc: "음성 합성 도구로 모델 발화 제작", content: ["억양·속도 조절 실습", "대화문 음성 자료 제작", "자료 품질 점검"] },
        { week: 5, title: "분절음 발음 지도", desc: "자음·모음 오류 진단과 AI 피드백", content: ["한국인 학습자 오류 유형", "AI 발음 평가 도구 비교", "최소대립쌍 활동 설계"] },
        { week: 6, title: "강세·리듬·억양 지도", desc: "초분절 요소 지도와 시각화 도구", content: ["강세 박자 리듬 이해", "음높이 시각화 도구 실습", "억양 활동 설계"] },
        { week: 7, title: "AI 대화 파트너 활용", desc: "챗봇 기반 역할극·과제 중심 대화", content: ["음성 챗봇 역할극 설계", "과제 중심 대화 프롬프트", "대화 로그 분석"] },
        { week: 8, title: "중간 발표: 발음 지도 미니 수업", desc: "팀별 10분 미니 수업과 동료 피드백", content: ["미니 수업 시연", "루브릭 기반 동료 피드백"] },
        { week: 9, title: "유창성 향상 활동", desc: "반복 말하기·4/3/2 활동과 AI 기록", content: ["4/3/2 활동 실습", "발화 속도·휴지 측정", "자기 점검 일지"] },
        { week: 10, title: "말하기 불안과 정의적 요인", desc: "AI 활용이 불안 감소에 미치는 영향", content: ["말하기 불안 연구 동향", "저부담 연습 환경 설계"] },
        { week: 11, title: "말하기 평가의 설계", desc: "분석적 루브릭과 과제 유형", content: ["말하기 평가 과제 유형", "분석적 루브릭 설계"] },
        { week: 12, title: "자동 말하기 채점의 타당성", desc: "AI 채점과 교사 채점 비교", content: ["자동 채점 지표 이해", "채점 결과 비교 실습", "공정성 검토"] },
        { week: 13, title: "수업 설계 워크숍", desc: "AI 활용 말하기 수업지도안 개발", content: ["팀별 지도안 개발", "교수자 컨설팅"] },
        { week: 14, title: "모의 수업 리허설", desc: "지도안 시연과 수정", content: ["리허설", "수정 계획"] },
        { week: 15, title: "최종 발표와 성찰", desc: "모의 수업 발표, 강의 성찰", content: ["최종 모의 수업", "강의 성찰"] },
      ],
      assignments: [
        { id: "s1", week: 4, title: "TTS 듣기 자료 제작", desc: "중·고등학생 대상 대화문 1편을 TTS로 제작하고 활용 계획을 씁니다.",
          accept: ".pdf,.docx,.hwp,.mp3,.zip", maxSizeMB: 30,
          checklist: [{ text: "대상 학년과 학습 목표를 밝혔다", required: true }, { text: "AI 사용 내역(도구·설정)을 밝혔다", required: true }, { text: "음성 파일을 함께 첨부했다", required: false }] },
        { id: "s2", week: 8, dueWeek: 7, title: "발음 지도 미니 수업 지도안", desc: "10분 분량의 발음 지도 미니 수업 지도안을 제출합니다.",
          accept: ".pdf,.docx,.hwp,.pptx", maxSizeMB: 30,
          checklist: [{ text: "진단–연습–피드백 단계가 들어 있다", required: true }, { text: "팀원 이름과 역할을 적었다", required: true }] },
        { id: "s3", week: 15, due: "2027-06-16 23:59", title: "AI 활용 말하기 수업지도안", desc: "2차시 분량의 말하기 수업지도안과 평가 루브릭을 제출합니다.",
          accept: ".pdf,.docx,.hwp,.zip", maxSizeMB: 50,
          checklist: [{ text: "수업지도안과 평가 루브릭을 모두 포함했다", required: true }, { text: "AI 사용 내역과 검증 과정을 밝혔다", required: true }, { text: "동료 피드백 반영 내용을 표시했다", required: false }] },
      ],
      notices: [
        { id: "n1", date: "2027-02-22", pinned: true, title: "첫 수업 안내", body: "3월 3일(수) 18:30, 사범대학 본관 307호에서 첫 수업을 합니다. 이어폰(마이크 포함)을 준비해 주세요." },
        { id: "n2", date: "2027-04-28", title: "5월 5일 휴강 안내", body: "5월 5일(수)은 어린이날로 휴강합니다. 보강 일정은 추후 안내합니다." },
      ],
      polls: [
        { id: "p1", open: true, question: "가장 지도하기 어려운 발음 영역은?", options: ["자음(r/l, f/p 등)", "모음", "강세·리듬", "억양"] },
      ],
      openingPopup: { enabled: false, badge: "개강 안내", title: "AI 기반 영어 말하기·발음 지도 개강", message: "3월 3일(수) 18:30에 개강합니다.", buttonLabel: "커리큘럼 보기", buttonTarget: "curriculum" },
      welcomeEffect: { enabled: true, message: "AI 기반 영어 말하기·발음 지도에 오신 것을 환영합니다! 🎙️" },
      aiSupport: {
        enabled: true, discussion: true, writing: true, papers: true, reviewRequired: true, dailyLimit: 20,
        topics: [
          { name: "발음·억양", keywords: ["발음", "억양", "강세", "리듬", "pronunciation", "intonation"] },
          { name: "AI 대화 파트너", keywords: ["챗봇", "대화", "역할극", "chatbot", "conversation"] },
          { name: "말하기 평가", keywords: ["평가", "채점", "루브릭", "점수", "assessment"] },
        ],
        rubric: [
          { name: "주장의 명확성", desc: "입장이 분명하게 드러나는가", keywords: ["생각한다", "주장", "따라서", "i think"] },
          { name: "근거와 사례", desc: "연구·경험·사례로 뒷받침하는가", keywords: ["예를 들어", "연구", "경험", "for example"] },
          { name: "교육적 적용", desc: "실제 말하기 수업에 적용할 방안이 있는가", keywords: ["수업", "학생", "활동", "class"] },
        ],
        writingPrompts: [
          { id: "w1", title: "AI 발음 피드백의 가능성과 한계", minWords: 150, instruction: "AI 발음 피드백 도구를 교실에서 쓸 때의 장점과 한계를 사례를 들어 쓰세요. (150단어 이상)" },
        ],
        paperQueries: ["automatic speech recognition pronunciation EFL", "chatbot speaking practice", "computer-assisted pronunciation training"],
      },
    },

    /* ----- 네 번째 과목 (가상) : 하반기, 자동 승인, 추석 휴강, 글쓰기 AI 끔 ----- */
    {
      id: "aidata-2027f",
      name: "교육 데이터 분석과 영어 평가 [가상 과목]",
      term: "2027 하반기 교육대학원",
      summary: "학습자 데이터와 AI를 활용한 영어 평가 설계·분석",
      weeks: 15,
      classDays: ["목"],
      startDate: "2027-09-01",
      time: "18:30-21:00",
      location: "사범대학 본관 306호",
      holidays: [{ date: "2027-09-16", name: "추석 연휴 휴강" }],
      application: { open: true, deadline: "2027-09-08 23:59", capacity: 20, autoApprove: true, emailDomain: "korea.ac.kr", studentIdPattern: "^\\d{10}$", studentIdHint: "학번 10자리 숫자" },
      attendance: { requireCode: true, code: "DATA", openBeforeMin: 15, lateAfterMin: 10 },
      phases: [
        { name: "Part 1. 평가와 데이터의 기초", weeks: [1, 5] },
        { name: "Part 2. 분석 실습", weeks: [6, 11] },
        { name: "Part 3. 평가 설계 프로젝트", weeks: [12, 15] },
      ],
      weekPlan: [
        { week: 1, title: "오리엔테이션: 데이터로 보는 영어 평가", desc: "강의 소개, 평가 경험 공유", content: ["강의 목표·평가 안내", "학교 평가 데이터 사례"] },
        { week: 2, title: "평가의 타당도와 신뢰도", desc: "좋은 평가의 조건", content: ["타당도 유형", "신뢰도 추정 방법"] },
        { week: 3, title: "교실 데이터의 유형과 수집", desc: "설문·산출물·로그 데이터 설계", content: ["데이터 유형", "수집 도구 설계", "개인정보 보호"] },
        { week: 4, title: "스프레드시트 기초 분석", desc: "정리·기술통계·시각화", content: ["데이터 정리", "기술통계", "그래프 그리기"],
          videos: [{ title: "Descriptive Statistics for Teachers", url: "https://www.youtube.com/results?search_query=descriptive+statistics+for+teachers" }] },
        { week: 5, title: "문항 분석", desc: "난이도·변별도 계산", content: ["문항 난이도", "변별도", "오답 매력도"] },
        { week: 6, title: "AI로 문항 만들고 검토하기", desc: "생성형 AI 문항 개발과 검증", content: ["문항 생성 프롬프트", "문항 오류 검토", "문항 분석 비교"] },
        { week: 7, title: "쓰기 산출물 분석", desc: "어휘 다양도·텍스트 지표", content: ["텍스트 지표 산출", "학습자 코퍼스 활용"] },
        { week: 8, title: "중간 발표: 문항 분석 보고", desc: "팀별 문항 분석 결과 발표", content: ["분석 결과 발표", "동료 피드백"] },
        { week: 9, title: "서술형 응답 범주화", desc: "AI 분류와 사람 분류 비교", content: ["코딩 체계 설계", "AI 분류 결과 검토", "일치도 계산"] },
        { week: 10, title: "학습 성장 추적", desc: "사전·사후 비교와 효과 크기", content: ["사전·사후 설계", "효과 크기 해석"] },
        { week: 11, title: "대시보드로 결과 공유", desc: "학생·학부모용 결과 보고", content: ["결과 보고 원칙", "대시보드 설계"] },
        { week: 12, title: "평가 설계 프로젝트 기획", desc: "팀 프로젝트 주제 선정", content: ["주제 선정", "자료 수집 계획"] },
        { week: 13, title: "AI 평가의 윤리와 공정성", desc: "편향·투명성·책무성", content: ["알고리즘 편향", "평가 결과 설명 책임"] },
        { week: 14, title: "프로젝트 컨설팅", desc: "분석 결과 점검", content: ["팀별 컨설팅", "보고서 초안 검토"] },
        { week: 15, title: "최종 발표", desc: "평가 설계 프로젝트 발표", content: ["최종 발표", "강의 성찰"] },
      ],
      assignments: [
        { id: "d1", week: 5, title: "문항 분석 실습지", desc: "제공된 시험 응답 데이터로 문항 난이도와 변별도를 계산합니다.",
          accept: ".xlsx,.csv,.pdf", maxSizeMB: 20,
          checklist: [{ text: "모든 문항의 난이도·변별도를 계산했다", required: true }, { text: "개선이 필요한 문항 2개를 골라 이유를 적었다", required: true }] },
        { id: "d2", week: 9, title: "서술형 응답 범주화 보고서", desc: "AI 분류 결과와 직접 분류 결과를 비교하고 일치도를 보고합니다.",
          accept: ".pdf,.docx,.xlsx", maxSizeMB: 20,
          checklist: [{ text: "코딩 체계를 제시했다", required: true }, { text: "AI 분류 결과를 직접 검토했다", required: true }, { text: "불일치 사례를 분석했다", required: false }] },
        { id: "d3", week: 15, due: "2027-12-16 23:59", title: "평가 설계 프로젝트 보고서", desc: "팀별 평가 설계와 데이터 분석 결과 보고서를 제출합니다.",
          accept: ".pdf,.zip", maxSizeMB: 50,
          checklist: [{ text: "평가 설계·분석·개선안이 모두 들어 있다", required: true }, { text: "학생 개인정보를 모두 지웠다", required: true }, { text: "AI 사용 내역을 밝혔다", required: true }] },
      ],
      notices: [
        { id: "n1", date: "2027-08-25", pinned: true, title: "개강 안내", body: "9월 2일(목) 18:30, 사범대학 본관 306호에서 첫 수업을 합니다. 노트북을 지참해 주세요." },
        { id: "n2", date: "2027-09-09", title: "추석 연휴 휴강", body: "9월 16일(목)은 추석 연휴로 휴강합니다." },
      ],
      polls: [
        { id: "p1", open: true, question: "프로젝트에서 다뤄 보고 싶은 데이터는?", options: ["객관식 시험 응답", "쓰기 산출물", "말하기 녹음", "설문 응답"] },
      ],
      openingPopup: { enabled: true, badge: "개강 안내", title: "2027 하반기 개강 안내", message: "첫 수업은 9월 2일(목) 18:30, 사범대학 본관 306호에서 시작합니다.", buttonLabel: "커리큘럼 보기", buttonTarget: "curriculum" },
      welcomeEffect: { enabled: false, message: "" },
      aiSupport: {
        enabled: true, discussion: true, writing: false, papers: true, reviewRequired: true, dailyLimit: 20,
        topics: [
          { name: "문항 분석", keywords: ["문항", "난이도", "변별도", "item"] },
          { name: "AI 채점·분류", keywords: ["채점", "분류", "자동", "ai"] },
          { name: "평가 윤리", keywords: ["공정", "편향", "윤리", "개인정보"] },
        ],
        rubric: [
          { name: "데이터 근거", desc: "분석 결과를 근거로 주장하는가", keywords: ["데이터", "결과", "분석", "수치"] },
          { name: "해석의 타당성", desc: "결과를 과도하게 일반화하지 않는가", keywords: ["한계", "그러나", "다만", "however"] },
          { name: "교육적 적용", desc: "평가 개선 방안이 있는가", keywords: ["수업", "개선", "학생", "적용"] },
        ],
        writingPrompts: [],
        paperQueries: ["item analysis language testing", "automated scoring validity", "learning analytics language assessment"],
      },
    },
  ],
};
