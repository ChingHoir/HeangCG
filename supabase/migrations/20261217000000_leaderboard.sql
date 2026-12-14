-- Points, levels and a leaderboard.
--
-- Points come from submitted quizzes only (score is set by submit_attempt,
-- so students cannot inflate it):
--   10 points per correct answer
--   +50 bonus for 90 % or more, or +100 for a perfect score (quizzes of 10+ questions)
-- src/lib/game.ts mirrors this rule for display; keep them in step.
--
-- Students still cannot read each other's attempts. The leaderboard functions
-- return only a display name and totals, never user ids, emails or answers.
-- Only students are ranked; admins are not.

create function public.attempt_points(p_score integer, p_count integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_score, 0) * 10
       + case
           when p_count >= 10 and p_score = p_count then 100
           when p_count >= 10 and p_score * 10 >= p_count * 9 then 50
           else 0
         end;
$$;

create index quiz_attempts_submitted_idx on public.quiz_attempts (completed_at)
  where status = 'submitted';

-- Internal: totals and rank per student. Not callable by clients.
create function public.leaderboard_rows(p_since timestamptz, p_lesson_id uuid)
returns table (
  user_id uuid,
  player_name text,
  points bigint,
  quizzes bigint,
  correct bigint,
  answered bigint,
  best_percent integer,
  last_played timestamptz,
  rank bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with totals as (
    select a.user_id,
           sum(public.attempt_points(a.score, a.question_count))::bigint as points,
           count(*)::bigint as quizzes,
           sum(a.score)::bigint as correct,
           sum(a.question_count)::bigint as answered,
           max(round(100.0 * a.score / nullif(a.question_count, 0)))::integer as best_percent,
           max(a.completed_at) as last_played
    from public.quiz_attempts a
    where a.status = 'submitted'
      and (p_since is null or a.completed_at >= p_since)
      and (p_lesson_id is null or a.lesson_id = p_lesson_id)
    group by a.user_id
  )
  select t.user_id,
         coalesce(nullif(btrim(p.full_name), ''), 'Player ' || upper(left(replace(t.user_id::text, '-', ''), 4))),
         t.points, t.quizzes, t.correct, t.answered, t.best_percent, t.last_played,
         rank() over (order by t.points desc)
  from totals t
  join public.profiles p on p.id = t.user_id and p.role = 'student';
$$;

-- The top `p_limit` players, plus the caller's own row when they are lower down.
-- p_period: 'week' (last 7 days), 'month' (last 30 days) or 'all'.
create function public.get_leaderboard(p_period text default 'all', p_lesson_id uuid default null, p_limit integer default 50)
returns table (
  rank bigint,
  player_name text,
  points bigint,
  quizzes bigint,
  correct bigint,
  answered bigint,
  best_percent integer,
  is_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_since timestamptz;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  if v_user is null then
    raise exception 'Not signed in.' using errcode = 'insufficient_privilege';
  end if;
  if p_period is null or p_period not in ('week', 'month', 'all') then
    raise exception 'Unknown period.' using errcode = 'invalid_parameter_value';
  end if;
  if p_lesson_id is not null and not exists (
    select 1 from public.lessons l where l.id = p_lesson_id and (l.is_published or public.is_staff())
  ) then
    raise exception 'Lesson not found.' using errcode = 'no_data_found';
  end if;

  v_since := case p_period
               when 'week' then now() - interval '7 days'
               when 'month' then now() - interval '30 days'
             end;

  return query
  select o.rank, o.player_name, o.points, o.quizzes, o.correct, o.answered, o.best_percent, o.user_id = v_user
  from (
    select r.*,
           row_number() over (order by r.points desc, r.correct desc, r.last_played, r.player_name) as pos
    from public.leaderboard_rows(v_since, p_lesson_id) r
  ) o
  where o.pos <= v_limit or o.user_id = v_user
  order by o.pos;
end;
$$;

-- The caller's all-time totals and rank (rank is null until they finish a quiz).
create function public.get_player_stats()
returns table (points bigint, quizzes bigint, correct bigint, rank bigint, players bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with r as (select * from public.leaderboard_rows(null, null)),
       me as (select * from r where r.user_id = (select auth.uid()))
  select coalesce((select me.points from me), 0),
         coalesce((select me.quizzes from me), 0),
         coalesce((select me.correct from me), 0),
         (select me.rank from me),
         (select count(*) from r)
  where (select auth.uid()) is not null;
$$;

revoke execute on function public.attempt_points(integer, integer), public.leaderboard_rows(timestamptz, uuid),
  public.get_leaderboard(text, uuid, integer), public.get_player_stats()
  from public, anon, authenticated;

grant execute on function public.attempt_points(integer, integer), public.get_leaderboard(text, uuid, integer),
  public.get_player_stats()
  to authenticated;
