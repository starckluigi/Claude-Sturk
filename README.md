# Evento ERP

Sistema de gestão para agência de eventos: eventos, financeiro, clientes (CRM),
fornecedores, equipe e comissões, documentos, relatórios e painel do promoter.

**Tecnologias:** React + TypeScript + Tailwind (interface), Supabase (banco de
dados PostgreSQL, login e arquivos) e Vercel (publicação). Tudo com plano gratuito.

## Como colocar no ar (uma vez só)

### 1. Banco de dados — Supabase
1. Em [supabase.com](https://supabase.com), crie um projeto (região São Paulo, se disponível).
2. Abra **SQL Editor › New query**, cole todo o conteúdo de
   `supabase/migrations/0001_schema.sql` e clique em **Run**.
3. Em **Authentication › URL Configuration**, coloque o endereço do sistema
   (o da Vercel, passo 2) em **Site URL**.
4. Em **Project Settings › API**, copie a **Project URL** e a chave **anon public**.

### 2. Publicação — Vercel
1. Em [vercel.com](https://vercel.com), entre com o GitHub e clique em **Add New › Project**.
2. Escolha este repositório. A Vercel detecta o Vite sozinha.
3. Em **Environment Variables**, cadastre:
   - `VITE_SUPABASE_URL` = a Project URL
   - `VITE_SUPABASE_ANON_KEY` = a chave anon public
4. Clique em **Deploy**. A cada atualização no GitHub, a Vercel publica de novo.

### 3. Primeiro acesso
- Abra o endereço do sistema e clique em **Criar conta**. **A primeira conta vira administradora.**
- As próximas contas entram sem acesso, até um admin definir o papel em
  **Configurações › Usuários**: `admin`, `financeiro`, `produtor`, `visualizador` ou `promoter`.

## Regras importantes do sistema
- Todo valor em dinheiro vem da tabela de lançamentos (`financial_transactions`).
- Receita prevista nunca conta como dinheiro recebido.
- Vendas de ingressos e comissões geram lançamentos sozinhas, sem duplicar valores,
  e esses lançamentos só podem ser alterados pela venda ou comissão de origem.
- As permissões são garantidas pelo próprio banco (Row Level Security): um promoter
  só enxerga os próprios eventos, vendas e comissões.

## Desenvolvimento
```bash
npm install
cp .env.example .env.local   # preencha com os dados do Supabase
npm run dev                  # abre em http://localhost:5173
npm test                     # testes das regras financeiras
npm run build
```
