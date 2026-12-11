-- =====================================================================
-- Evento ERP — estrutura do banco de dados (Supabase / PostgreSQL)
-- Rode este arquivo uma vez no SQL Editor do Supabase.
-- Regra central: financial_transactions é a fonte única de todos os
-- valores. Vendas de ingressos e comissões geram lançamentos sozinhas.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tipos ----------
create type app_role as enum ('admin', 'financeiro', 'produtor', 'visualizador', 'promoter');
create type event_status as enum ('planejamento', 'confirmado', 'em_andamento', 'concluido', 'cancelado');
create type tx_type as enum ('receita', 'despesa', 'transferencia');
create type tx_status as enum ('pendente', 'pago', 'cancelado');
create type tx_origin as enum ('manual', 'venda_ingresso', 'comissao');
create type payment_method as enum ('pix', 'dinheiro', 'cartao_credito', 'cartao_debito', 'boleto', 'transferencia', 'outro');
create type relationship_status as enum ('ativo', 'inativo', 'potencial');
create type pipeline_stage as enum ('lead', 'primeiro_contato', 'negociacao', 'proposta_enviada', 'contrato_fechado', 'perdido');
create type supplier_category as enum ('casa_de_eventos', 'bebidas', 'alimentacao', 'seguranca', 'som_iluminacao', 'estruturas', 'foto_video', 'marketing', 'transporte', 'equipe_terceirizada', 'outro');
create type staff_type as enum ('funcionario', 'produtor', 'promoter', 'representante', 'seguranca', 'dj', 'prestador');
create type sale_channel as enum ('site', 'promoter', 'porta', 'lista', 'antecipada');
create type contract_type as enum ('evento', 'fornecedor', 'cliente');
create type contract_status as enum ('rascunho', 'pendente', 'assinado', 'cancelado');
create type doc_type as enum ('contrato', 'nota_fiscal', 'recibo', 'comprovante', 'orcamento', 'outro');

-- ---------- Usuários e papéis ----------
create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table user_roles (
  user_id uuid not null references profiles (id) on delete cascade,
  role app_role not null,
  primary key (user_id, role)
);

-- Funções de permissão (security definer evita recursão nas regras de acesso)
create or replace function has_role(_role app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles r join profiles p on p.id = r.user_id
    where r.user_id = auth.uid() and r.role = _role and p.active
  );
$$;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles r join profiles p on p.id = r.user_id
    where r.user_id = auth.uid() and p.active
      and r.role in ('admin', 'financeiro', 'produtor', 'visualizador')
  );
$$;

create or replace function can_edit_fin() returns boolean
language sql stable security definer set search_path = public as $$
  select has_role('admin') or has_role('financeiro');
$$;

create or replace function can_edit_ops() returns boolean
language sql stable security definer set search_path = public as $$
  select has_role('admin') or has_role('financeiro') or has_role('produtor');
$$;

-- Novo usuário: cria o perfil. O primeiro vira admin; os demais entram sem
-- papel e só acessam depois que um admin definir o papel deles.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.email);
  if (select count(*) from user_roles where role = 'admin') = 0 then
    insert into user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function handle_new_user();

-- ---------- Cadastros ----------
create table clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text,
  phone text,
  email text,
  document text,
  relationship_status relationship_status not null default 'potencial',
  pipeline_stage pipeline_stage not null default 'lead',
  expected_value numeric(14, 2),
  notes text,
  created_at timestamptz not null default now()
);

create table client_interactions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients (id) on delete cascade,
  kind text not null default 'nota',
  notes text not null,
  amount numeric(14, 2),
  happened_at timestamptz not null default now(),
  created_by uuid references profiles (id) on delete set null
);

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category supplier_category not null default 'outro',
  phone text,
  email text,
  document text,
  pix_key text,
  rating smallint check (rating between 1 and 5),
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table staff_members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  staff_type staff_type not null,
  phone text,
  email text,
  pix_key text,
  fixed_pay numeric(14, 2) not null default 0,
  commission_rate numeric(6, 4) not null default 0, -- ex.: 0.0800 = 8% das vendas
  commission_per_ticket numeric(14, 2) not null default 0,
  monthly_goal integer,
  profile_id uuid unique references profiles (id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function my_staff_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from staff_members where profile_id = auth.uid() limit 1;
$$;

create table events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  responsible_id uuid references profiles (id) on delete set null,
  client_id uuid references clients (id) on delete set null,
  status event_status not null default 'planejamento',
  capacity integer check (capacity >= 0),
  expected_audience integer check (expected_audience >= 0),
  actual_audience integer check (actual_audience >= 0),
  budget numeric(14, 2) not null default 0 check (budget >= 0),
  expected_revenue numeric(14, 2) not null default 0 check (expected_revenue >= 0),
  notes text,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);

create table event_staff (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  staff_id uuid not null references staff_members (id) on delete restrict,
  role_function text,
  agreed_fee numeric(14, 2) not null default 0,
  unique (event_id, staff_id)
);

create table event_suppliers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  supplier_id uuid not null references suppliers (id) on delete restrict,
  service text,
  contracted_amount numeric(14, 2) not null default 0
);

-- ---------- Financeiro ----------
create table financial_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind tx_type not null check (kind in ('receita', 'despesa')),
  is_direct_cost boolean not null default false,
  unique (name, kind)
);

create table financial_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  opening_balance numeric(14, 2) not null default 0,
  active boolean not null default true
);

create table financial_transactions (
  id uuid primary key default gen_random_uuid(),
  tx_type tx_type not null,
  description text not null,
  amount numeric(14, 2) not null check (amount > 0),
  category_id uuid references financial_categories (id) on delete restrict,
  issue_date date not null default current_date,
  due_date date,
  paid_at date,
  status tx_status not null default 'pendente',
  payment_method payment_method,
  account_id uuid references financial_accounts (id) on delete restrict,
  transfer_account_id uuid references financial_accounts (id) on delete restrict,
  event_id uuid references events (id) on delete restrict,
  client_id uuid references clients (id) on delete set null,
  supplier_id uuid references suppliers (id) on delete set null,
  staff_id uuid references staff_members (id) on delete set null,
  responsible_id uuid references profiles (id) on delete set null,
  origin tx_origin not null default 'manual',
  origin_id uuid,
  reconciled boolean not null default false,
  series_id uuid,
  series_index integer,
  series_total integer,
  notes text,
  created_by uuid references profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (tx_type <> 'transferencia' or (account_id is not null and transfer_account_id is not null and account_id <> transfer_account_id)),
  check (status <> 'pago' or paid_at is not null),
  unique (origin, origin_id)
);
create index ft_event_idx on financial_transactions (event_id);
create index ft_due_idx on financial_transactions (status, due_date);
create index ft_paid_idx on financial_transactions (paid_at);

-- Lançamentos automáticos (vendas e comissões) só mudam pela origem.
-- Exceção: marcar como conciliado.
create or replace function guard_auto_tx() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_setting('app.sync', true) = '1' then
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' and new.origin <> 'manual' then
    raise exception 'Lançamentos de vendas e comissões são gerados automaticamente pela origem';
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.origin <> 'manual' then
    if tg_op = 'DELETE' then
      raise exception 'Este lançamento é automático: exclua pela venda ou comissão';
    end if;
    if (to_jsonb(new) - 'reconciled' - 'updated_at') <> (to_jsonb(old) - 'reconciled' - 'updated_at') then
      raise exception 'Este lançamento é automático: edite pela venda ou comissão';
    end if;
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return coalesce(new, old);
end $$;

create trigger guard_auto_tx before insert or update or delete on financial_transactions
for each row execute function guard_auto_tx();

-- ---------- Vendas de ingressos ----------
create table ticket_sales (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete restrict,
  promoter_id uuid references staff_members (id) on delete set null,
  channel sale_channel not null,
  batch text,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  sold_at date not null default current_date,
  received boolean not null default true,
  account_id uuid references financial_accounts (id) on delete set null,
  payment_method payment_method,
  created_at timestamptz not null default now()
);
create index ts_event_idx on ticket_sales (event_id);
create index ts_promoter_idx on ticket_sales (promoter_id);

create or replace function sync_ticket_sale() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cat uuid;
  total numeric;
begin
  perform set_config('app.sync', '1', true);
  if tg_op = 'DELETE' then
    delete from financial_transactions where origin = 'venda_ingresso' and origin_id = old.id;
    perform set_config('app.sync', '0', true);
    return old;
  end if;
  total := new.quantity * new.unit_price;
  select id into cat from financial_categories where name = 'Ingressos' and kind = 'receita';
  if total <= 0 then
    delete from financial_transactions where origin = 'venda_ingresso' and origin_id = new.id;
  else
    insert into financial_transactions (tx_type, description, amount, category_id, issue_date, due_date, paid_at,
      status, payment_method, account_id, event_id, staff_id, origin, origin_id)
    values ('receita',
      'Ingressos — ' || coalesce(new.batch, new.channel::text) || ' (' || new.quantity || 'x)',
      total, cat, new.sold_at, new.sold_at,
      case when new.received then new.sold_at end,
      case when new.received then 'pago'::tx_status else 'pendente'::tx_status end,
      new.payment_method, new.account_id, new.event_id, new.promoter_id, 'venda_ingresso', new.id)
    on conflict (origin, origin_id) do update set
      description = excluded.description, amount = excluded.amount, issue_date = excluded.issue_date,
      due_date = excluded.due_date, paid_at = excluded.paid_at, status = excluded.status,
      payment_method = excluded.payment_method, account_id = excluded.account_id,
      event_id = excluded.event_id, staff_id = excluded.staff_id;
  end if;
  perform set_config('app.sync', '0', true);
  return new;
end $$;

create trigger sync_ticket_sale after insert or update or delete on ticket_sales
for each row execute function sync_ticket_sale();

-- ---------- Comissões ----------
create table commissions (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff_members (id) on delete restrict,
  event_id uuid references events (id) on delete restrict,
  description text not null,
  base_amount numeric(14, 2),
  amount numeric(14, 2) not null check (amount > 0),
  status tx_status not null default 'pendente',
  due_date date,
  paid_at date,
  account_id uuid references financial_accounts (id) on delete set null,
  payment_method payment_method,
  created_at timestamptz not null default now(),
  check (status <> 'pago' or paid_at is not null)
);

create or replace function sync_commission() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cat uuid;
  person text;
begin
  perform set_config('app.sync', '1', true);
  if tg_op = 'DELETE' then
    delete from financial_transactions where origin = 'comissao' and origin_id = old.id;
    perform set_config('app.sync', '0', true);
    return old;
  end if;
  select id into cat from financial_categories where name = 'Comissões' and kind = 'despesa';
  select name into person from staff_members where id = new.staff_id;
  insert into financial_transactions (tx_type, description, amount, category_id, issue_date, due_date, paid_at,
    status, payment_method, account_id, event_id, staff_id, origin, origin_id)
  values ('despesa', 'Comissão — ' || person || ' — ' || new.description, new.amount, cat,
    coalesce(new.created_at::date, current_date), new.due_date, new.paid_at, new.status,
    new.payment_method, new.account_id, new.event_id, new.staff_id, 'comissao', new.id)
  on conflict (origin, origin_id) do update set
    description = excluded.description, amount = excluded.amount, due_date = excluded.due_date,
    paid_at = excluded.paid_at, status = excluded.status, payment_method = excluded.payment_method,
    account_id = excluded.account_id, event_id = excluded.event_id, staff_id = excluded.staff_id;
  perform set_config('app.sync', '0', true);
  return new;
end $$;

create trigger sync_commission after insert or update or delete on commissions
for each row execute function sync_commission();

-- ---------- Contratos e documentos ----------
create table contracts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  contract_type contract_type not null,
  event_id uuid references events (id) on delete set null,
  client_id uuid references clients (id) on delete set null,
  supplier_id uuid references suppliers (id) on delete set null,
  amount numeric(14, 2),
  status contract_status not null default 'rascunho',
  signed_at date,
  created_at timestamptz not null default now()
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  doc_type doc_type not null default 'outro',
  file_path text,
  event_id uuid references events (id) on delete set null,
  client_id uuid references clients (id) on delete set null,
  supplier_id uuid references suppliers (id) on delete set null,
  contract_id uuid references contracts (id) on delete set null,
  transaction_id uuid references financial_transactions (id) on delete set null,
  uploaded_by uuid references profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

-- ---------- Histórico de alterações ----------
create table audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id uuid,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  user_id uuid default auth.uid(),
  at timestamptz not null default now()
);

create or replace function audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (table_name, row_id, action, old_data, new_data)
  values (tg_table_name, coalesce(new.id, old.id), tg_op,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['events', 'financial_transactions', 'ticket_sales', 'commissions', 'clients',
    'suppliers', 'staff_members', 'contracts', 'documents', 'financial_accounts', 'financial_categories'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$s for each row execute function audit()', t);
  end loop;
end $$;

-- ---------- Regras de acesso (RLS) ----------
alter table profiles enable row level security;
alter table user_roles enable row level security;
alter table clients enable row level security;
alter table client_interactions enable row level security;
alter table suppliers enable row level security;
alter table staff_members enable row level security;
alter table events enable row level security;
alter table event_staff enable row level security;
alter table event_suppliers enable row level security;
alter table financial_categories enable row level security;
alter table financial_accounts enable row level security;
alter table financial_transactions enable row level security;
alter table ticket_sales enable row level security;
alter table commissions enable row level security;
alter table contracts enable row level security;
alter table documents enable row level security;
alter table audit_log enable row level security;

-- Perfis: cada um vê o próprio; a equipe interna vê todos; admin edita.
create policy "perfil próprio" on profiles for select using (id = auth.uid() or is_staff());
create policy "admin edita perfis" on profiles for update using (has_role('admin'));
create policy "edita o próprio nome" on profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "vê papéis" on user_roles for select using (user_id = auth.uid() or has_role('admin'));
create policy "admin define papéis" on user_roles for all using (has_role('admin')) with check (has_role('admin'));

-- Operação: equipe interna lê; admin, financeiro e produtor editam.
do $$
declare t text;
begin
  foreach t in array array['clients', 'client_interactions', 'suppliers', 'event_suppliers', 'contracts', 'documents'] loop
    execute format('create policy "equipe lê" on %I for select using (is_staff())', t);
    execute format('create policy "operação edita" on %I for all using (can_edit_ops()) with check (can_edit_ops())', t);
  end loop;
  foreach t in array array['financial_categories', 'financial_accounts', 'financial_transactions'] loop
    execute format('create policy "equipe lê" on %I for select using (is_staff())', t);
    execute format('create policy "financeiro edita" on %I for all using (can_edit_fin()) with check (can_edit_fin())', t);
  end loop;
end $$;

-- Equipe: promoter vê só o próprio cadastro.
create policy "equipe lê" on staff_members for select using (is_staff() or id = my_staff_id());
create policy "operação edita" on staff_members for all using (can_edit_ops()) with check (can_edit_ops());

-- Eventos: promoter vê só os eventos em que está escalado ou vendeu.
create policy "equipe lê" on events for select using (
  is_staff()
  or exists (select 1 from event_staff es where es.event_id = events.id and es.staff_id = my_staff_id())
  or exists (select 1 from ticket_sales ts where ts.event_id = events.id and ts.promoter_id = my_staff_id())
);
create policy "operação edita" on events for all using (can_edit_ops()) with check (can_edit_ops());

create policy "equipe lê" on event_staff for select using (is_staff() or staff_id = my_staff_id());
create policy "operação edita" on event_staff for all using (can_edit_ops()) with check (can_edit_ops());

-- Vendas: promoter vê só as próprias.
create policy "equipe lê" on ticket_sales for select using (is_staff() or promoter_id = my_staff_id());
create policy "operação edita" on ticket_sales for all using (can_edit_ops()) with check (can_edit_ops());

-- Comissões: promoter vê só as próprias; financeiro edita.
create policy "equipe lê" on commissions for select using (is_staff() or staff_id = my_staff_id());
create policy "financeiro edita" on commissions for all using (can_edit_fin()) with check (can_edit_fin());

create policy "admin lê histórico" on audit_log for select using (has_role('admin'));

-- ---------- Arquivos (Storage) ----------
insert into storage.buckets (id, name, public) values ('documents', 'documents', false)
on conflict (id) do nothing;
create policy "equipe lê arquivos" on storage.objects for select using (bucket_id = 'documents' and is_staff());
create policy "operação envia arquivos" on storage.objects for insert with check (bucket_id = 'documents' and can_edit_ops());
create policy "operação apaga arquivos" on storage.objects for delete using (bucket_id = 'documents' and can_edit_ops());

-- ---------- Dados iniciais ----------
insert into financial_categories (name, kind, is_direct_cost) values
  ('Ingressos', 'receita', false),
  ('Contratos de eventos', 'receita', false),
  ('Patrocínio', 'receita', false),
  ('Bar e consumo', 'receita', false),
  ('Outras receitas', 'receita', false),
  ('Atrações e DJs', 'despesa', true),
  ('Estrutura, som e luz', 'despesa', true),
  ('Bebidas', 'despesa', true),
  ('Alimentação', 'despesa', true),
  ('Segurança', 'despesa', true),
  ('Casa de eventos', 'despesa', true),
  ('Marketing', 'despesa', false),
  ('Comissões', 'despesa', true),
  ('Equipe e salários', 'despesa', false),
  ('Transporte', 'despesa', true),
  ('Escritório e administrativo', 'despesa', false),
  ('Impostos e taxas', 'despesa', false),
  ('Outras despesas', 'despesa', false);

insert into financial_accounts (name, opening_balance) values ('Caixa principal', 0);
