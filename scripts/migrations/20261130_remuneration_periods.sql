-- Pay rates with an effective month, so a past month is valued at the rates in
-- force then instead of today's. Safe to run more than once.
--
-- Apply this BEFORE deploying the app version that reads the table: without it
-- the Mês and Análise screens fail to load.

create table if not exists public.remuneration_periods (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- First day of the month the rates start to apply.
  effective_from date not null check (extract(day from effective_from) = 1),
  valor_base numeric not null default 0 check (valor_base >= 0),
  valor_hora numeric not null default 0 check (valor_hora >= 0),
  valor_bonus numeric not null default 0 check (valor_bonus >= 0),
  valor_aux_transporte numeric not null default 0 check (valor_aux_transporte >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, effective_from)
);

alter table public.remuneration_periods enable row level security;

drop policy if exists remuneration_periods_owner on public.remuneration_periods;
create policy remuneration_periods_owner on public.remuneration_periods
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- The rates each user has today become their first period. It starts long
-- before the first punch, so every month already recorded keeps its numbers.
-- The valor_* columns of user_settings stay where they are but are no longer
-- read; a later migration can drop them.
insert into public.remuneration_periods
  (user_id, effective_from, valor_base, valor_hora, valor_bonus, valor_aux_transporte)
select user_id, date '2000-01-01', valor_base, valor_hora, valor_bonus, valor_aux_transporte
from public.user_settings
where valor_base > 0 or valor_hora > 0 or valor_bonus > 0 or valor_aux_transporte > 0
on conflict do nothing;
