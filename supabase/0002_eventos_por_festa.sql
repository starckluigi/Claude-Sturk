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

-- sem verificação por email: quem está na lista de autorizados já entra confirmado
create or replace function private.auto_confirmar_autorizado() returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from public.autorizados where email = lower(trim(new.email))) then
    new.email_confirmed_at := coalesce(new.email_confirmed_at, now());
  end if;
  return new;
end;
$$;
create trigger auto_confirmar_autorizado before insert on auth.users for each row execute function private.auto_confirmar_autorizado();
update auth.users set email_confirmed_at = now() where email_confirmed_at is null and lower(email) in (select email from public.autorizados);

-- festas de 2026
insert into public.eventos (ano, nome, data, ordem, flyer_url, info) values
  (2026, 'Maracá',   '2026-02-07', 1, '/flyers/maraca.jpg', E'Full open bar\nAtrações: MC Luuky + 2 atrações surpresa'),
  (2026, 'Saravá',   '2026-04-21', 2, '/flyers/sarava-abril.jpg', null),
  (2026, 'Arraiou',  '2026-06-20', 3, '/flyers/arraiou.jpg', null),
  (2026, 'Arcana',   '2026-08-15', 4, null, null),
  (2026, 'Takeover', '2026-09-04', 5, null, null),
  (2026, 'Saravá Halloween Edition', '2026-10-22', 6, '/flyers/sarava-halloween.jpg', E'Halloween Edition\nAtrações confirmadas: Kayblack & Lan\nOpen premium'),
  (2026, 'Formados', '2026-12-12', 7, null, null);
