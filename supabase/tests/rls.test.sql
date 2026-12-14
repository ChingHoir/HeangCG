-- Row level security and RPC tests. Runs inside a transaction that is rolled
-- back, so it leaves no data behind. Any failed check raises an exception.
--   Local Supabase: psql "$(supabase status -o env | grep DB_URL ...)" -f supabase/tests/rls.test.sql
--   Plain Postgres: see supabase/tests/supabase-stub.sql
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned
begin;

-- Test helpers ---------------------------------------------------------------
create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  if p_user is null then
    execute 'set local role anon';
  else
    execute 'set local role authenticated';
  end if;
end $$;

create function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok   - % (%)', p_label, sqlerrm;
    return;
  end;
  raise exception 'FAIL - expected an error: %', p_label;
end $$;

create function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if p_ok is distinct from true then
    raise exception 'FAIL - %', p_label;
  end if;
  raise notice 'ok   - %', p_label;
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- Fixtures (as table owner) --------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@example.test', '{"full_name": "Alice"}'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@example.test', '{"full_name": "Bob"}'),
  ('00000000-0000-0000-0000-00000000000c', 'admin@example.test', '{"full_name": "Admin"}'),
  ('00000000-0000-0000-0000-00000000000d', 'carol@example.test', '{"full_name": "Carol"}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000c';

insert into public.lessons (id, title, is_published) values
  ('10000000-0000-0000-0000-000000000001', 'Lesson 1', true),
  ('10000000-0000-0000-0000-000000000002', 'Hidden lesson', false);

insert into public.questions (lesson_id, prompt, choices, correct_choice, explanation, source_number)
select '10000000-0000-0000-0000-000000000001', 'Question ' || n,
       '[{"key":"A","text":"one"},{"key":"B","text":"two"},{"key":"C","text":"three"},{"key":"D","text":"four"}]',
       'B', 'Because ' || n, n
from generate_series(1, 60) n;

create temporary table t_questions as select id from public.questions;
grant select on t_questions to authenticated;

-- Profiles -------------------------------------------------------------------
select pg_temp.check((select count(*) from public.profiles) = 4, 'signup trigger created profiles');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.profiles) = 1, 'student sees only own profile');
select pg_temp.expect_error($$update public.profiles set role = 'admin' where id = auth.uid()$$, 'student cannot change own role');
update public.profiles set full_name = 'Alice A.' where id = auth.uid();
select pg_temp.check((select full_name from public.profiles where id = auth.uid()) = 'Alice A.', 'student can rename self');

-- Questions are hidden from students ---------------------------------------------
select pg_temp.check((select count(*) from public.questions) = 0, 'student cannot read questions table');
select pg_temp.expect_error($$insert into public.questions (lesson_id, prompt, choices, correct_choice) values ('10000000-0000-0000-0000-000000000001', 'x', '[{"key":"A","text":"a"},{"key":"B","text":"b"}]', 'A')$$, 'student cannot create questions');
select pg_temp.check((select count(*) from public.lessons) = 1, 'student sees only published lessons');
select pg_temp.check((select question_count from public.list_lessons() where id = '10000000-0000-0000-0000-000000000001') = 60, 'list_lessons counts questions');

-- Study mode before a quiz ---------------------------------------------------------
select pg_temp.check((select count(*) from public.get_study_questions('10000000-0000-0000-0000-000000000001')) = 60, 'student can study a lesson');
select pg_temp.check(
  (select bool_and(correct_choice = 'B' and explanation like 'Because %') from public.get_study_questions('10000000-0000-0000-0000-000000000001')),
  'study mode shows answers and explanations');
select pg_temp.check(
  (select array_agg(source_number order by source_number) = array_agg(source_number) from public.get_study_questions('10000000-0000-0000-0000-000000000001')),
  'study questions come in source order');
select pg_temp.expect_error($$select * from public.get_study_questions('10000000-0000-0000-0000-000000000002')$$, 'student cannot study an unpublished lesson');

-- Starting and taking a quiz -----------------------------------------------------
select pg_temp.expect_error($$insert into public.quiz_attempts (lesson_id, question_count) values ('10000000-0000-0000-0000-000000000001', 5)$$, 'student cannot insert attempts directly');
select pg_temp.expect_error($$select public.start_attempt('10000000-0000-0000-0000-000000000002', 50)$$, 'cannot start an unpublished lesson');

create temporary table t_ids (name text primary key, id uuid);
grant all on t_ids to authenticated;
insert into t_ids select 'alice', public.start_attempt('10000000-0000-0000-0000-000000000001', 50);

select pg_temp.check((select question_count from public.quiz_attempts where id = (select id from t_ids where name = 'alice')) = 50, '50-question attempt created');
select pg_temp.check((select count(distinct question_id) from public.attempt_questions where attempt_id = (select id from t_ids where name = 'alice')) = 50, '50 distinct questions picked');
select pg_temp.expect_error($$select public.start_attempt('10000000-0000-0000-0000-000000000001', 50)$$, 'second open attempt for same lesson is refused');
select pg_temp.expect_error($$select * from public.get_study_questions('10000000-0000-0000-0000-000000000001')$$, 'study mode is locked while a quiz is in progress');

select pg_temp.check(
  (select bool_and(correct_choice is null and explanation is null) from public.get_attempt_questions((select id from t_ids where name = 'alice'))),
  'answers and explanations hidden before submission');
select pg_temp.check(
  (select bool_and(not (choices::text ilike '%correct%')) from public.get_attempt_questions((select id from t_ids where name = 'alice'))),
  'choices carry no correctness data');

-- answer first 10 questions correctly (B), next 5 wrongly (A)
insert into public.attempt_answers (attempt_id, question_id, selected_choice)
select attempt_id, question_id, case when display_order < 10 then 'B' else 'A' end
from public.attempt_questions
where attempt_id = (select id from t_ids where name = 'alice') and display_order < 15;
-- change one answer (upsert path)
insert into public.attempt_answers (attempt_id, question_id, selected_choice)
select attempt_id, question_id, 'C' from public.attempt_questions
where attempt_id = (select id from t_ids where name = 'alice') and display_order = 14
on conflict (attempt_id, question_id) do update set selected_choice = excluded.selected_choice;
select pg_temp.check((select count(*) from public.attempt_answers) = 15, 'answers saved');
select pg_temp.check((select answered from public.attempt_answer_counts(array[(select id from t_ids where name = 'alice')])) = 15, 'answer counts for own attempt');

select pg_temp.expect_error($$insert into public.attempt_answers (attempt_id, question_id, selected_choice)
  select attempt_id, question_id, 'Z' from public.attempt_questions
  where attempt_id = (select id from t_ids where name = 'alice') and display_order = 20$$, 'invalid choice key rejected');
select pg_temp.expect_error($$insert into public.attempt_answers (attempt_id, question_id, selected_choice)
  select (select id from t_ids where name = 'alice'), q.id, 'A' from t_questions q
  where q.id not in (select question_id from public.attempt_questions) limit 1$$, 'cannot answer a question outside the attempt');

update public.quiz_attempts set current_index = 14 where id = (select id from t_ids where name = 'alice');
select pg_temp.check((select current_index from public.quiz_attempts where id = (select id from t_ids where name = 'alice')) = 14, 'position saved');
select pg_temp.expect_error($$update public.quiz_attempts set score = 50 where id = (select id from t_ids where name = 'alice')$$, 'student cannot set own score');
select pg_temp.expect_error($$update public.quiz_attempts set status = 'submitted' where id = (select id from t_ids where name = 'alice')$$, 'student cannot set status directly');
select pg_temp.expect_error($$update public.quiz_attempts set current_index = 50 where id = (select id from t_ids where name = 'alice')$$, 'position must be inside the quiz');

create temporary table t_alice_q as
  select attempt_id, question_id, display_order from public.attempt_questions
  where attempt_id = (select id from t_ids where name = 'alice');

-- Another student cannot see or touch Alice's attempt ---------------------------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.quiz_attempts) = 0, 'other student cannot see attempt');
select pg_temp.check((select count(*) from public.attempt_answers) = 0, 'other student cannot see answers');
select pg_temp.check((select count(*) from public.attempt_questions) = 0, 'other student cannot see attempt questions');
select pg_temp.check((select count(*) from public.attempt_answer_counts(array[(select id from t_ids where name = 'alice')])) = 0, 'other student gets no answer counts');
select pg_temp.expect_error($$select * from public.get_attempt_questions((select id from t_ids where name = 'alice'))$$, 'other student cannot load attempt via RPC');
select pg_temp.expect_error($$select public.submit_attempt((select id from t_ids where name = 'alice'))$$, 'other student cannot submit attempt');
update public.quiz_attempts set current_index = 1 where id = (select id from t_ids where name = 'alice');
select pg_temp.check((select count(*) from public.get_study_questions('10000000-0000-0000-0000-000000000001')) = 60, 'another student''s open quiz does not lock study mode');
insert into t_ids select 'bob-all', public.start_attempt('10000000-0000-0000-0000-000000000001', null);
select pg_temp.check((select question_count from public.quiz_attempts where id = (select id from t_ids where name = 'bob-all')) = 60, '"all questions" attempt uses every question');
select pg_temp.expect_error($$insert into public.attempt_answers (attempt_id, question_id, selected_choice)
  select attempt_id, question_id, 'A' from t_alice_q where display_order = 40$$, 'other student cannot answer attempt');
update public.attempt_answers set selected_choice = 'D'
  where attempt_id = (select id from t_ids where name = 'alice');

-- Submission -----------------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select current_index from public.quiz_attempts where id = (select id from t_ids where name = 'alice')) = 14, 'other student position update had no effect');
select pg_temp.check((select count(*) from public.attempt_answers where selected_choice = 'D') = 0, 'other student answer update had no effect');
select pg_temp.check(public.submit_attempt((select id from t_ids where name = 'alice')) = 10, 'score counts correct answers');
select pg_temp.check(
  (select bool_and(correct_choice = 'B' and explanation like 'Because %') from public.get_attempt_questions((select id from t_ids where name = 'alice'))),
  'answers and explanations revealed after submission');
select pg_temp.expect_error($$insert into public.attempt_answers (attempt_id, question_id, selected_choice)
  select attempt_id, question_id, 'B' from public.attempt_questions where attempt_id = (select id from t_ids where name = 'alice') and display_order = 30$$, 'cannot answer after submission');
update public.attempt_answers set selected_choice = 'B' where attempt_id = (select id from t_ids where name = 'alice') and selected_choice = 'A';
select pg_temp.check((select count(*) from public.attempt_answers where selected_choice = 'A') = 4, 'cannot change answers after submission');
update public.quiz_attempts set current_index = 3 where id = (select id from t_ids where name = 'alice');
select pg_temp.check((select current_index from public.quiz_attempts where id = (select id from t_ids where name = 'alice')) = 14, 'cannot move position after submission');
select pg_temp.expect_error($$select public.submit_attempt((select id from t_ids where name = 'alice'))$$, 'cannot submit twice');
select pg_temp.check((select count(*) from public.get_study_questions('10000000-0000-0000-0000-000000000001')) = 60, 'study mode unlocks after submission');

-- Replace an unfinished attempt -----------------------------------------------------
insert into t_ids select 'alice2', public.start_attempt('10000000-0000-0000-0000-000000000001', 100);
select pg_temp.check((select question_count from public.quiz_attempts where id = (select id from t_ids where name = 'alice2')) = 60, 'count is capped at available questions');
insert into t_ids select 'alice3', public.start_attempt('10000000-0000-0000-0000-000000000001', 50, true);
select pg_temp.check((select status from public.quiz_attempts where id = (select id from t_ids where name = 'alice2')) = 'abandoned', 'replacing abandons the old attempt');

-- Leaderboard ---------------------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.attempt_answers (attempt_id, question_id, selected_choice)
select attempt_id, question_id, 'B' from public.attempt_questions
where attempt_id = (select id from t_ids where name = 'bob-all');
select pg_temp.check(public.submit_attempt((select id from t_ids where name = 'bob-all')) = 60, 'bob scores 60/60');
select pg_temp.check(public.attempt_points(60, 60) = 700, 'perfect quiz earns the bonus');
select pg_temp.check(public.attempt_points(45, 50) = 500 and public.attempt_points(44, 50) = 440 and public.attempt_points(5, 5) = 50, 'bonus rules');
select pg_temp.check((select count(*) from public.get_leaderboard('all')) = 2, 'leaderboard lists students with submitted quizzes');
select pg_temp.check(
  (select rank = 1 and player_name = 'Bob' and points = 700 and is_me from public.get_leaderboard('all') limit 1),
  'leaderboard is sorted by points and marks the caller');
select pg_temp.check(
  (select rank = 2 and player_name = 'Alice A.' and points = 100 and not is_me from public.get_leaderboard('all') offset 1),
  'second place');
select pg_temp.check((select count(*) from public.get_leaderboard('week', '10000000-0000-0000-0000-000000000001')) = 2, 'period and lesson filters');
select pg_temp.check((select points = 700 and rank = 1 and players = 2 from public.get_player_stats()), 'player stats for bob');
select pg_temp.expect_error($$select * from public.get_leaderboard('year')$$, 'unknown period rejected');
select pg_temp.expect_error($$select * from public.get_leaderboard('all', '10000000-0000-0000-0000-000000000002')$$, 'no leaderboard for an unpublished lesson');
select pg_temp.expect_error($$select * from public.leaderboard_rows(null, null)$$, 'internal leaderboard function is not callable');
select pg_temp.check((select count(*) from public.quiz_attempts) = 1, 'leaderboard does not open other students'' attempts');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) = 2 and bool_or(is_me) from public.get_leaderboard('all', null, 1)), 'caller''s row is added below the top list');
select pg_temp.check((select rank = 2 and points = 100 from public.get_player_stats()), 'player stats for alice');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select rank is null and points = 0 and players = 2 from public.get_player_stats()), 'player without quizzes has no rank');

-- Admin --------------------------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.questions) = 60, 'admin reads questions');
select pg_temp.check((select count(*) from public.lessons) = 2, 'admin sees unpublished lessons');
insert into public.questions (lesson_id, prompt, choices, correct_choice)
values ('10000000-0000-0000-0000-000000000002', 'New', '[{"key":"A","text":"a"},{"key":"B","text":"b"}]', 'A');
select pg_temp.expect_error($$insert into public.questions (lesson_id, prompt, choices, correct_choice) values ('10000000-0000-0000-0000-000000000002', 'Bad', '[{"key":"A","text":"a"},{"key":"B","text":"b"}]', 'C')$$, 'correct choice must be one of the choices');
select pg_temp.check((select count(*) from public.quiz_attempts) = 0, 'admin does not see students'' attempts');
select public.submit_attempt(public.start_attempt('10000000-0000-0000-0000-000000000001', 10));
select pg_temp.check((select count(*) from public.get_leaderboard('all')) = 2, 'admins are not ranked');
select pg_temp.expect_error($$delete from public.questions where id in (select question_id from t_alice_q)$$, 'questions used in attempts cannot be deleted');
select pg_temp.check((select count(*) from public.get_study_questions('10000000-0000-0000-0000-000000000002')) = 1, 'admin can study an unpublished lesson');
update public.lessons set allow_study = false where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.check((select not allow_study from public.list_lessons() where id = '10000000-0000-0000-0000-000000000001'), 'list_lessons reports allow_study');
select pg_temp.check((select count(*) from public.get_study_questions('10000000-0000-0000-0000-000000000001')) = 60, 'admin can study when study mode is off');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select pg_temp.expect_error($$select * from public.get_study_questions('10000000-0000-0000-0000-000000000001')$$, 'student cannot study when the admin turned study mode off');
select pg_temp.check((select count(*) from public.questions) = 0, 'study mode does not open the questions table');

-- Anonymous ---------------------------------------------------------------------------
select pg_temp.act_as(null);
select pg_temp.expect_error($$select count(*) from public.lessons$$, 'anon cannot read lessons');
select pg_temp.expect_error($$select public.start_attempt('10000000-0000-0000-0000-000000000001', 50)$$, 'anon cannot start a quiz');
select pg_temp.expect_error($$select * from public.get_study_questions('10000000-0000-0000-0000-000000000001')$$, 'anon cannot study');
select pg_temp.expect_error($$select * from public.get_leaderboard('all')$$, 'anon cannot read the leaderboard');

reset role;
rollback;
\echo 'All RLS tests passed.'
