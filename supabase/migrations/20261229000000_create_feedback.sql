create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  user_name text not null,
  user_email text,
  user_role text not null default 'Explorer' check (user_role in ('Founder', 'Co-Founder', 'Explorer')),
  rating int not null check (rating between 1 and 5),
  favorite_parts text[] not null default '{}',
  improvements text not null default '',
  bug_report text,
  would_return boolean,
  device_type text,
  created_at timestamptz not null default now()
);

alter table public.feedback enable row level security;

drop policy if exists "Anyone can submit feedback" on public.feedback;
create policy "Anyone can submit feedback"
  on public.feedback
  for insert
  to anon, authenticated
  with check (rating between 1 and 5);

drop policy if exists "Read feedback" on public.feedback;
create policy "Read feedback"
  on public.feedback
  for select
  to anon, authenticated
  using (true);

grant usage on schema public to anon, authenticated;
grant insert, select on public.feedback to anon, authenticated;
