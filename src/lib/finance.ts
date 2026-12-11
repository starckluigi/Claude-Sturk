/**
 * Regras financeiras do ERP. Todo número de dinheiro do sistema sai daqui,
 * calculado a partir da tabela financial_transactions (fonte única da verdade).
 *
 * - Receita prevista de um evento NUNCA conta como dinheiro recebido.
 * - Transferências movem dinheiro entre contas e não são receita nem despesa.
 * - Lançamentos cancelados não entram em nenhum cálculo.
 */

export type TxType = 'receita' | 'despesa' | 'transferencia'
export type TxStatus = 'pendente' | 'pago' | 'cancelado'

export type TxLike = {
  tx_type: TxType
  status: TxStatus
  amount: number | string
  account_id?: string | null
  transfer_account_id?: string | null
  paid_at?: string | null
  due_date?: string | null
  issue_date?: string | null
  event_id?: string | null
  client_id?: string | null
  reconciled?: boolean | null
  is_direct_cost?: boolean | null
}

const n = (v: number | string) => Number(v) || 0

export function summarize(txs: TxLike[]) {
  let realizedRevenue = 0
  let pendingRevenue = 0
  let paidExpenses = 0
  let pendingExpenses = 0
  let directCosts = 0
  for (const t of txs) {
    if (t.status === 'cancelado' || t.tx_type === 'transferencia') continue
    const v = n(t.amount)
    if (t.tx_type === 'receita') {
      if (t.status === 'pago') realizedRevenue += v
      else pendingRevenue += v
    } else {
      if (t.status === 'pago') paidExpenses += v
      else pendingExpenses += v
      if (t.event_id || t.is_direct_cost) directCosts += v
    }
  }
  const expenses = paidExpenses + pendingExpenses
  const netProfit = realizedRevenue - expenses
  return {
    realizedRevenue,
    receivable: pendingRevenue,
    paidExpenses,
    payable: pendingExpenses,
    expenses,
    directCosts,
    grossProfit: realizedRevenue - directCosts,
    netProfit,
    margin: realizedRevenue > 0 ? netProfit / realizedRevenue : null,
  }
}

/** Saldo por conta: saldo inicial + entradas pagas − saídas pagas; transferências movem entre contas. */
export function accountBalances(
  accounts: { id: string; opening_balance: number | string }[],
  txs: TxLike[],
  onlyReconciled = false,
) {
  const bal = new Map(accounts.map((a) => [a.id, n(a.opening_balance)]))
  const add = (id: string | null | undefined, v: number) => {
    if (id && bal.has(id)) bal.set(id, (bal.get(id) ?? 0) + v)
  }
  for (const t of txs) {
    if (t.status !== 'pago') continue
    if (onlyReconciled && !t.reconciled) continue
    const v = n(t.amount)
    if (t.tx_type === 'receita') add(t.account_id, v)
    else if (t.tx_type === 'despesa') add(t.account_id, -v)
    else {
      add(t.account_id, -v)
      add(t.transfer_account_id, v)
    }
  }
  return bal
}

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const dayNum = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / 86400000
}
export const daysBetween = (from: string, to: string) => dayNum(to) - dayNum(from)

export type DueBucket = 'vencido' | 'semana' | 'futuro' | 'sem_data'
export function dueBucket(due: string | null | undefined, today: string): DueBucket {
  if (!due) return 'sem_data'
  const d = daysBetween(today, due)
  if (d < 0) return 'vencido'
  if (d <= 7) return 'semana'
  return 'futuro'
}

/** Soma `months` meses a uma data ISO, mantendo o dia (ou o último dia do mês). */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  const base = new Date(y ?? 1970, (m ?? 1) - 1 + months, 1)
  const last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()
  base.setDate(Math.min(d ?? 1, last))
  return isoDate(base)
}

/** Entradas e saídas por mês: realizado (pago, pelo mês do pagamento) e previsto (pendente, pelo vencimento). */
export function monthlyFlow(txs: TxLike[], back = 5, ahead = 0, now = new Date()) {
  const keys: string[] = []
  for (let i = -back; i <= ahead; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  const rows = new Map(keys.map((k) => [k, { month: k, entradas: 0, saidas: 0, entradasPrev: 0, saidasPrev: 0 }]))
  for (const t of txs) {
    if (t.status === 'cancelado' || t.tx_type === 'transferencia') continue
    const v = n(t.amount)
    if (t.status === 'pago') {
      const r = t.paid_at ? rows.get(t.paid_at.slice(0, 7)) : undefined
      if (!r) continue
      if (t.tx_type === 'receita') r.entradas += v
      else r.saidas += v
    } else {
      const due = t.due_date ?? t.issue_date
      const r = due ? rows.get(due.slice(0, 7)) : undefined
      if (!r) continue
      if (t.tx_type === 'receita') r.entradasPrev += v
      else r.saidasPrev += v
    }
  }
  return [...rows.values()]
}

/** Recebíveis vencidos agrupados por cliente, do maior total para o menor. */
export function overdueByClient<T extends TxLike>(txs: T[], today: string) {
  const groups = new Map<string, { client_id: string | null; total: number; maxDays: number; items: (T & { daysLate: number })[] }>()
  for (const t of txs) {
    if (t.tx_type !== 'receita' || t.status !== 'pendente' || !t.due_date) continue
    const late = daysBetween(t.due_date, today)
    if (late <= 0) continue
    const key = t.client_id ?? 'none'
    const g = groups.get(key) ?? { client_id: t.client_id ?? null, total: 0, maxDays: 0, items: [] }
    g.total += n(t.amount)
    g.maxDays = Math.max(g.maxDays, late)
    g.items.push({ ...t, daysLate: late })
    groups.set(key, g)
  }
  return [...groups.values()].sort((a, b) => b.total - a.total)
}

/**
 * Gera os lançamentos de uma série. "parcelado" divide o valor (os centavos
 * que sobram vão na última parcela); "mensal" repete o valor cheio.
 */
export function buildSeries<T extends { amount: number; description: string; issue_date: string; due_date: string | null }>(
  base: T,
  mode: 'unico' | 'parcelado' | 'mensal',
  count: number,
  seriesId: string,
) {
  if (mode === 'unico' || count < 2) return [{ ...base, series_id: null, series_index: null, series_total: null }]
  const cents = Math.round(base.amount * 100)
  const part = Math.floor(cents / count)
  const start = base.due_date ?? base.issue_date
  return Array.from({ length: count }, (_, i) => ({
    ...base,
    amount: mode === 'parcelado' ? (i === count - 1 ? cents - part * (count - 1) : part) / 100 : base.amount,
    description: `${base.description} (${i + 1}/${count})`,
    issue_date: i === 0 ? base.issue_date : addMonths(base.issue_date, i),
    due_date: addMonths(start, i),
    series_id: seriesId,
    series_index: i + 1,
    series_total: count,
  }))
}

export function toCsv(rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return rows.map((r) => r.map(esc).join(';')).join('\n')
}
