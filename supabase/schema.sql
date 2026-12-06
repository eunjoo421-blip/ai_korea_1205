-- =====================================================================
-- 인공지능활용영어교수법 플랫폼 — Supabase(Postgres) 스키마
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고 실행하세요. (여러 번 실행해도 안전)
--
-- 권한 원칙 (모든 확인은 서버에서 이뤄집니다)
--  · 관리자 = profiles.role = 'admin'. 역할은 SQL로만 바꿀 수 있고, 학생은 자기 역할을 바꿀 수 없습니다.
--  · 수강생은 본인 신청·출석·제출·글만 읽습니다. 다른 학생 기록은 행 수준 보안(RLS)으로 차단됩니다.
--  · 수강 신청·출석·과제 제출·투표는 아래 RPC 함수로만 기록됩니다. 함수가 마감·코드·자가 점검 기준을 확인합니다.
--  · 출석 코드는 course_secrets 테이블(관리자 전용)에만 저장됩니다.
--  · AI 결과(ai_reviews)는 Edge Function(서비스 키)만 만들 수 있습니다. AI API 키는 Edge Function 비밀 값에만 둡니다.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- 테이블 ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  sort int not null default 0,
  published boolean not null default false,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.course_secrets (
  course_id text primary key references public.courses(id) on delete cascade,
  data jsonb not null default '{"defaultCode":"","sessionCodes":{}}'
);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  sid text not null, name text not null, dept text not null, grade text not null,
  email text not null, phone text not null, motive text not null,
  status text not null default '대기' check (status in ('대기', '승인', '거절')),
  created_at timestamptz not null default now(),
  unique (course_id, user_id),
  unique (course_id, sid)
);

alter table public.enrollments add column if not exists university text not null default '';

-- 회원 명부: 사람당 1행. 수강 신청(apply_course) 때 서버가 기록·갱신합니다.
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null,
  university text not null default '',
  dept text not null,
  sid text not null,
  phone text not null,
  email text not null,
  created_at timestamptz not null default now(),   -- 최초 가입(신청) 일시
  updated_at timestamptz not null default now()
);

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses(id) on delete cascade,
  "date" date not null,
  title text not null,
  body text not null,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_key text not null,                       -- 수업 날짜 YYYY-MM-DD
  at timestamptz not null default now(),
  status text not null check (status in ('출석', '지각', '결석', '공결')),
  created_at timestamptz not null default now(),
  unique (course_id, user_id, session_key)
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  assignment_id text not null,
  file_path text not null, file_name text not null, size bigint not null, mime text,
  checks jsonb not null default '[]',
  at timestamptz not null default now(),
  late boolean not null default false,
  count int not null default 1,
  created_at timestamptz not null default now(),
  unique (course_id, user_id, assignment_id)
);

create table if not exists public.poll_votes (
  course_id text not null references public.courses(id) on delete cascade,
  poll_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  option int not null,
  created_at timestamptz not null default now(),
  primary key (course_id, poll_id, user_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author text not null,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 5000),
  topic text,
  topic_source text check (topic_source in ('ai', 'manual')),
  created_at timestamptz not null default now()
);

create table if not exists public.writings (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author text not null,
  prompt_id text not null,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 20000),
  created_at timestamptz not null default now()
);

create table if not exists public.ai_reviews (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses(id) on delete cascade,
  kind text not null check (kind in ('discussion_classify', 'discussion_summary', 'discussion_rubric', 'writing_feedback', 'paper_insight')),
  target_id text,
  owner_id uuid references auth.users(id) on delete cascade,   -- 결과를 볼 학생 (없으면 수업 전체)
  requested_by uuid references auth.users(id) on delete set null,
  scope jsonb not null,                                        -- 분석에 사용한 자료 범위
  model text,
  ai_output jsonb not null,                                    -- AI 원본 (보존)
  final_output jsonb,                                          -- 교수자가 수정한 결과
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewer text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists ai_reviews_course_idx on public.ai_reviews (course_id, created_at desc);
create index if not exists ai_reviews_quota_idx on public.ai_reviews (requested_by, created_at);

-- ---------- 권한 도우미 함수 ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_enrolled(p_course text, p_approved boolean default true) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.enrollments
                 where course_id = p_course and user_id = auth.uid() and (not p_approved or status = '승인'));
$$;

-- 가입 시 프로필 생성 (역할은 항상 student로 시작)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, lower(new.email)) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- 행 수준 보안(RLS) ----------
alter table public.profiles       enable row level security;
alter table public.courses        enable row level security;
alter table public.course_secrets enable row level security;
alter table public.enrollments    enable row level security;
alter table public.notices        enable row level security;
alter table public.attendance     enable row level security;
alter table public.submissions    enable row level security;
alter table public.poll_votes     enable row level security;
alter table public.posts          enable row level security;
alter table public.writings       enable row level security;
alter table public.ai_reviews     enable row level security;
alter table public.members        enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- profiles: 본인 것만 읽기, 변경은 관리자만 (자기 역할 올리기 불가)
create policy profiles_read  on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_admin on public.profiles for all using (public.is_admin()) with check (public.is_admin());

-- courses: 공개 과목은 누구나, 비공개·쓰기는 관리자
create policy courses_read  on public.courses for select using (published or public.is_admin());
create policy courses_admin on public.courses for all using (public.is_admin()) with check (public.is_admin());

-- course_secrets: 관리자만
create policy secrets_admin on public.course_secrets for all using (public.is_admin()) with check (public.is_admin());

-- enrollments: 본인 신청만 읽기. 신청은 apply_course 함수로만, 상태 변경은 관리자
create policy enroll_read  on public.enrollments for select using (user_id = auth.uid() or public.is_admin());
create policy enroll_admin on public.enrollments for all using (public.is_admin()) with check (public.is_admin());

-- members: 본인 정보만 읽기, 관리(수정·삭제)는 관리자. 기록은 apply_course 함수로만
create policy members_read  on public.members for select using (user_id = auth.uid() or public.is_admin());
create policy members_admin on public.members for all using (public.is_admin()) with check (public.is_admin());

-- notices: 해당 과목 신청자(승인·대기·거절)와 관리자만
create policy notices_read  on public.notices for select using (public.is_admin() or public.is_enrolled(course_id, false));
create policy notices_admin on public.notices for all using (public.is_admin()) with check (public.is_admin());

-- attendance / submissions: 본인 것만 읽기. 기록은 함수로만, 수정은 관리자
create policy att_read  on public.attendance for select using (user_id = auth.uid() or public.is_admin());
create policy att_admin on public.attendance for all using (public.is_admin()) with check (public.is_admin());
create policy sub_read  on public.submissions for select using (user_id = auth.uid() or public.is_admin());
create policy sub_admin on public.submissions for all using (public.is_admin()) with check (public.is_admin());

-- poll_votes: 결과(익명 ID)는 공개, 투표는 cast_vote 함수로만
create policy votes_read  on public.poll_votes for select using (true);
create policy votes_admin on public.poll_votes for all using (public.is_admin()) with check (public.is_admin());

-- posts: 승인된 수강생끼리 읽기·쓰기, 본인 글 삭제, 주제 지정 등 수정은 관리자
create policy posts_read   on public.posts for select using (public.is_admin() or public.is_enrolled(course_id, true));
create policy posts_insert on public.posts for insert with check (user_id = auth.uid() and public.is_enrolled(course_id, true) and topic is null and topic_source is null);
create policy posts_delete on public.posts for delete using (user_id = auth.uid() or public.is_admin());
create policy posts_admin  on public.posts for update using (public.is_admin()) with check (public.is_admin());

-- writings: 본인 글만 읽기, 승인된 수강생만 쓰기
create policy writings_read   on public.writings for select using (user_id = auth.uid() or public.is_admin());
create policy writings_insert on public.writings for insert with check (user_id = auth.uid() and public.is_enrolled(course_id, true));
create policy writings_admin  on public.writings for all using (public.is_admin()) with check (public.is_admin());

-- ai_reviews: 교수자가 승인한 결과만 학생에게 보임 (개인 평가는 본인만). 생성은 Edge Function만
create policy ai_read on public.ai_reviews for select using (
  public.is_admin()
  or (status = 'approved' and ((owner_id is null and public.is_enrolled(course_id, true)) or owner_id = auth.uid()))
  or (kind = 'paper_insight' and requested_by = auth.uid())
);
create policy ai_admin on public.ai_reviews for update using (public.is_admin()) with check (public.is_admin());
create policy ai_admin_del on public.ai_reviews for delete using (public.is_admin());

-- 게시글·글쓰기 작성자 이름은 수강 신청서의 이름으로 서버가 채웁니다(위조 방지).
create or replace function public.set_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    new.user_id := auth.uid();
    select name into new.author from public.enrollments where course_id = new.course_id and user_id = auth.uid();
    new.created_at := now();
  end if;
  return new;
end $$;
drop trigger if exists posts_author on public.posts;
create trigger posts_author before insert on public.posts for each row execute function public.set_author();
drop trigger if exists writings_author on public.writings;
create trigger writings_author before insert on public.writings for each row execute function public.set_author();

-- ---------- 일정 계산 도우미 (js/core.js buildCourse 와 같은 규칙) ----------
create or replace function public._day_no(v text) returns int language sql immutable as $$
  -- ISO 요일 번호(월=1 … 일=7)
  select case
    when v ~ '^\d+$' then case when v::int = 0 then 7 else v::int end
    else (array[7,1,2,3,4,5,6])[array_position(array['일','월','화','수','목','금','토'], left(trim(v), 1))]
  end;
$$;

create or replace function public._session_window(c jsonb, p_key text, out starts_at timestamptz, out ends_at timestamptz)
language plpgsql stable as $$
declare
  d date; s date; monday date; wk int; t text[];
begin
  begin d := p_key::date; exception when others then raise exception '수업 날짜 형식이 올바르지 않습니다.'; end;
  s := coalesce(nullif(c->>'startDate', '')::date, d);
  monday := s - (extract(isodow from s)::int - 1);
  wk := (d - monday) / 7 + 1;
  if d < s or wk > least(52, greatest(1, coalesce((c->>'weeks')::int, 15))) then raise exception '수업 기간이 아닙니다.'; end if;
  if not exists (select 1 from jsonb_array_elements_text(coalesce(c->'classDays', '["화"]')) x where public._day_no(x) = extract(isodow from d)) then
    raise exception '수업이 있는 요일이 아닙니다.';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(c->'holidays', '[]')) h where h->>'date' = p_key) then raise exception '휴강일입니다.'; end if;
  t := regexp_split_to_array(coalesce(c->>'time', '09:00-12:00'), '\s*[-~]\s*');
  starts_at := (d + t[1]::time) at time zone 'Asia/Seoul';
  ends_at   := (d + t[2]::time) at time zone 'Asia/Seoul';
end $$;

-- ---------- RPC: 수강 신청 ----------
drop function if exists public.apply_course(text, text, text, text, text, text, text, text); -- 이전 버전(대학 항목 없음)
create or replace function public.apply_course(
  p_course_id text, p_sid text, p_name text, p_university text, p_dept text, p_grade text, p_email text, p_phone text, p_motive text
) returns public.enrollments
language plpgsql security definer set search_path = public as $$
declare
  c public.courses; ap jsonb; me text; cap int; ok_cnt int; st text; r public.enrollments; pat text;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.'; end if;
  select * into c from public.courses where id = p_course_id;
  if not found or not c.published then raise exception '공개되지 않은 과목입니다.'; end if;
  ap := coalesce(c.data->'application', '{}');
  if (ap->>'open') = 'false' then raise exception '이 과목은 현재 수강 신청을 받지 않습니다.'; end if;
  if nullif(ap->>'deadline', '') is not null and now() > ((ap->>'deadline')::timestamp at time zone 'Asia/Seoul') then
    raise exception '수강 신청 기간이 끝났습니다.';
  end if;
  select lower(email) into me from auth.users where id = auth.uid();
  if lower(trim(p_email)) <> me then raise exception '로그인한 이메일과 신청서의 이메일이 같아야 합니다.'; end if;
  if coalesce(ap->>'emailDomain', '') <> '' and me not like '%@' || lower(ap->>'emailDomain') then
    raise exception '학교 이메일(@%)을 입력해 주세요.', ap->>'emailDomain';
  end if;
  pat := coalesce(nullif(ap->>'studentIdPattern', ''), '^\d{10}$');
  if trim(p_sid) !~ pat then raise exception '학번 형식이 올바르지 않습니다. (%)', coalesce(ap->>'studentIdHint', '형식 확인'); end if;
  if trim(p_name) !~ '^[가-힣a-zA-Z\s.\-]{2,30}$' then raise exception '이름은 한글 또는 영문 2~30자로 입력해 주세요.'; end if;
  if coalesce(trim(p_university), '') = '' or char_length(p_university) > 40 then raise exception '대학을 확인해 주세요.'; end if;
  if coalesce(trim(p_dept), '') = '' or char_length(p_dept) > 40 then raise exception '소속 학과를 확인해 주세요.'; end if;
  if coalesce(trim(p_grade), '') = '' then raise exception '학년을 선택해 주세요.'; end if;
  if trim(p_phone) !~ '^01[016789]-?\d{3,4}-?\d{4}$' then raise exception '010-1234-5678 형식으로 입력해 주세요.'; end if;
  if char_length(trim(p_motive)) < 20 or char_length(p_motive) > 500 then raise exception '수강 동기는 20~500자로 입력해 주세요.'; end if;
  if exists (select 1 from public.enrollments where course_id = c.id and user_id = auth.uid()) then raise exception '이미 이 과목에 신청했습니다.'; end if;
  if exists (select 1 from public.enrollments where course_id = c.id and sid = trim(p_sid)) then raise exception '이미 이 과목에 신청한 학번입니다.'; end if;

  perform pg_advisory_xact_lock(hashtext('enroll:' || c.id));          -- 정원 동시 신청 보호
  cap := coalesce(nullif(ap->>'capacity', '')::int, 0);
  select count(*) into ok_cnt from public.enrollments where course_id = c.id and status = '승인';
  st := case when (ap->>'autoApprove') = 'true' and (cap = 0 or ok_cnt < cap) then '승인' else '대기' end;

  insert into public.enrollments (course_id, user_id, sid, name, university, dept, grade, email, phone, motive, status)
  values (c.id, auth.uid(), trim(p_sid), trim(p_name), trim(p_university), trim(p_dept), p_grade, me, trim(p_phone), trim(p_motive), st)
  returning * into r;

  -- 회원 명부 기록·갱신 (최초 가입 일시 유지)
  insert into public.members (user_id, name, university, dept, sid, phone, email)
  values (auth.uid(), trim(p_name), trim(p_university), trim(p_dept), trim(p_sid), trim(p_phone), me)
  on conflict (user_id) do update
    set name = excluded.name, university = excluded.university, dept = excluded.dept, sid = excluded.sid,
        phone = excluded.phone, email = excluded.email, updated_at = now();
  return r;
end $$;

-- ---------- RPC: 회원가입 (대문 페이지 「회원가입」) ----------
-- 이메일 인증 코드로 로그인한 본인만, 자기 회원 정보만 등록·수정합니다. 이메일은 로그인 계정 값을 씁니다.
create or replace function public.register_member(
  p_name text, p_university text, p_dept text, p_sid text, p_phone text
) returns public.members
language plpgsql security definer set search_path = public as $$
declare me text; r public.members;
begin
  if auth.uid() is null then raise exception '이메일 인증(로그인)이 필요합니다.'; end if;
  if trim(p_name) !~ '^[가-힣a-zA-Z\s.\-]{2,30}$' then raise exception '이름은 한글 또는 영문 2~30자로 입력해 주세요.'; end if;
  if coalesce(trim(p_university), '') = '' or char_length(p_university) > 40 then raise exception '대학을 확인해 주세요.'; end if;
  if coalesce(trim(p_dept), '') = '' or char_length(p_dept) > 40 then raise exception '소속 학과를 확인해 주세요.'; end if;
  if trim(p_sid) !~ '^[A-Za-z0-9\-]{4,20}$' then raise exception '학번은 영문·숫자 4~20자로 입력해 주세요.'; end if;
  if trim(p_phone) !~ '^01[016789]-?\d{3,4}-?\d{4}$' then raise exception '010-1234-5678 형식으로 입력해 주세요.'; end if;
  select lower(email) into me from auth.users where id = auth.uid();
  insert into public.members (user_id, name, university, dept, sid, phone, email)
  values (auth.uid(), trim(p_name), trim(p_university), trim(p_dept), trim(p_sid), trim(p_phone), me)
  on conflict (user_id) do update
    set name = excluded.name, university = excluded.university, dept = excluded.dept, sid = excluded.sid,
        phone = excluded.phone, email = excluded.email, updated_at = now()
  returning * into r;
  return r;
end $$;
revoke all on function public.register_member(text, text, text, text, text) from anon;

-- ---------- RPC: 출석 체크 ----------
create or replace function public.check_in(p_course_id text, p_session_key text, p_code text default '')
returns public.attendance
language plpgsql security definer set search_path = public as $$
declare
  c public.courses; att jsonb; sec jsonb; w record; code text; r public.attendance; late boolean;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.'; end if;
  if not public.is_enrolled(p_course_id, true) then raise exception '수강이 승인된 과목에서만 이용할 수 있습니다.'; end if;
  select * into c from public.courses where id = p_course_id and published;
  if not found then raise exception '과목을 찾을 수 없습니다.'; end if;
  select * into w from public._session_window(c.data, p_session_key);
  att := coalesce(c.data->'attendance', '{}');
  if now() < w.starts_at - make_interval(mins => coalesce((att->>'openBeforeMin')::int, 10)) or now() > w.ends_at then
    raise exception '지금은 출석 체크 시간이 아닙니다.';
  end if;
  if (att->>'requireCode') = 'true' then
    select data into sec from public.course_secrets where course_id = c.id;
    code := coalesce(nullif(sec->'sessionCodes'->>p_session_key, ''), sec->>'defaultCode', '');
    if code = '' or upper(trim(coalesce(p_code, ''))) <> upper(code) then raise exception '출석 코드가 올바르지 않습니다.'; end if;
  end if;
  if exists (select 1 from public.attendance where course_id = c.id and user_id = auth.uid() and session_key = p_session_key) then
    raise exception '이미 출석 체크했습니다.';
  end if;
  late := now() > w.starts_at + make_interval(mins => coalesce((att->>'lateAfterMin')::int, 10));
  insert into public.attendance (course_id, user_id, session_key, at, status)
  values (c.id, auth.uid(), p_session_key, now(), case when late then '지각' else '출석' end)
  returning * into r;
  return r;
end $$;

-- ---------- RPC: 과제 제출 (마감·자가 점검 필수 항목·파일 위치를 서버에서 확인) ----------
create or replace function public.submit_assignment(
  p_course_id text, p_assignment_id text, p_file_path text, p_file_name text, p_size bigint, p_mime text, p_checks jsonb
) returns public.submissions
language plpgsql security definer set search_path = public as $$
declare
  c public.courses; a jsonb; due timestamptz; i int; miss int := 0; r public.submissions;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.'; end if;
  if not public.is_enrolled(p_course_id, true) then raise exception '수강이 승인된 과목에서만 이용할 수 있습니다.'; end if;
  select * into c from public.courses where id = p_course_id and published;
  if not found then raise exception '과목을 찾을 수 없습니다.'; end if;
  select x into a from jsonb_array_elements(coalesce(c.data->'assignments', '[]')) x where x->>'id' = p_assignment_id;
  if a is null then raise exception '과제를 찾을 수 없습니다.'; end if;
  due := (a->>'dueAt')::timestamptz;
  if due is not null and now() > due and coalesce((a->>'allowLate')::boolean, false) = false then raise exception '마감되어 제출할 수 없습니다.'; end if;
  if jsonb_typeof(coalesce(p_checks, '[]')) <> 'array' then raise exception '자가 점검 값이 올바르지 않습니다.'; end if;
  for i in 0 .. coalesce(jsonb_array_length(a->'checklist'), 0) - 1 loop
    if coalesce((a->'checklist'->i->>'required')::boolean, false) and not (coalesce(p_checks, '[]') @> jsonb_build_array(i)) then miss := miss + 1; end if;
  end loop;
  if miss > 0 then raise exception '자가 점검 필수 항목 %개를 충족해야 제출할 수 있습니다.', miss; end if;
  if p_file_path not like p_course_id || '/' || auth.uid()::text || '/' || p_assignment_id || '/%' then raise exception '파일 위치가 올바르지 않습니다.'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'submissions' and name = p_file_path) then raise exception '업로드된 파일을 찾을 수 없습니다.'; end if;
  if p_size > coalesce((a->>'maxSizeMB')::numeric, 20) * 1048576 then raise exception '파일 크기 제한을 넘었습니다.'; end if;

  insert into public.submissions (course_id, user_id, assignment_id, file_path, file_name, size, mime, checks, at, late, count)
  values (p_course_id, auth.uid(), p_assignment_id, p_file_path, left(p_file_name, 200), p_size, p_mime, coalesce(p_checks, '[]'), now(), due is not null and now() > due, 1)
  on conflict (course_id, user_id, assignment_id) do update
    set file_path = excluded.file_path, file_name = excluded.file_name, size = excluded.size, mime = excluded.mime,
        checks = excluded.checks, at = excluded.at, late = excluded.late, count = public.submissions.count + 1
  returning * into r;
  return r;
end $$;

-- ---------- RPC: 투표 ----------
create or replace function public.cast_vote(p_course_id text, p_poll_id text, p_option int)
returns public.poll_votes
language plpgsql security definer set search_path = public as $$
declare c public.courses; p jsonb; r public.poll_votes;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.'; end if;
  if not public.is_enrolled(p_course_id, true) then raise exception '수강이 승인된 과목에서만 이용할 수 있습니다.'; end if;
  select * into c from public.courses where id = p_course_id and published;
  select x into p from jsonb_array_elements(coalesce(c.data->'polls', '[]')) x where x->>'id' = p_poll_id;
  if p is null or (p->>'open') = 'false' then raise exception '마감된 투표입니다.'; end if;
  if p_option < 0 or p_option >= jsonb_array_length(p->'options') then raise exception '잘못된 선택지입니다.'; end if;
  insert into public.poll_votes (course_id, poll_id, user_id, option) values (p_course_id, p_poll_id, auth.uid(), p_option)
  on conflict (course_id, poll_id, user_id) do update set option = excluded.option, created_at = now()
  returning * into r;
  return r;
end $$;

revoke all on function public.apply_course(text, text, text, text, text, text, text, text, text) from anon;
revoke all on function public.check_in(text, text, text) from anon;
revoke all on function public.submit_assignment(text, text, text, text, bigint, text, jsonb) from anon;
revoke all on function public.cast_vote(text, text, int) from anon;

-- ---------- 파일 저장소: 제출물 (비공개 버킷) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('submissions', 'submissions', false, 52428800)
on conflict (id) do update set public = false;

drop policy if exists "sub_files_insert" on storage.objects;
drop policy if exists "sub_files_update" on storage.objects;
drop policy if exists "sub_files_read" on storage.objects;
drop policy if exists "sub_files_admin" on storage.objects;
-- 경로: {과목ID}/{사용자ID}/{과제ID}/{파일}. 승인된 수강생이 자기 폴더에만 올릴 수 있습니다.
create policy "sub_files_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'submissions' and (storage.foldername(name))[2] = auth.uid()::text and public.is_enrolled((storage.foldername(name))[1], true));
create policy "sub_files_update" on storage.objects for update to authenticated
  using (bucket_id = 'submissions' and (storage.foldername(name))[2] = auth.uid()::text);
create policy "sub_files_read" on storage.objects for select to authenticated
  using (bucket_id = 'submissions' and ((storage.foldername(name))[2] = auth.uid()::text or public.is_admin()));
create policy "sub_files_admin" on storage.objects for delete to authenticated
  using (bucket_id = 'submissions' and public.is_admin());

-- =====================================================================
-- 질의응답 게시판 + 제출물·퀴즈·질의응답 AI 분석 (관리자 전용 결과)
-- =====================================================================
create table if not exists public.questions (
  id          uuid primary key default gen_random_uuid(),
  course_id   text not null references public.courses(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  author      text not null,
  title       text not null check (char_length(title) between 2 and 120),
  body        text not null check (char_length(body) between 5 and 3000),
  category    text,                                   -- AI 분류 또는 교수자 지정
  answer      text check (answer is null or char_length(answer) <= 5000),
  answered_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists questions_course_idx on public.questions (course_id, created_at desc);
alter table public.questions enable row level security;
drop policy if exists "q_read" on public.questions;
drop policy if exists "q_insert" on public.questions;
drop policy if exists "q_admin" on public.questions;
drop policy if exists "q_own_delete" on public.questions;
-- 같은 과목의 승인된 수강생과 관리자는 질문·답변을 모두 볼 수 있습니다.
create policy "q_read" on public.questions for select to authenticated
  using (public.is_admin() or public.is_enrolled(course_id, true));
-- 학생은 본인 이름으로만 질문을 올리고, 답변·분류 칸은 비워 둬야 합니다.
create policy "q_insert" on public.questions for insert to authenticated
  with check (user_id = auth.uid() and public.is_enrolled(course_id, true) and answer is null and category is null and answered_at is null);
create policy "q_admin" on public.questions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "q_own_delete" on public.questions for delete to authenticated
  using (public.is_admin() or (user_id = auth.uid() and answer is null));

-- AI 분석 결과: 관리자만 읽고 씁니다(학생에게 공개되지 않음). 서버 함수(analyze)가 저장합니다.
create table if not exists public.ai_analyses (
  id         uuid primary key default gen_random_uuid(),
  course_id  text not null references public.courses(id) on delete cascade,
  source     text not null check (source in ('submission_item', 'submissions', 'quiz', 'qna')),
  target_id  text,                                    -- 과제 ID / 제출물 ID / 투표 ID
  scope      jsonb not null default '{}'::jsonb,      -- 분석에 사용한 자료 범위
  model      text,
  output     jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ai_analyses_course_idx on public.ai_analyses (course_id, source, created_at desc);
alter table public.ai_analyses enable row level security;
drop policy if exists "an_admin" on public.ai_analyses;
create policy "an_admin" on public.ai_analyses for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
-- AI 페이지 생성 (관리자 전용)
-- =====================================================================
-- 생성 설정(글 생성 AI·이미지 모델·이미지 스타일): 관리자만 읽고 씁니다. API 키는 여기에 넣지 않습니다.
create table if not exists public.site_settings (
  key        text primary key,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
drop policy if exists "settings_admin" on public.site_settings;
create policy "settings_admin" on public.site_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 외부 AI API 키: 정책이 하나도 없으므로 브라우저(anon·로그인 사용자)는 읽기·쓰기 모두 불가.
-- 서버 함수(studio)가 서비스 키로만 저장·사용하며, 브라우저에는 끝 4자리만 돌려줍니다.
create table if not exists public.ai_secrets (
  provider   text primary key check (provider in ('openai', 'anthropic')),
  api_key    text not null,
  last4      text not null,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
alter table public.ai_secrets enable row level security;
revoke all on public.ai_secrets from anon, authenticated;

-- 생성된 웹페이지: 공개(published) 페이지는 누구나, 초안은 관리자만 봅니다.
create table if not exists public.pages (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  title      text not null,
  data       jsonb not null default '{}'::jsonb,
  image_url  text,
  status     text not null default 'draft' check (status in ('draft', 'published')),
  course_id  text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.pages enable row level security;
drop policy if exists "pages_read" on public.pages;
drop policy if exists "pages_admin" on public.pages;
create policy "pages_read" on public.pages for select to anon, authenticated
  using (status = 'published' or public.is_admin());
create policy "pages_admin" on public.pages for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 생성 이미지 저장소: 공개 읽기, 업로드는 서버 함수(서비스 키)만
insert into storage.buckets (id, name, public, file_size_limit)
values ('page-images', 'page-images', true, 10485760)
on conflict (id) do update set public = true;
drop policy if exists "page_images_admin_delete" on storage.objects;
create policy "page_images_admin_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'page-images' and public.is_admin());

-- ---------- 실시간 퀴즈 (게임형: PIN 입장 · 제한 시간 · 빠를수록 높은 점수 · 순위) ----------
-- 문항 세트(정답 포함)와 진행 중인 판(세션)은 관리자만 직접 읽고 씁니다.
-- 학생은 로그인 없이 PIN으로 입장하며, 아래 security definer 함수로만 참여합니다.
--   · quiz_join   : PIN + 성명 + 학번 확인 → 참가자 토큰 발급
--   · quiz_answer : 서버 시각으로 제한 시간·점수 계산 (정답은 브라우저로 내려가지 않음)
--   · quiz_state  : 현재 문항·남은 시간·내 점수 (순위표는 참가자 토큰 또는 관리자만)
--   · quiz_control: 시작·다음·정답 공개·종료 (관리자만)
create table if not exists public.quiz_sets (
  id         uuid primary key default gen_random_uuid(),
  course_id  text not null,
  week       int,
  title      text not null,
  questions  jsonb not null default '[]'::jsonb,   -- [{q, options[], answer, explain, time}]
  engine     text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.quiz_sessions (
  id           uuid primary key default gen_random_uuid(),
  set_id       uuid references public.quiz_sets(id) on delete set null,
  course_id    text not null,
  week         int,
  title        text not null,
  pin          text not null unique check (pin ~ '^\d{6}$'),
  status       text not null default 'lobby' check (status in ('lobby', 'question', 'reveal', 'ended')),
  current      int not null default -1,
  q_started_at timestamptz,
  questions    jsonb not null default '[]'::jsonb,  -- 공개용 사본: [{q, options[], time}] (정답 없음)
  reveal       jsonb,
  created_by   uuid references auth.users(id),
  created_at   timestamptz not null default now(),
  ended_at     timestamptz
);
create table if not exists public.quiz_keys (           -- 판별 정답·해설 (함수만 읽음)
  session_id uuid primary key references public.quiz_sessions(id) on delete cascade,
  answers    jsonb not null,                            -- [{answer, explain}]
  created_at timestamptz not null default now()
);
create table if not exists public.quiz_players (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.quiz_sessions(id) on delete cascade,
  name       text not null,
  sid        text not null,
  token      uuid not null default gen_random_uuid(),
  score      int not null default 0,
  streak     int not null default 0,
  created_at timestamptz not null default now(),
  unique (session_id, sid)
);
create table if not exists public.quiz_answers (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.quiz_sessions(id) on delete cascade,
  player_id   uuid not null references public.quiz_players(id) on delete cascade,
  q           int not null,
  choice      int not null,
  correct     boolean not null,
  points      int not null default 0,
  ms          int not null,
  created_at  timestamptz not null default now(),
  unique (player_id, q)
);
alter table public.quiz_sets enable row level security;
alter table public.quiz_sessions enable row level security;
alter table public.quiz_keys enable row level security;
alter table public.quiz_players enable row level security;
alter table public.quiz_answers enable row level security;
revoke all on public.quiz_keys from anon, authenticated;     -- 정답표: 정책 없음 + 권한 회수
drop policy if exists "quiz_sets_admin" on public.quiz_sets;
drop policy if exists "quiz_sessions_admin" on public.quiz_sessions;
drop policy if exists "quiz_players_admin" on public.quiz_players;
drop policy if exists "quiz_answers_admin" on public.quiz_answers;
create policy "quiz_sets_admin" on public.quiz_sets for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "quiz_sessions_admin" on public.quiz_sessions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "quiz_players_admin" on public.quiz_players for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "quiz_answers_admin" on public.quiz_answers for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 판 열기: 문항 세트를 복사해 PIN을 발급 (정답은 quiz_keys로 분리)
create or replace function public.quiz_open(p_set uuid) returns public.quiz_sessions
language plpgsql security definer set search_path = public as $$
declare s public.quiz_sets; r public.quiz_sessions; v_pin text; pub jsonb; keys jsonb; q jsonb; n int;
begin
  if not public.is_admin() then raise exception '관리자만 사용할 수 있습니다.'; end if;
  select * into s from public.quiz_sets where id = p_set;
  if not found then raise exception '문항 세트를 찾을 수 없습니다.'; end if;
  n := jsonb_array_length(s.questions);
  if n < 1 or n > 30 then raise exception '문항은 1~30개여야 합니다.'; end if;
  pub := '[]'::jsonb; keys := '[]'::jsonb;
  for q in select * from jsonb_array_elements(s.questions) loop
    if jsonb_array_length(q->'options') not between 2 and 4 then raise exception '선택지는 2~4개여야 합니다.'; end if;
    if (q->>'answer')::int < 0 or (q->>'answer')::int >= jsonb_array_length(q->'options') then raise exception '정답 번호가 선택지 범위를 벗어났습니다.'; end if;
    pub := pub || jsonb_build_array(jsonb_build_object('q', q->>'q', 'options', q->'options',
      'time', greatest(5, least(120, coalesce((q->>'time')::int, 20)))));
    keys := keys || jsonb_build_array(jsonb_build_object('answer', (q->>'answer')::int, 'explain', coalesce(q->>'explain', '')));
  end loop;
  loop
    v_pin := lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from public.quiz_sessions x where x.pin = v_pin);
  end loop;
  insert into public.quiz_sessions (set_id, course_id, week, title, pin, questions, created_by)
  values (s.id, s.course_id, s.week, s.title, v_pin, pub, auth.uid()) returning * into r;
  insert into public.quiz_keys (session_id, answers) values (r.id, keys);
  return r;
end $$;

-- 학생 입장: 로그인 없이 PIN + 성명 + 학번 (같은 학번은 처음 입장한 기기의 토큰으로만 재입장)
create or replace function public.quiz_join(p_pin text, p_name text, p_sid text, p_token uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.quiz_sessions; c public.courses; pat text; hint text; p public.quiz_players; cnt int;
begin
  select * into s from public.quiz_sessions where pin = trim(p_pin) and status <> 'ended' order by created_at desc limit 1;
  if not found then raise exception '진행 중인 퀴즈가 없습니다. PIN을 확인해 주세요.'; end if;
  if trim(coalesce(p_name, '')) !~ '^[가-힣a-zA-Z\s.\-]{2,30}$' then raise exception '성명은 한글 또는 영문 2~30자로 입력해 주세요.'; end if;
  select * into c from public.courses where id = s.course_id;
  pat := coalesce(nullif(c.data->'application'->>'studentIdPattern', ''), '^\d{10}$');
  hint := coalesce(nullif(c.data->'application'->>'studentIdHint', ''), '형식 확인');
  if trim(coalesce(p_sid, '')) !~ pat then raise exception '학번 형식이 올바르지 않습니다. (%)', hint; end if;
  select * into p from public.quiz_players where session_id = s.id and sid = trim(p_sid);
  if found then
    if p_token is null or p.token <> p_token then raise exception '이미 입장한 학번입니다. 처음 입장한 기기에서 계속해 주세요.'; end if;
    update public.quiz_players set name = trim(p_name) where id = p.id returning * into p;
  else
    select count(*) into cnt from public.quiz_players where session_id = s.id;
    if cnt >= 300 then raise exception '참가 인원(300명)이 가득 찼습니다.'; end if;
    insert into public.quiz_players (session_id, name, sid) values (s.id, trim(p_name), trim(p_sid)) returning * into p;
  end if;
  return jsonb_build_object('player', p.id, 'token', p.token, 'pin', s.pin, 'title', s.title, 'name', p.name);
end $$;

-- 답 제출: 시각·점수는 서버가 계산 (정답 1000점 만점, 늦을수록 최저 500점까지 감소, 연속 정답 보너스 최대 +300)
create or replace function public.quiz_answer(p_player uuid, p_token uuid, p_q int, p_choice int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.quiz_players; s public.quiz_sessions; lim numeric; el numeric; ans int; ok boolean; pts int; st int;
begin
  select * into p from public.quiz_players where id = p_player and token = p_token;
  if not found then raise exception '입장 정보가 없습니다. 다시 입장해 주세요.'; end if;
  select * into s from public.quiz_sessions where id = p.session_id for update;
  if s.status <> 'question' or s.current <> p_q then raise exception '지금은 답할 수 없습니다.'; end if;
  lim := (s.questions->p_q->>'time')::numeric;
  el := extract(epoch from (now() - s.q_started_at));
  if el > lim + 1.5 then raise exception '시간이 끝났습니다.'; end if;
  if p_choice < 0 or p_choice >= jsonb_array_length(s.questions->p_q->'options') then raise exception '잘못된 선택지입니다.'; end if;
  if exists (select 1 from public.quiz_answers where player_id = p.id and q = p_q) then raise exception '이미 답했습니다.'; end if;
  select (answers->p_q->>'answer')::int into ans from public.quiz_keys where session_id = s.id;
  ok := p_choice = ans;
  st := case when ok then p.streak + 1 else 0 end;
  pts := case when ok then round(1000 * (1 - least(el, lim) / lim / 2)) + least(300, greatest(0, st - 1) * 100) else 0 end;
  insert into public.quiz_answers (session_id, player_id, q, choice, correct, points, ms)
  values (s.id, p.id, p_q, p_choice, ok, pts, round(least(el, lim) * 1000));
  update public.quiz_players set score = score + pts, streak = st where id = p.id;
  return jsonb_build_object('ok', true);  -- 정오는 정답 공개 때 알려 줌
end $$;

-- 진행: start/next · reveal · end (관리자만)
create or replace function public.quiz_control(p_session uuid, p_action text) returns public.quiz_sessions
language plpgsql security definer set search_path = public as $$
declare s public.quiz_sessions; n int; k jsonb; counts jsonb; i int;
begin
  if not public.is_admin() then raise exception '관리자만 사용할 수 있습니다.'; end if;
  select * into s from public.quiz_sessions where id = p_session for update;
  if not found then raise exception '퀴즈를 찾을 수 없습니다.'; end if;
  n := jsonb_array_length(s.questions);
  if p_action = 'next' then
    if s.status = 'question' then raise exception '먼저 정답을 공개해 주세요.'; end if;
    if s.current + 1 >= n then
      update public.quiz_sessions set status = 'ended', ended_at = now() where id = s.id returning * into s;
    else
      update public.quiz_sessions set status = 'question', current = s.current + 1, q_started_at = now(), reveal = null where id = s.id returning * into s;
    end if;
  elsif p_action = 'reveal' then
    if s.status <> 'question' then return s; end if;
    select answers->s.current into k from public.quiz_keys where session_id = s.id;
    counts := '[]'::jsonb;
    for i in 0 .. jsonb_array_length(s.questions->s.current->'options') - 1 loop
      counts := counts || to_jsonb((select count(*) from public.quiz_answers where session_id = s.id and q = s.current and choice = i));
    end loop;
    update public.quiz_sessions set status = 'reveal',
      reveal = jsonb_build_object('answer', (k->>'answer')::int, 'explain', k->>'explain', 'counts', counts)
    where id = s.id returning * into s;
  elsif p_action = 'end' then
    update public.quiz_sessions set status = 'ended', ended_at = now() where id = s.id returning * into s;
  else
    raise exception '알 수 없는 동작입니다.';
  end if;
  return s;
end $$;

-- 상태 조회 (학생 폴링 · 진행 화면 공용)
create or replace function public.quiz_state(p_pin text, p_player uuid default null, p_token uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.quiz_sessions; p public.quiz_players; adm boolean := public.is_admin(); me boolean := false;
  out jsonb; qq jsonb; lim numeric; el numeric; a public.quiz_answers; rk int;
begin
  select * into s from public.quiz_sessions where pin = trim(p_pin) order by created_at desc limit 1;
  if not found then raise exception '퀴즈를 찾을 수 없습니다. PIN을 확인해 주세요.'; end if;
  if p_player is not null then
    select * into p from public.quiz_players where id = p_player and token = p_token and session_id = s.id;
    me := found;
  end if;
  out := jsonb_build_object('id', case when adm then to_jsonb(s.id) else null end, 'title', s.title, 'pin', s.pin, 'status', s.status, 'current', s.current,
    'total', jsonb_array_length(s.questions),
    'players', (select count(*) from public.quiz_players where session_id = s.id));
  if s.status in ('question', 'reveal') then
    qq := s.questions->s.current;
    lim := (qq->>'time')::numeric;
    el := extract(epoch from (now() - s.q_started_at));
    out := out || jsonb_build_object('question', qq, 'remaining_ms', greatest(0, round((lim - el) * 1000)),
      'answered', (select count(*) from public.quiz_answers x where x.session_id = s.id and x.q = s.current));
  end if;
  if s.status = 'reveal' then out := out || jsonb_build_object('reveal', s.reveal); end if;
  if adm or me then
    if s.status in ('reveal', 'ended') then
      out := out || jsonb_build_object('top', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'score', x.score) order by x.score desc, x.created_at)
        from (select name, score, created_at from public.quiz_players where session_id = s.id order by score desc, created_at limit 5) x), '[]'::jsonb));
    end if;
  end if;
  if adm and s.status = 'lobby' then
    out := out || jsonb_build_object('names', coalesce((select jsonb_agg(name order by created_at) from public.quiz_players where session_id = s.id), '[]'::jsonb));
  end if;
  if me then
    select * into a from public.quiz_answers x where x.player_id = p.id and x.q = s.current;
    select count(*) + 1 into rk from public.quiz_players where session_id = s.id and (score > p.score);
    out := out || jsonb_build_object('me', jsonb_build_object('name', p.name, 'score', p.score, 'rank', rk, 'streak', p.streak,
      'answered', a.id is not null, 'choice', case when a.id is not null then a.choice end,
      'correct', case when s.status in ('reveal', 'ended') and a.id is not null then a.correct end,
      'points', case when s.status in ('reveal', 'ended') and a.id is not null then a.points end));
  end if;
  return out;
end $$;
revoke all on function public.quiz_open(uuid) from public, anon;
revoke all on function public.quiz_control(uuid, text) from public, anon;
grant execute on function public.quiz_open(uuid) to authenticated;
grant execute on function public.quiz_control(uuid, text) to authenticated;
grant execute on function public.quiz_join(text, text, text, uuid) to anon, authenticated;
grant execute on function public.quiz_answer(uuid, uuid, int, int) to anon, authenticated;
grant execute on function public.quiz_state(text, uuid, uuid) to anon, authenticated;

-- ---------- 실시간 반영 (RLS가 그대로 적용됩니다) ----------
do $$ begin
  begin alter publication supabase_realtime add table public.poll_votes; exception when others then null; end;
  begin alter publication supabase_realtime add table public.posts; exception when others then null; end;
  begin alter publication supabase_realtime add table public.notices; exception when others then null; end;
  begin alter publication supabase_realtime add table public.ai_reviews; exception when others then null; end;
end $$;

-- ---------- 관리자 지정 (최초 1회, 해당 이메일로 한 번 로그인한 뒤 실행) ----------
-- update public.profiles set role = 'admin' where email = '교수자이메일@korea.ac.kr';
