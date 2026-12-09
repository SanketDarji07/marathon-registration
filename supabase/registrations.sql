begin;

create table if not exists public.registrations (
  id uuid primary key,
  name text not null check (char_length(name) between 2 and 120),
  mobile text not null check (mobile ~ '^[6-9][0-9]{9}$'),
  email text not null check (char_length(email) <= 254),
  age integer not null check (age between 5 and 100),
  gender text not null check (gender in ('Male', 'Female', 'Other')),
  race_category text not null check (race_category = '3K Fun Run'),
  amount_paise integer not null check (amount_paise >= 100),
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check ((paid_at is null) = (razorpay_payment_id is null))
);

alter table public.registrations enable row level security;
alter table public.registrations
  add column if not exists amount_inr numeric(10, 2)
  generated always as (amount_paise / 100.0) stored;

revoke all privileges on table public.registrations from public, anon, authenticated;
grant select, insert, update on table public.registrations to service_role;

commit;
