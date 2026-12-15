-- Festas (cada uma pertence a um ano) e vendas ligadas a cada festa
create table public.eventos (
  id uuid primary key default gen_random_uuid(),
  ano integer not null,
  nome text not null,
  data date,
  local text,
  flyer_url text,
  info text,
  custo numeric not null default 0,
  ordem integer not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.eventos enable row level security;
create policy "autorizados veem eventos" on public.eventos for select to authenticated using (private.is_promoter() or private.is_socio());
create policy "socio cria evento" on public.eventos for insert to authenticated with check (private.is_socio());
create policy "socio edita evento" on public.eventos for update to authenticated using (private.is_socio()) with check (private.is_socio());
create policy "socio remove evento" on public.eventos for delete to authenticated using (private.is_socio());
create index eventos_ano_idx on public.eventos (ano, ordem);

-- as vendas existentes eram testes
delete from public.vendas;
alter table public.vendas add column evento_id uuid not null references public.eventos(id) on delete restrict;
create index vendas_evento_idx on public.vendas (evento_id);

-- só o admin (dono da LTB) libera e remove emails
create or replace function private.is_admin() returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'); $$;
create policy "admin ve autorizados" on public.autorizados for select to authenticated using (private.is_admin());
create policy "admin libera email" on public.autorizados for insert to authenticated with check (private.is_admin() and role in ('promoter','socio'));
create policy "admin remove email" on public.autorizados for delete to authenticated using (private.is_admin() and role <> 'admin');
