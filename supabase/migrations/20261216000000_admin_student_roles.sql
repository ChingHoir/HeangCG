-- Keep only the two application roles: student and admin.
-- Existing projects may have been created with a legacy `teacher` role;
-- promote those users so they do not lose their management access.

update public.profiles
set role = 'admin'
where role::text = 'teacher';

alter table public.profiles
  drop constraint if exists profiles_role_is_student_or_admin;

alter table public.profiles
  add constraint profiles_role_is_student_or_admin
  check (role::text in ('student', 'admin'));

create or replace function public.is_staff()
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
