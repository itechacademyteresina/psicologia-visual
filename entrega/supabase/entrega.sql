-- Psicologia Visual: registro de entregas + pasta privada dos PDFs
create table if not exists public.entregas (
  payment_id  text primary key,          -- id da cobrança no Asaas (pay_...)
  plano       text not null check (plano in ('basico','completo')),
  email       text,
  nome        text,
  valor       numeric(10,2),
  status      text not null default 'pendente' check (status in ('pendente','enviado','erro')),
  tentativas  int  not null default 0,
  erro        text,
  criado_em   timestamptz not null default now(),
  enviado_em  timestamptz
);
-- RLS ligado e sem policies: só o service_role (a função) acessa.
alter table public.entregas enable row level security;

-- Pasta privada para os PDFs (links assinados, nunca públicos)
insert into storage.buckets (id, name, public)
values ('produtos', 'produtos', false)
on conflict (id) do nothing;
