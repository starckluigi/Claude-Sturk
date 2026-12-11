import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CalendarDays, LineChart } from 'lucide-react'
import { ok, supabase } from '@/lib/supabase'
import { accountBalances, monthlyFlow, summarize, type TxLike } from '@/lib/finance'
import { EVENT_STATUS_LABEL, MONTHS_SHORT, formatBRL, formatBRLShort, formatDateTime, formatPct } from '@/lib/format'
import { useMe } from '@/lib/auth'
import { Badge, Card, EmptyState, ErrorBox, PageHeader, Spinner, StatCard } from '@/components/ui'

type Tx = TxLike & { event_id: string | null; financial_categories: { name: string; is_direct_cost: boolean } | null }

async function loadDashboard() {
  const [txs, accounts, events, clients, contracts, commissions] = await Promise.all([
    supabase.from('financial_transactions').select('tx_type, status, amount, paid_at, due_date, issue_date, event_id, account_id, transfer_account_id, financial_categories(name, is_direct_cost)'),
    supabase.from('financial_accounts').select('id, opening_balance, active'),
    supabase.from('events').select('id, name, starts_at, status, location').order('starts_at'),
    supabase.from('clients').select('id', { count: 'exact', head: true }).eq('relationship_status', 'ativo'),
    supabase.from('contracts').select('id', { count: 'exact', head: true }).in('status', ['rascunho', 'pendente']),
    supabase.from('commissions').select('amount').eq('status', 'pendente'),
  ])
  if (clients.error) throw new Error(clients.error.message)
  if (contracts.error) throw new Error(contracts.error.message)
  const rows = (ok(txs) as unknown as Tx[]) ?? []
  return {
    txs: rows.map((t) => ({ ...t, is_direct_cost: t.financial_categories?.is_direct_cost ?? false })),
    accounts: ok(accounts) ?? [],
    events: ok(events) ?? [],
    activeClients: clients.count ?? 0,
    pendingContracts: contracts.count ?? 0,
    commissionsDue: (ok(commissions) ?? []).reduce((s, c) => s + Number(c.amount), 0),
  }
}

const axis = { stroke: '#A1A1AE', fontSize: 12, tickLine: false, axisLine: false }
const tooltip = {
  contentStyle: { background: '#131318', border: '1px solid #23232B', borderRadius: 8, color: '#EDEDF2' },
  formatter: (v: unknown) => formatBRL(Number(v)),
}

export function DashboardPage() {
  const { data: me } = useMe()
  const q = useQuery({ queryKey: ['dashboard'], queryFn: loadDashboard })
  if (q.isPending) return <Spinner />
  if (q.error) return <ErrorBox error={q.error} />
  const d = q.data
  const s = summarize(d.txs)
  const balance = [...accountBalances(d.accounts.filter((a) => a.active), d.txs).values()].reduce((a, b) => a + b, 0)
  const now = Date.now()
  const running = d.events.filter((e) => e.status === 'em_andamento')
  const upcoming = d.events.filter((e) => new Date(e.starts_at).getTime() > now && !['cancelado', 'concluido'].includes(e.status))
  const flow = monthlyFlow(d.txs, 5).map((r) => ({ ...r, label: MONTHS_SHORT[Number(r.month.slice(5)) - 1] }))
  const hasFlow = flow.some((r) => r.entradas || r.saidas)
  const byEvent = d.events
    .map((e) => {
      const own = d.txs.filter((t) => t.event_id === e.id)
      return { name: e.name, lucro: summarize(own).netProfit, n: own.length }
    })
    .filter((e) => e.n > 0)
    .sort((a, b) => b.lucro - a.lucro)
    .slice(0, 6)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={`Olá, ${me?.name.split(' ')[0] ?? ''}`} description="Visão geral calculada a partir dos lançamentos financeiros." />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
        <StatCard label="Faturamento recebido" value={formatBRLShort(s.realizedRevenue)} tone="pos" />
        <StatCard label="Lucro líquido" value={formatBRLShort(s.netProfit)} hint={`Margem ${formatPct(s.margin)}`} tone={s.netProfit >= 0 ? 'pos' : 'neg'} />
        <StatCard label="Despesas" value={formatBRLShort(s.expenses)} hint="Pagas e pendentes" tone="neg" />
        <StatCard label="A receber" value={formatBRLShort(s.receivable)} tone="warn" />
        <StatCard label="A pagar" value={formatBRLShort(s.payable)} tone="warn" />
        <StatCard label="Saldo em caixa" value={formatBRLShort(balance)} />
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        {[
          ['Em andamento', String(running.length)],
          ['Próximos eventos', String(upcoming.length)],
          ['Clientes ativos', String(d.activeClients)],
          ['Contratos pendentes', String(d.pendingContracts)],
          ['Comissões a pagar', formatBRLShort(d.commissionsDue)],
        ].map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-2 rounded-xl border border-line px-4 py-3">
            <span className="text-[13px] text-muted">{label}</span>
            <span className="tabular text-lg font-semibold">{value}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4">
        <Card className="flex min-w-0 flex-[2_1_600px] flex-col gap-4 p-5">
          <h2 className="text-[15px] font-semibold">Entradas e saídas pagas · últimos 6 meses</h2>
          {hasFlow ? (
            <div className="h-60">
              <ResponsiveContainer>
                <BarChart data={flow}>
                  <CartesianGrid stroke="#23232B" vertical={false} />
                  <XAxis dataKey="label" {...axis} />
                  <YAxis {...axis} width={80} tickFormatter={(v: number) => formatBRLShort(v)} />
                  <Tooltip {...tooltip} cursor={{ fill: '#1E1E25' }} />
                  <Bar dataKey="entradas" name="Entradas" fill="#3DD68C" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="saidas" name="Saídas" fill="#F87171" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState icon={LineChart} title="Ainda sem movimentação paga" description="O gráfico aparece quando houver lançamentos pagos." />
          )}
        </Card>
        <Card className="flex min-w-0 flex-[1_1_300px] flex-col gap-4 p-5">
          <h2 className="text-[15px] font-semibold">Lucro por evento</h2>
          {byEvent.length ? (
            <div className="h-60">
              <ResponsiveContainer>
                <BarChart data={byEvent} layout="vertical">
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" {...axis} width={110} />
                  <Tooltip {...tooltip} cursor={{ fill: '#1E1E25' }} />
                  <Bar dataKey="lucro" name="Lucro" fill="#8B7CF6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState icon={LineChart} title="Sem resultado por evento" description="Aparece quando os eventos tiverem lançamentos." />
          )}
        </Card>
      </div>
      <Card className="flex flex-col">
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-[15px] font-semibold">Próximos eventos</h2>
          <Link to="/eventos" className="text-[13px] text-accent-text hover:underline">Ver todos</Link>
        </div>
        {upcoming.length === 0 ? (
          <div className="p-5 pt-2">
            <EmptyState icon={CalendarDays} title="Nenhum evento agendado" description="Cadastre um evento para vê-lo aqui." />
          </div>
        ) : (
          <ul className="divide-y divide-line-soft">
            {upcoming.slice(0, 6).map((e) => (
              <li key={e.id}>
                <Link to={`/eventos/${e.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-line-soft">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{e.name}</p>
                    <p className="truncate text-xs text-muted">{formatDateTime(e.starts_at)}{e.location ? ` · ${e.location}` : ''}</p>
                  </div>
                  <Badge tone={e.status}>{EVENT_STATUS_LABEL[e.status]}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
