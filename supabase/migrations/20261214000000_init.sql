-- Quiz Review: initial schema, row level security and RPCs.
--
-- Security model
--   * Students never read the `questions` table directly. Quiz content comes
--     from SECURITY DEFINER functions that only reveal `correct_choice` and
--     `explanation` once the attempt has been submitted.
--   * Students can read/write only their own attempts and answers (RLS), and
--     only the columns they need (column privileges).
--   * Admins (profiles.role) manage lessons and questions; the
--     policies check the role in the database, not just in the app.

-- ---------------------------------------------------------------------------
-- Types

create type public.user_role as enum ('student', 'admin');
create type public.attempt_status as enum ('in_progress', 'submitted', 'abandoned');

-- ---------------------------------------------------------------------------
-- Tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  role public.user_role not null default 'student',
  created_at timestamptz not null default now()
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  position integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  prompt text not null check (char_length(prompt) between 1 and 5000),
  -- [{"key": "A", "text": "..."}, ...]
  choices jsonb not null,
  correct_choice text not null,
  explanation text check (char_length(explanation) <= 5000),
  -- where the question came from, e.g. "840qcm.pdf #12"
  source text check (char_length(source) <= 300),
  -- number printed in the source document; used for ordering in admin views
  source_number integer,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint choices_shape check (
    jsonb_typeof(choices) = 'array'
    and jsonb_array_length(choices) between 2 and 6
  ),
  constraint correct_choice_is_a_choice check (
    choices @> jsonb_build_array(jsonb_build_object('key', correct_choice))
  )
);

create index questions_lesson_idx on public.questions (lesson_id, source_number);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete restrict,
  question_count integer not null check (question_count > 0),
  status public.attempt_status not null default 'in_progress',
  current_index integer not null default 0 check (current_index >= 0),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  score integer check (score >= 0),
  constraint current_index_in_range check (current_index < question_count),
  constraint score_in_range check (score is null or score <= question_count),
  constraint submitted_has_score check (status <> 'submitted' or (score is not null and completed_at is not null))
);

-- at most one unfinished attempt per student and lesson
create unique index quiz_attempts_one_open_idx
  on public.quiz_attempts (user_id, lesson_id)
  where status = 'in_progress';
create index quiz_attempts_user_idx on public.quiz_attempts (user_id, started_at desc);

create table public.attempt_questions (
  attempt_id uuid not null references public.quiz_attempts (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete restrict,
  display_order integer not null check (display_order >= 0),
  primary key (attempt_id, question_id),
  unique (attempt_id, display_order)
);

create index attempt_questions_question_idx on public.attempt_questions (question_id);

create table public.attempt_answers (
  attempt_id uuid not null references public.quiz_attempts (id) on delete cascade,
  question_id uuid not null,
  selected_choice text not null check (char_length(selected_choice) between 1 and 5),
  answered_at timestamptz not null default now(),
  primary key (attempt_id, question_id),
  -- an answer can only exist for a question that is part of the attempt
  foreign key (attempt_id, question_id)
    references public.attempt_questions (attempt_id, question_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Helpers

create function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger lessons_touch before update on public.lessons
  for each row execute function public.touch_updated_at();
create trigger questions_touch before update on public.questions
  for each row execute function public.touch_updated_at();
create trigger quiz_attempts_touch before update on public.quiz_attempts
  for each row execute function public.touch_updated_at();

-- New auth users get a student profile.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Answers: only for unfinished attempts, only valid choice keys, server time.
create function public.check_attempt_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.attempt_status;
  v_choices jsonb;
begin
  select a.status into v_status from public.quiz_attempts a where a.id = new.attempt_id;
  if v_status is distinct from 'in_progress' then
    raise exception 'This quiz is no longer in progress.' using errcode = 'check_violation';
  end if;

  select q.choices into v_choices from public.questions q where q.id = new.question_id;
  if v_choices is null or not v_choices @> jsonb_build_array(jsonb_build_object('key', new.selected_choice)) then
    raise exception 'Invalid choice.' using errcode = 'check_violation';
  end if;

  new.answered_at := now();
  return new;
end;
$$;

create trigger attempt_answers_check
  before insert or update on public.attempt_answers
  for each row execute function public.check_attempt_answer();

-- ---------------------------------------------------------------------------
-- Privileges. Supabase grants everything to anon/authenticated by default;
-- narrow that down, then let RLS decide which rows.

revoke all on public.profiles, public.lessons, public.questions, public.quiz_attempts,
  public.attempt_questions, public.attempt_answers from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

grant select, insert, update, delete on public.lessons to authenticated;
grant select, insert, update, delete on public.questions to authenticated;

grant select on public.quiz_attempts to authenticated;
grant update (current_index) on public.quiz_attempts to authenticated;

grant select on public.attempt_questions to authenticated;

grant select on public.attempt_answers to authenticated;
grant insert (attempt_id, question_id, selected_choice) on public.attempt_answers to authenticated;
grant update (attempt_id, question_id, selected_choice) on public.attempt_answers to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security

alter table public.profiles enable row level security;
alter table public.lessons enable row level security;
alter table public.questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.attempt_questions enable row level security;
alter table public.attempt_answers enable row level security;

-- profiles
create policy "Read own profile; staff read all" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));
create policy "Update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- lessons
create policy "Read published lessons; staff read all" on public.lessons
  for select to authenticated
  using (is_published or (select public.is_staff()));
create policy "Staff insert lessons" on public.lessons
  for insert to authenticated with check ((select public.is_staff()));
create policy "Staff update lessons" on public.lessons
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "Staff delete lessons" on public.lessons
  for delete to authenticated using ((select public.is_staff()));

-- questions: staff only (students get questions through the functions below)
create policy "Staff read questions" on public.questions
  for select to authenticated using ((select public.is_staff()));
create policy "Staff insert questions" on public.questions
  for insert to authenticated with check ((select public.is_staff()));
create policy "Staff update questions" on public.questions
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "Staff delete questions" on public.questions
  for delete to authenticated using ((select public.is_staff()));

-- quiz_attempts
create policy "Read own attempts" on public.quiz_attempts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Update own open attempts" on public.quiz_attempts
  for update to authenticated
  using (user_id = (select auth.uid()) and status = 'in_progress')
  with check (user_id = (select auth.uid()) and status = 'in_progress');

-- attempt_questions
create policy "Read own attempt questions" on public.attempt_questions
  for select to authenticated
  using (exists (
    select 1 from public.quiz_attempts a
    where a.id = attempt_id and a.user_id = (select auth.uid())
  ));

-- attempt_answers
create policy "Read own answers" on public.attempt_answers
  for select to authenticated
  using (exists (
    select 1 from public.quiz_attempts a
    where a.id = attempt_id and a.user_id = (select auth.uid())
  ));
create policy "Answer own open attempts" on public.attempt_answers
  for insert to authenticated
  with check (exists (
    select 1 from public.quiz_attempts a
    where a.id = attempt_id and a.user_id = (select auth.uid()) and a.status = 'in_progress'
  ));
create policy "Change answers in own open attempts" on public.attempt_answers
  for update to authenticated
  using (exists (
    select 1 from public.quiz_attempts a
    where a.id = attempt_id and a.user_id = (select auth.uid()) and a.status = 'in_progress'
  ))
  with check (exists (
    select 1 from public.quiz_attempts a
    where a.id = attempt_id and a.user_id = (select auth.uid()) and a.status = 'in_progress'
  ));

-- ---------------------------------------------------------------------------
-- Functions used by the app

-- Lessons a student can take, with the number of active questions.
create function public.list_lessons()
returns table (
  id uuid,
  title text,
  description text,
  "position" integer,
  is_published boolean,
  question_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.title, l.description, l.position, l.is_published,
         (select count(*) from public.questions q where q.lesson_id = l.id and q.is_active)
  from public.lessons l
  where (select auth.uid()) is not null
    and (l.is_published or public.is_staff())
  order by l.position, l.title;
$$;

-- Start a quiz with `p_count` random questions (null = all of them).
-- With p_replace = true an unfinished attempt for the lesson is abandoned.
create function public.start_attempt(p_lesson_id uuid, p_count integer default null, p_replace boolean default false)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_available integer;
  v_count integer;
  v_attempt uuid;
begin
  if v_user is null then
    raise exception 'Not signed in.' using errcode = 'insufficient_privilege';
  end if;
  if p_count is not null and (p_count < 1 or p_count > 10000) then
    raise exception 'Invalid question count.' using errcode = 'invalid_parameter_value';
  end if;
  if not exists (
    select 1 from public.lessons l
    where l.id = p_lesson_id and (l.is_published or public.is_staff())
  ) then
    raise exception 'Lesson not found.' using errcode = 'no_data_found';
  end if;

  if p_replace then
    update public.quiz_attempts
       set status = 'abandoned', completed_at = now()
     where user_id = v_user and lesson_id = p_lesson_id and status = 'in_progress';
  elsif exists (
    select 1 from public.quiz_attempts
    where user_id = v_user and lesson_id = p_lesson_id and status = 'in_progress'
  ) then
    raise exception 'You already have an unfinished quiz for this lesson.' using errcode = 'unique_violation';
  end if;

  select count(*) into v_available
  from public.questions q where q.lesson_id = p_lesson_id and q.is_active;
  if v_available = 0 then
    raise exception 'This lesson has no questions yet.' using errcode = 'no_data_found';
  end if;
  v_count := least(coalesce(p_count, v_available), v_available);

  insert into public.quiz_attempts (user_id, lesson_id, question_count)
  values (v_user, p_lesson_id, v_count)
  returning id into v_attempt;

  insert into public.attempt_questions (attempt_id, question_id, display_order)
  select v_attempt, picked.id, (row_number() over (order by picked.r)) - 1
  from (
    select q.id, random() as r
    from public.questions q
    where q.lesson_id = p_lesson_id and q.is_active
    order by r
    limit v_count
  ) picked;

  return v_attempt;
end;
$$;

-- Questions of one of the caller's attempts, in display order. The correct
-- answer and explanation are only returned after submission.
create function public.get_attempt_questions(p_attempt_id uuid)
returns table (
  display_order integer,
  question_id uuid,
  prompt text,
  choices jsonb,
  selected_choice text,
  correct_choice text,
  explanation text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status public.attempt_status;
begin
  select a.status into v_status
  from public.quiz_attempts a
  where a.id = p_attempt_id and a.user_id = auth.uid();

  if v_status is null then
    raise exception 'Quiz not found.' using errcode = 'no_data_found';
  end if;

  return query
  select aq.display_order,
         q.id,
         q.prompt,
         -- only key and text of each choice, nothing else
         (select jsonb_agg(jsonb_build_object('key', c ->> 'key', 'text', c ->> 'text') order by ord)
            from jsonb_array_elements(q.choices) with ordinality as t(c, ord)),
         ans.selected_choice,
         case when v_status = 'submitted' then q.correct_choice end,
         case when v_status = 'submitted' then q.explanation end
  from public.attempt_questions aq
  join public.questions q on q.id = aq.question_id
  left join public.attempt_answers ans
    on ans.attempt_id = aq.attempt_id and ans.question_id = aq.question_id
  where aq.attempt_id = p_attempt_id
  order by aq.display_order;
end;
$$;

-- Submit an attempt: score it and lock it.
create function public.submit_attempt(p_attempt_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_score integer;
begin
  perform 1 from public.quiz_attempts a
  where a.id = p_attempt_id and a.user_id = auth.uid() and a.status = 'in_progress'
  for update;
  if not found then
    raise exception 'Quiz not found or already submitted.' using errcode = 'no_data_found';
  end if;

  select count(*) into v_score
  from public.attempt_answers ans
  join public.questions q on q.id = ans.question_id
  where ans.attempt_id = p_attempt_id and ans.selected_choice = q.correct_choice;

  update public.quiz_attempts
     set status = 'submitted', score = v_score, completed_at = now()
   where id = p_attempt_id;

  return v_score;
end;
$$;

-- Give up an unfinished attempt.
create function public.abandon_attempt(p_attempt_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.quiz_attempts
     set status = 'abandoned', completed_at = now()
   where id = p_attempt_id and user_id = auth.uid() and status = 'in_progress';
  if not found then
    raise exception 'Quiz not found or already finished.' using errcode = 'no_data_found';
  end if;
end;
$$;

-- Number of answers saved in each of the given attempts. Runs with the
-- caller's rights, so RLS limits it to their own attempts.
create function public.attempt_answer_counts(p_attempt_ids uuid[])
returns table (attempt_id uuid, answered bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select ans.attempt_id, count(*)
  from public.attempt_answers ans
  where ans.attempt_id = any (p_attempt_ids)
  group by ans.attempt_id;
$$;

revoke execute on function public.attempt_answer_counts(uuid[]) from public, anon;
grant execute on function public.attempt_answer_counts(uuid[]) to authenticated;

revoke execute on function public.is_staff(), public.list_lessons(),
  public.start_attempt(uuid, integer, boolean), public.get_attempt_questions(uuid),
  public.submit_attempt(uuid), public.abandon_attempt(uuid),
  public.handle_new_user(), public.check_attempt_answer(), public.touch_updated_at()
  from public, anon;

grant execute on function public.is_staff(), public.list_lessons(),
  public.start_attempt(uuid, integer, boolean), public.get_attempt_questions(uuid),
  public.submit_attempt(uuid), public.abandon_attempt(uuid)
  to authenticated;
