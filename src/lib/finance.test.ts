import { describe, expect, it } from 'vitest'
import { accountBalances, addMonths, buildSeries, dueBucket, monthlyFlow, overdueByClient, summarize, type TxLike } from './finance'

const tx = (p: Partial<TxLike>): TxLike => ({ tx_type: 'receita', status: 'pago', amount: 0, ...p })

describe('summarize', () => {
  it('receita prevista (pendente) não conta como recebida', () => {
    const s = summarize([tx({ amount: 100 }), tx({ amount: 50, status: 'pendente' })])
    expect(s.realizedRevenue).toBe(100)
    expect(s.receivable).toBe(50)
  })
  it('ignora cancelados e transferências', () => {
    const s = summarize([
      tx({ amount: 100 }),
      tx({ amount: 999, status: 'cancelado' }),
      tx({ tx_type: 'transferencia', amount: 500 }),
      tx({ tx_type: 'despesa', amount: 30 }),
    ])
    expect(s.realizedRevenue).toBe(100)
    expect(s.expenses).toBe(30)
    expect(s.netProfit).toBe(70)
    expect(s.margin).toBeCloseTo(0.7)
  })
  it('lucro bruto desconta só custos diretos (de eventos)', () => {
    const s = summarize([
      tx({ amount: 1000 }),
      tx({ tx_type: 'despesa', amount: 300, event_id: 'e1' }),
      tx({ tx_type: 'despesa', amount: 200, status: 'pendente' }),
    ])
    expect(s.grossProfit).toBe(700)
    expect(s.netProfit).toBe(500)
    expect(s.payable).toBe(200)
  })
  it('margem é nula sem receita', () => {
    expect(summarize([]).margin).toBeNull()
  })
})

describe('accountBalances', () => {
  const accounts = [
    { id: 'a', opening_balance: 100 },
    { id: 'b', opening_balance: 0 },
  ]
  it('transferência move saldo sem alterar o total', () => {
    const txs = [
      tx({ amount: 50, account_id: 'a' }),
      tx({ tx_type: 'despesa', amount: 20, account_id: 'a' }),
      tx({ tx_type: 'transferencia', amount: 30, account_id: 'a', transfer_account_id: 'b' }),
    ]
    const b = accountBalances(accounts, txs)
    expect(b.get('a')).toBe(100)
    expect(b.get('b')).toBe(30)
    expect(summarize(txs).netProfit).toBe(30)
  })
  it('saldo conciliado considera só os conferidos', () => {
    const txs = [tx({ amount: 50, account_id: 'a', reconciled: true }), tx({ amount: 10, account_id: 'a' })]
    expect(accountBalances(accounts, txs, true).get('a')).toBe(150)
  })
})

describe('séries', () => {
  it('parcelado divide o valor e põe os centavos na última parcela', () => {
    const s = buildSeries({ amount: 100, description: 'Som', issue_date: '2026-01-31', due_date: '2026-01-31' }, 'parcelado', 3, 'x')
    expect(s.map((r) => r.amount)).toEqual([33.33, 33.33, 33.34])
    expect(s.map((r) => r.due_date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
    expect(s[2]?.description).toBe('Som (3/3)')
  })
  it('mensal repete o valor cheio', () => {
    const s = buildSeries({ amount: 80, description: 'Aluguel', issue_date: '2026-01-10', due_date: null }, 'mensal', 2, 'y')
    expect(s.map((r) => r.amount)).toEqual([80, 80])
  })
  it('addMonths respeita o fim do mês', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
  })
})

describe('vencimentos e inadimplência', () => {
  it('classifica vencimentos', () => {
    expect(dueBucket('2026-12-01', '2026-12-11')).toBe('vencido')
    expect(dueBucket('2026-12-15', '2026-12-11')).toBe('semana')
    expect(dueBucket('2027-01-15', '2026-12-11')).toBe('futuro')
    expect(dueBucket(null, '2026-12-11')).toBe('sem_data')
  })
  it('agrupa recebíveis vencidos por cliente', () => {
    const g = overdueByClient(
      [
        tx({ status: 'pendente', amount: 100, due_date: '2026-12-01', client_id: 'c1' }),
        tx({ status: 'pendente', amount: 50, due_date: '2026-12-05', client_id: 'c1' }),
        tx({ status: 'pendente', amount: 70, due_date: '2026-12-20', client_id: 'c2' }),
        tx({ status: 'pago', amount: 500, due_date: '2026-11-01', client_id: 'c3' }),
      ],
      '2026-12-11',
    )
    expect(g).toHaveLength(1)
    expect(g[0]?.total).toBe(150)
    expect(g[0]?.maxDays).toBe(10)
  })
})

describe('fluxo mensal', () => {
  it('separa realizado (pelo pagamento) de previsto (pelo vencimento)', () => {
    const r = monthlyFlow(
      [
        tx({ amount: 100, paid_at: '2026-12-05' }),
        tx({ amount: 40, status: 'pendente', due_date: '2026-12-20' }),
        tx({ tx_type: 'despesa', amount: 30, paid_at: '2026-11-10' }),
      ],
      1,
      0,
      new Date(2026, 11, 11),
    )
    expect(r).toEqual([
      { month: '2026-11', entradas: 0, saidas: 30, entradasPrev: 0, saidasPrev: 0 },
      { month: '2026-12', entradas: 100, saidas: 0, entradasPrev: 40, saidasPrev: 0 },
    ])
  })
})
