-- CRM Próspera — estrutura do banco compartilhado (Supabase)
-- Rode este arquivo inteiro no Supabase: menu "SQL Editor" → "New query" → colar → "Run".
-- Pode rodar de novo quando o arquivo for atualizado: ele não apaga dados.

-- =====================================================================
-- 1) Quem da equipe pode acessar o CRM (e-mails dos usuários do Supabase Auth)
-- =====================================================================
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

-- =====================================================================
-- 2) Cadastros (motoristas e donos de carro)
-- =====================================================================
create table if not exists public.motoristas (
  id             uuid primary key,
  cpf            text not null,
  dados          jsonb not null,
  atualizado_em  timestamptz not null default now(),
  atualizado_por text
);
-- tipo: 'motorista' ou 'proprietario' (dono de carro). A mesma pessoa pode ser os dois.
alter table public.motoristas add column if not exists tipo text not null default 'motorista';
alter table public.motoristas drop constraint if exists motoristas_cpf_key;
do $$
begin
  alter table public.motoristas add constraint motoristas_tipo_cpf_key unique (tipo, cpf);
exception when duplicate_table or duplicate_object then null;
end $$;
do $$
begin
  alter table public.motoristas add constraint motoristas_tipo_check check (tipo in ('motorista', 'proprietario'));
exception when duplicate_object then null;
end $$;

alter table public.motoristas enable row level security;

drop policy if exists "equipe le"      on public.motoristas;
drop policy if exists "equipe insere"  on public.motoristas;
drop policy if exists "equipe altera"  on public.motoristas;
drop policy if exists "equipe exclui"  on public.motoristas;
create policy "equipe le"     on public.motoristas for select to authenticated using (public.eh_da_equipe());
create policy "equipe insere" on public.motoristas for insert to authenticated with check (public.eh_da_equipe());
create policy "equipe altera" on public.motoristas for update to authenticated using (public.eh_da_equipe()) with check (public.eh_da_equipe());
create policy "equipe exclui" on public.motoristas for delete to authenticated using (public.eh_da_equipe());

-- Atualização em tempo real entre os computadores da equipe
do $$
begin
  alter publication supabase_realtime add table public.motoristas;
exception when duplicate_object then null;
end $$;

-- =====================================================================
-- 3) Pasta PRIVADA para os documentos enviados pelos formulários do site
--    - o público só consegue ENVIAR arquivos novos (não lê, não lista, não substitui, não apaga)
--    - só a equipe consegue abrir/baixar e apagar
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "site envia documentos" on storage.objects;
drop policy if exists "equipe le documentos"  on storage.objects;
drop policy if exists "equipe apaga documentos" on storage.objects;
create policy "site envia documentos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'documentos' and name ~ '^envios/[0-9a-f-]{36}/[a-z]+\.[a-z0-9]{2,5}$');
create policy "equipe le documentos" on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and public.eh_da_equipe());
create policy "equipe apaga documentos" on storage.objects for delete to authenticated
  using (bucket_id = 'documentos' and public.eh_da_equipe());

-- =====================================================================
-- 4) Recebimento dos formulários do site
--    O site não grava direto na tabela: chama esta função, que valida tudo
--    e cria (ou complementa) a ficha no CRM.
-- =====================================================================
create or replace function public.cpf_valido(p text)
returns boolean
language plpgsql immutable
as $$
declare
  d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
  s int; t int; i int;
begin
  if length(d) <> 11 or d ~ '^(\d)\1{10}$' then return false; end if;
  for t in 9..10 loop
    s := 0;
    for i in 1..t loop
      s := s + substr(d, i, 1)::int * (t + 2 - i);
    end loop;
    if ((s * 10) % 11) % 10 <> substr(d, t + 1, 1)::int then return false; end if;
  end loop;
  return true;
end;
$$;

create or replace function public.receber_cadastro_site(
  p_tipo    text,     -- 'motorista' ou 'proprietario'
  p_envio   uuid,     -- id gerado pelo formulário; os arquivos ficam em envios/<p_envio>/
  p_dados   jsonb,    -- campos do formulário
  p_aceite  jsonb     -- { "aceito": true, "versao": "...", "url": "..." }
)
returns jsonb
language plpgsql volatile security definer
set search_path = public
as $$
declare
  v_cpf       text := regexp_replace(coalesce(p_dados ->> 'cpf', ''), '\D', '', 'g');
  v_tel       text := regexp_replace(coalesce(p_dados ->> 'telefone', ''), '\D', '', 'g');
  v_agora     text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_campos    text[] := array['nome','nascimento','email','cidade','uf','cnhNumero','cnhCategoria','cnhValidade',
                              'cnhEar','veiculoTipo','veiculoModelo','veiculoAno','placa','renavam','observacoes'];
  v_docs_ok   text[] := array['cnh','residencia','crlv'];
  v_limpos    jsonb := '{}'::jsonb;
  v_arquivos  jsonb;
  v_docs      jsonb := '{}'::jsonb;
  v_nomes     text;
  v_obrig     text[];
  v_existente public.motoristas%rowtype;
  v_dados     jsonb;
  v_id        uuid;
  v_difs      text[] := '{}';
  k text; v jsonb; d text;
begin
  -- validações
  if p_tipo not in ('motorista', 'proprietario') then raise exception 'tipo inválido'; end if;
  if coalesce((p_aceite ->> 'aceito')::boolean, false) is not true then
    raise exception 'É preciso aceitar a política de privacidade.';
  end if;
  if length(trim(coalesce(p_dados ->> 'nome', ''))) < 3 then raise exception 'Informe o nome completo.'; end if;
  if not public.cpf_valido(v_cpf) then raise exception 'CPF inválido.'; end if;
  if length(v_tel) not between 10 and 11 then raise exception 'Telefone inválido.'; end if;
  if length(trim(coalesce(p_dados ->> 'cidade', ''))) < 2 then raise exception 'Informe a cidade.'; end if;
  if exists (select 1 from public.motoristas m, jsonb_array_elements(coalesce(m.dados -> 'arquivos', '[]')) a
             where a ->> 'envio' = p_envio::text) then
    raise exception 'Este envio já foi registrado.';
  end if;

  -- campos de texto: só os conhecidos, sem excesso de tamanho
  foreach k in array v_campos loop
    v := p_dados -> k;
    if v is not null and v <> 'null'::jsonb and coalesce(v #>> '{}', '') <> '' then
      if jsonb_typeof(v) = 'boolean' then v_limpos := v_limpos || jsonb_build_object(k, v);
      else v_limpos := v_limpos || jsonb_build_object(k, left(trim(v #>> '{}'), 500));
      end if;
    end if;
  end loop;
  v_limpos := v_limpos || jsonb_build_object('nome', left(trim(p_dados ->> 'nome'), 150));
  if v_limpos ? 'uf' then v_limpos := jsonb_set(v_limpos, '{uf}', to_jsonb(upper(left(v_limpos ->> 'uf', 2)))); end if;
  if v_limpos ? 'placa' then
    v_limpos := jsonb_set(v_limpos, '{placa}', to_jsonb(upper(regexp_replace(v_limpos ->> 'placa', '[^A-Za-z0-9]', '', 'g'))));
  end if;

  -- arquivos que o formulário realmente enviou para a pasta deste envio
  select coalesce(jsonb_agg(jsonb_build_object(
           'doc', split_part(split_part(o.name, '/', 3), '.', 1),
           'path', o.name,
           'tamanho', coalesce((o.metadata ->> 'size')::bigint, 0),
           'tipoArquivo', o.metadata ->> 'mimetype',
           'envio', p_envio::text,
           'em', v_agora) order by o.name), '[]'::jsonb)
    into v_arquivos
    from storage.objects o
   where o.bucket_id = 'documentos'
     and o.name like 'envios/' || p_envio::text || '/%'
     and split_part(split_part(o.name, '/', 3), '.', 1) = any (v_docs_ok);

  v_obrig := case when p_tipo = 'proprietario' then array['cnh','residencia','crlv'] else array['cnh','residencia'] end;
  if p_tipo = 'motorista' and coalesce(v_limpos ->> 'veiculoTipo', '') = 'proprio' then v_obrig := array_append(v_obrig, 'crlv'); end if;
  foreach d in array v_obrig loop
    if not exists (select 1 from jsonb_array_elements(v_arquivos) a where a ->> 'doc' = d) then
      raise exception 'Falta enviar o documento: %', d;
    end if;
  end loop;
  for d in select distinct a ->> 'doc' from jsonb_array_elements(v_arquivos) a loop
    v_docs := v_docs || jsonb_build_object(d, true);
  end loop;
  select string_agg(case a ->> 'doc' when 'cnh' then (case when p_tipo = 'proprietario' then 'documento com foto' else 'CNH' end)
                                     when 'residencia' then 'comprovante de residência'
                                     when 'crlv' then 'CRLV' end, ', ')
    into v_nomes from jsonb_array_elements(v_arquivos) a;

  -- já existe ficha com esse CPF? complementa (sem apagar o que a equipe já preencheu)
  select * into v_existente from public.motoristas where tipo = p_tipo and cpf = v_cpf for update;

  if found then
    v_dados := v_existente.dados;
    v_limpos := v_limpos || jsonb_build_object('telefone', v_tel);
    for k, v in select * from jsonb_each(v_limpos) loop
      if coalesce(v_dados ->> k, '') = '' or v_dados ->> k = 'false' then
        v_dados := v_dados || jsonb_build_object(k, v);
      elsif v_dados ->> k is distinct from v #>> '{}' then
        v_difs := array_append(v_difs, k || ': ' || (v #>> '{}'));
      end if;
    end loop;
    v_dados := v_dados
      || jsonb_build_object(
           'documentos', coalesce(v_dados -> 'documentos', '{}'::jsonb) || v_docs,
           'arquivos', coalesce(v_dados -> 'arquivos', '[]'::jsonb) || v_arquivos,
           'aceitePrivacidade', jsonb_build_object('em', v_agora, 'versao', p_aceite ->> 'versao', 'url', p_aceite ->> 'url'),
           'atualizadoEm', v_agora,
           'historico', jsonb_build_array(jsonb_build_object(
               'em', v_agora, 'tipo', 'sistema', 'por', 'site',
               'texto', 'Novo envio pelo formulário do site' ||
                        coalesce(' — documentos: ' || v_nomes, '') ||
                        case when cardinality(v_difs) > 0
                             then '. Dados diferentes dos que já estavam na ficha (não alterados): ' || array_to_string(v_difs, '; ')
                             else '' end))
             || coalesce(v_dados -> 'historico', '[]'::jsonb));
    update public.motoristas
       set dados = v_dados, atualizado_em = now(), atualizado_por = 'site'
     where id = v_existente.id;
    v_id := v_existente.id;
  else
    v_id := gen_random_uuid();
    v_dados := v_limpos || jsonb_build_object(
      'id', v_id, 'tipo', p_tipo, 'cpf', v_cpf, 'telefone', v_tel,
      'status', 'novo', 'origem', 'Site Próspera',
      'veiculoTipo', coalesce(v_limpos ->> 'veiculoTipo', 'proprio'),
      'documentos', v_docs, 'arquivos', v_arquivos,
      'aceitePrivacidade', jsonb_build_object('em', v_agora, 'versao', p_aceite ->> 'versao', 'url', p_aceite ->> 'url'),
      'criadoEm', v_agora, 'atualizadoEm', v_agora, 'statusDesde', v_agora,
      'historico', jsonb_build_array(jsonb_build_object(
          'em', v_agora, 'tipo', 'sistema', 'por', 'site',
          'texto', 'Cadastro recebido pelo formulário do site' || coalesce(' — documentos: ' || v_nomes, ''))));
    insert into public.motoristas (id, tipo, cpf, dados, atualizado_em, atualizado_por)
    values (v_id, p_tipo, v_cpf, v_dados, now(), 'site');
  end if;

  -- não devolve dados do cadastro: o site só fica sabendo que deu certo
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.receber_cadastro_site(text, uuid, jsonb, jsonb) from public;
grant execute on function public.receber_cadastro_site(text, uuid, jsonb, jsonb) to anon, authenticated;

-- =====================================================================
-- 5) Libere os e-mails da equipe (troque pelos e-mails reais e rode de novo quando entrar alguém):
-- insert into public.equipe (email) values ('pessoa1@prospera.com.br'), ('pessoa2@prospera.com.br');
-- =====================================================================
