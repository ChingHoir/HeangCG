-- Study mode: students can read a lesson's questions with their answers
-- before taking a quiz, and print them as review material.
--
-- Answers stay hidden while a quiz is running: get_study_questions refuses
-- a student who has an unfinished quiz on the same lesson. Admins can turn
-- study mode off per lesson (lessons.allow_study) for lessons used as tests.

alter table public.lessons
  add column allow_study boolean not null default true;

-- list_lessons gains the allow_study column, so it is recreated.
drop function public.list_lessons();

create function public.list_lessons()
returns table (
  id uuid,
  title text,
  description text,
  "position" integer,
  is_published boolean,
  allow_study boolean,
  question_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.title, l.description, l.position, l.is_published, l.allow_study,
         (select count(*) from public.questions q where q.lesson_id = l.id and q.is_active)
  from public.lessons l
  where (select auth.uid()) is not null
    and (l.is_published or public.is_staff())
  order by l.position, l.title;
$$;

-- All active questions of a lesson, with answers, in source order.
create function public.get_study_questions(p_lesson_id uuid)
returns table (
  question_id uuid,
  source_number integer,
  prompt text,
  choices jsonb,
  correct_choice text,
  explanation text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Not signed in.' using errcode = 'insufficient_privilege';
  end if;

  if not public.is_staff() then
    if not exists (
      select 1 from public.lessons l
      where l.id = p_lesson_id and l.is_published and l.allow_study
    ) then
      raise exception 'Study mode is not available for this lesson.' using errcode = 'insufficient_privilege';
    end if;

    if exists (
      select 1 from public.quiz_attempts a
      where a.user_id = v_user and a.lesson_id = p_lesson_id and a.status = 'in_progress'
    ) then
      raise exception 'Finish your quiz on this lesson before studying the answers.'
        using errcode = 'insufficient_privilege';
    end if;
  end if;

  return query
  select q.id,
         q.source_number,
         q.prompt,
         (select jsonb_agg(jsonb_build_object('key', c ->> 'key', 'text', c ->> 'text') order by ord)
            from jsonb_array_elements(q.choices) with ordinality as t(c, ord)),
         q.correct_choice,
         q.explanation
  from public.questions q
  where q.lesson_id = p_lesson_id and q.is_active
  order by q.source_number nulls last, q.created_at, q.id;
end;
$$;

revoke execute on function public.list_lessons(), public.get_study_questions(uuid) from public, anon;
grant execute on function public.list_lessons(), public.get_study_questions(uuid) to authenticated;
