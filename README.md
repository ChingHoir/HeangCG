# Quiz Review

A quiz app for students. Students pick a lesson, take a randomised quiz of 50, 100 or all of its questions, can leave and resume at any time, and see their score, the correct answers and explanations after submitting. Admins manage lessons and questions, and import question banks straight from PDF files.

Built with Next.js 16 (App Router, TypeScript), Tailwind CSS 4 and Supabase (PostgreSQL, Auth, Row Level Security). Deploys to Vercel.

## Contents

- [Features](#features)
- [Setup](#setup)
  - [1. Install](#1-install)
  - [2. Create the Supabase project](#2-create-the-supabase-project)
  - [3. Environment variables](#3-environment-variables)
  - [4. Create the database schema](#4-create-the-database-schema)
  - [5. Configure Supabase Auth](#5-configure-supabase-auth)
  - [6. Run the app and make yourself an admin](#6-run-the-app-and-make-yourself-an-admin)
- [Importing questions from PDF](#importing-questions-from-pdf)
- [Deploying to Vercel](#deploying-to-vercel)
- [Tests](#tests)
- [How it works](#how-it-works)
- [Project structure](#project-structure)

## Features

### For students

- Sign up and sign in with email and password.
- **Study first:** before a quiz, read every question of a lesson with its answer and explanation (20 per page), or switch to "Test myself" to hide the answers until you tap *Show answer*. A printable study sheet (all questions, answers and an answer key) can be saved as a PDF.
- Choose a lesson, then a quiz of 50 questions, 100 questions or all questions. Questions are picked at random and shuffled for every quiz.
- Every answer and the current question position save automatically. If saving fails (for example, offline), the app keeps retrying and shows the status.
- Leave at any time and resume later, on any device, from the dashboard.
- After submitting: score, time taken, correct answers and explanations, with filters for wrong and unanswered questions.
- **Download review material** after a quiz: a printable review sheet of your mistakes only, or of every question, with your answer, the correct one and the explanation. "Download PDF" opens the browser's print window; choose *Save as PDF*. (The browser lays out Khmer text correctly, which server-side PDF libraries do not.)
- Progress page: every attempt with its points and stars, plus best and average score and recent scores for each lesson.
- **Game layer:** a player card with level, XP bar, total points and rank; lessons shown as stages with up to 3 stars (best score ≥ 50 %, 70 %, 90 %); a "Quiz complete" screen with stars, points earned and your new rank.
- **Leaderboard** (`/leaderboard`): students ranked by points, with a podium for the top three, your own row highlighted, and filters for this week, this month, all time and per lesson. Points: 10 per correct answer in a submitted quiz, +50 bonus for 90 % or more, +100 for a perfect score (quizzes of 10+ questions). Levels: level *n* starts at 50 × *n* × (*n* − 1) points (0, 100, 300, 600, 1000, …).
- Keyboard shortcuts in a quiz: ← → to move, A–D (or 1–4) to answer.

### For admins

- Create, edit, reorder, hide and delete lessons, and choose per lesson whether students may study the answers before a quiz (on by default; untick it for lessons used as tests).
- Add, edit, hide, delete and move questions between lessons (one at a time or in bulk), with search and paging.
- Import a PDF question bank: the importer finds the numbered questions, their A–D choices and the highlighted correct answer. You then review the result, fix any question without an answer, and save it to a new or existing lesson. Re-importing the same file skips duplicates.

## Setup

You need Node.js 22.12 or newer and a free [Supabase](https://supabase.com) account.

### 1. Install

```bash
cd quiz-review
npm install
```

### 2. Create the Supabase project

Create a project in the Supabase dashboard (skip this if you already have one).

### 3. Environment variables

Copy `.env.example` to `.env.local` (or `.env`) and fill in:

| Variable | Required | Where to find it |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase dashboard → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Same page → API keys → publishable key (`sb_publishable_…`). The legacy `anon` key works too, as `NEXT_PUBLIC_SUPABASE_ANON_KEY`. |
| `NEXT_PUBLIC_SITE_URL` | No | Your site's public URL, e.g. `https://quiz-review.vercel.app`. Used in sign-up confirmation emails; defaults to the URL the request came in on. |

Both Supabase values are safe in the browser: the publishable key can only do what the Row Level Security policies allow. **The app never needs the `service_role` / secret key — do not add it.**

### 4. Create the database schema

The schema — tables, RLS policies and database functions — is in [`supabase/migrations/`](supabase/migrations/). Apply the files once, in name order, either way:

1. [`20261214000000_init.sql`](supabase/migrations/20261214000000_init.sql) — tables, policies, quiz functions
2. [`20261215000000_study_mode.sql`](supabase/migrations/20261215000000_study_mode.sql) — study mode (`lessons.allow_study`, `get_study_questions`)
3. [`20261216000000_admin_student_roles.sql`](supabase/migrations/20261216000000_admin_student_roles.sql) — only `student` and `admin` roles
4. [`20261217000000_leaderboard.sql`](supabase/migrations/20261217000000_leaderboard.sql) — points and leaderboard (`attempt_points`, `get_leaderboard`, `get_player_stats`)

- **Dashboard:** open SQL Editor → New query, paste a file's contents and click Run; repeat for each file in order. Files you already ran do not need to run again.
- **Supabase CLI:**

  ```bash
  npx supabase init          # once; keeps the existing supabase/migrations folder
  npx supabase link --project-ref <your-project-ref>
  npx supabase db push
  ```

### 5. Configure Supabase Auth

In the dashboard under Authentication → URL Configuration:

- **Site URL:** `http://localhost:3000` for development (change it to your Vercel URL when you deploy).
- **Redirect URLs:** add `http://localhost:3000/**` and, later, `https://<your-app>.vercel.app/**`.

Email confirmation is on by default: new students get an email whose link opens `/auth/confirm` and signs them in. To skip it while testing, turn off Authentication → Sign In / Providers → Email → "Confirm email". Supabase's built-in email sender is heavily rate-limited; for real classes, set up custom SMTP under Authentication → Emails.

### 6. Run the app and make yourself an admin

```bash
npm run dev
```

Open <http://localhost:3000> and create an account. Everyone signs up as a **student**. To give an account admin access, run this in the Supabase SQL Editor:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

Sign out and back in; a **Manage** link appears in the header. Roles can only be changed with SQL — students cannot change their own.

## Importing questions from PDF

Go to **Manage → Import from PDF**, choose a file, and click **Read questions**. Then:

1. Check the summary. Questions without a highlighted answer (or with problems such as a missing choice) are flagged; tick "Only show questions that need checking" to see just those.
2. For a flagged question, click the correct choice to include it, or leave it unticked.
3. Choose a new lesson (it starts hidden from students) or an existing one, and click **Import**.
4. Open the lesson, review it, and tick **Visible to students** when it is ready.

What the importer expects — this is the layout of the question banks it was built for (a Word table exported to PDF):

```text
 1  | Question text …
    | A | choice text
    | B | choice text      ← the correct letter's cell is highlighted (e.g. yellow)
    | C | choice text
    | D | choice text
```

- Questions are numbered 1, 2, 3 … ; text above question 1 becomes the suggested lesson title.
- The correct answer is the choice whose letter has a coloured (non-grey) highlight behind it. A highlight that covers several letters is ignored.
- Khmer text is decoded from the fonts embedded in the PDF and put back in correct Unicode order, so imported questions are searchable and editable. For fonts such as Khmer OS, Khmer OS Battambang/Content/Siemreap, Khmer UI and DaunPenh, glyph tables in `src/lib/pdf-import/reference-fonts.json` fill gaps left by font subsetting. To add another font, run `npm run fonts:reference -- path/to/Font.ttf` on a machine that has it.
- Scanned PDFs (images of text) cannot be imported.

You can also convert a PDF from the command line, to inspect the result or import the JSON later through the same page:

```bash
npm run pdf:json -- "../840qcm.pdf" 840qcm.json
```

The five sample banks in the parent folder import as 40, 78, 215, 291 and 839 questions. 12 of them have no highlighted answer and are flagged for review. (`840qcm.pdf` ends at question 839, and question 839 has only two choices in the file.)

Uploads are limited to 8 MB (and 4.5 MB on Vercel). A file that is too large can be split, or converted with `npm run pdf:json`, which produces a much smaller JSON file.

## Deploying to Vercel

1. Push the project to a Git repository and import it in Vercel (framework preset: Next.js; root directory: `quiz-review` if the repository contains the parent folder).
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and (recommended) `NEXT_PUBLIC_SITE_URL` under Project → Settings → Environment Variables.
3. Deploy, then add the Vercel URL to Supabase's Site URL and Redirect URLs ([step 5](#5-configure-supabase-auth)).

## Tests

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # unit tests: PDF parsing, Khmer reordering, validation, helpers
npm run test:db     # database tests: RLS policies and quiz functions (see below)
```

`npm run test:db` checks the security rules in a real PostgreSQL database, for example that students cannot read questions or answers before submitting, cannot see other students' attempts, and cannot change their own score or role. It needs an **empty** throwaway PostgreSQL database (not your Supabase project — the script refuses hosted Supabase URLs):

```bash
createdb quiz_test
TEST_DATABASE_URL=postgres://postgres@localhost:5432/quiz_test npm run test:db
```

It installs a minimal stand-in for Supabase's `auth` schema, applies the migrations and runs [`supabase/tests/rls.test.sql`](supabase/tests/rls.test.sql) in a transaction that is rolled back. With the Supabase CLI and Docker you can instead run that file against the local stack (`npx supabase start`, then `psql "<DB URL>" -f supabase/tests/rls.test.sql`).

## How it works

### Data model

| Table | Purpose |
| --- | --- |
| `profiles` | One row per user: `full_name`, `role` (`student` or `admin`). Created automatically on sign-up. |
| `lessons` | `title`, `description`, plus `position` (sort order), `is_published` and `allow_study` (study mode on/off). |
| `questions` | `lesson_id`, `prompt`, `choices` (JSON: `[{"key":"A","text":"…"}, …]`), `correct_choice`, `explanation`, plus `source`, `source_number` (where it was imported from) and `is_active`. |
| `quiz_attempts` | `user_id`, `lesson_id`, `question_count`, `status` (`in_progress`, `submitted`, `abandoned`), `current_index`, `started_at`, `completed_at`, `score`. |
| `attempt_questions` | The questions drawn for an attempt and their `display_order`. |
| `attempt_answers` | `selected_choice` per attempt and question, with `answered_at`. |

### Keeping answers secret and student data private

- Students have **no access to the `questions` table**. During a quiz the app gets questions from the `get_attempt_questions` database function, which only returns `correct_choice` and `explanation` once the attempt is submitted; before that they are `null`, and the quiz page strips them again before anything reaches the browser.
- The leaderboard shows other students' **display name (`full_name`) and point totals only** — no emails, user ids, answers or attempts. `get_leaderboard` and `get_player_stats` compute totals from submitted quizzes, whose scores only `submit_attempt` can set, so points cannot be faked. Admins are not ranked. Students without a name appear as "Player XXXX".
- Study mode uses the `get_study_questions` function. It returns answers only for published lessons with `allow_study` on, and **refuses while the student has an unfinished quiz on that lesson**, so answers cannot be looked up during a quiz. Study mode opens again as soon as the quiz is submitted (or replaced). Admins can always use it.
- Quizzes are started (`start_attempt`) and scored (`submit_attempt`) by database functions, so students cannot pick their questions or set their score.
- Row Level Security limits every student to their own attempts, attempt questions and answers. Column privileges narrow writes further: a student can only update `current_index` on an open attempt and `selected_choice` on its answers. A trigger rejects answers to finished quizzes and choice keys that do not exist.
- Admin pages and Server Actions check the role on the server (`requireStaff()`), and the RLS policies check it again in the database (`is_staff()`), so a forged request cannot change lessons or questions.
- A question or lesson that students have already used cannot be deleted (it would corrupt their history); the app hides it instead.

### Autosave

Selecting a choice updates the screen immediately and queues a save. Saves are batched, retried with back-off when they fail, resumed when the browser comes back online, and flushed when the tab is hidden or the quiz is submitted. The current question is saved shortly after you move. The status ("All answers saved", "Saving…", "Couldn't save — retrying…") is announced to screen readers.

## Project structure

```text
src/
  app/
    page.tsx                     landing page
    (auth)/                      sign in, sign up, auth actions
    auth/confirm/route.ts        email confirmation links
    (app)/                       signed-in area (header, loading and error states)
      dashboard/                 lessons and unfinished quizzes
      lessons/[lessonId]/        choose quiz length and start; study/ and sheet/ (printable)
      quiz/[attemptId]/          quiz player, results/, sheet/ (printable review)
      history/                   attempts and progress
      admin/                     lessons, questions, PDF import, actions.ts
  components/                    UI, quiz player, admin forms
  lib/
    supabase/                    browser, server and proxy clients
    pdf-import/                  PDF reader, Khmer text repair, question parser
    auth.ts, data.ts, attempts.ts, study.ts, validation.ts, quiz.ts, fetch-all.ts
  proxy.ts                       session refresh and sign-in redirects
supabase/
  migrations/                    schema, RLS, functions
  tests/                         database tests
scripts/                         pdf:json, fonts:reference, test:db
docs/legacy-prototype/           the earlier browser-only prototype page, kept for reference
```
#   H e a n g C G  
 