-- CRM Próspera — estrutura do banco compartilhado (Supabase)
-- Rode este arquivo inteiro no Supabase: menu "SQL Editor" → "New query" → colar → "Run".

-- 1) Quem da equipe pode acessar o CRM (e-mails dos usuários do Supabase Auth)
create table if not exists public.equipe (
  email text primary key
);
alter table public.equipe enable row level security;
-- (sem políticas: a lista só é editada pelo painel do Supabase / SQL Editor)

create or replace function public.eh_da_equipe()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.equipe
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 2) Cadastros de motoristas
create table if not exists public.motoristas (
  id             uuid primary key,
  cpf            text not null unique,
  dados          jsonb not null,
  atualizado_em  timestamptz not null default now(),
  atualizado_por text
);
alter table public.motoristas enable row level security;

drop policy if exists "equipe le"      on public.motoristas;
drop policy if exists "equipe insere"  on public.motoristas;
drop policy if exists "equipe altera"  on public.motoristas;
drop policy if exists "equipe exclui"  on public.motoristas;
create policy "equipe le"     on public.motoristas for select to authenticated using (public.eh_da_equipe());
create policy "equipe insere" on public.motoristas for insert to authenticated with check (public.eh_da_equipe());
create policy "equipe altera" on public.motoristas for update to authenticated using (public.eh_da_equipe()) with check (public.eh_da_equipe());
create policy "equipe exclui" on public.motoristas for delete to authenticated using (public.eh_da_equipe());

-- 3) Atualização em tempo real entre os computadores da equipe
do $$
begin
  alter publication supabase_realtime add table public.motoristas;
exception when duplicate_object then null;
end $$;

-- 4) Libere os e-mails da equipe (troque pelos e-mails reais e rode de novo quando entrar alguém):
-- insert into public.equipe (email) values ('pessoa1@prospera.com.br'), ('pessoa2@prospera.com.br');
