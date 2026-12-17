create extension if not exists pgcrypto;

create table if not exists public.app_owner (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.app_owner enable row level security;
revoke all on table public.app_owner from anon, authenticated;

create or replace function public.is_app_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.app_owner
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_app_owner() from public;
grant execute on function public.is_app_owner() to authenticated;

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  whatsapp text not null check (char_length(btrim(whatsapp)) between 8 and 20),
  address text not null check (char_length(btrim(address)) between 5 and 500),
  state text not null check (
    state in (
      'Sabah',
      'Sarawak',
      'Terengganu',
      'Selangor',
      'Kelantan',
      'Johor',
      'Melaka',
      'Negeri Sembilan'
    )
  ),
  consent boolean not null default false check (consent),
  created_at timestamptz not null default now(),
  screening_status text not null default 'pending'
    check (screening_status in ('pending', 'genuine', 'not_genuine')),
  sold_at timestamptz
);

create or replace function public.prepare_lead_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  new.whatsapp := btrim(new.whatsapp);
  new.address := btrim(new.address);
  new.created_at := now();
  new.screening_status := 'pending';
  new.sold_at := null;
  return new;
end;
$$;

drop trigger if exists prepare_lead_submission on public.leads;
create trigger prepare_lead_submission
before insert on public.leads
for each row execute function public.prepare_lead_submission();

alter table public.leads enable row level security;

revoke all on table public.leads from anon, authenticated;
grant insert on table public.leads to anon;
grant select on table public.leads to authenticated;
grant update (sold_at) on table public.leads to authenticated;

drop policy if exists "Public can submit a lead" on public.leads;
create policy "Public can submit a lead"
on public.leads
for insert
to anon
with check (
  consent is true
  and screening_status = 'pending'
  and sold_at is null
);

drop policy if exists "Only the owner can view leads" on public.leads;
create policy "Only the owner can view leads"
on public.leads
for select
to authenticated
using ((select public.is_app_owner()));

drop policy if exists "Only the owner can mark sales" on public.leads;
create policy "Only the owner can mark sales"
on public.leads
for update
to authenticated
using ((select public.is_app_owner()))
with check ((select public.is_app_owner()));
