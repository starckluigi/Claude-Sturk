const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const brl0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

export const formatBRL = (v: number | string | null | undefined) => brl.format(Number(v ?? 0))
export const formatBRLShort = (v: number | string | null | undefined) => brl0.format(Number(v ?? 0))
export const formatPct = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

const parse = (d: string) => (d.length === 10 ? new Date(`${d}T12:00:00`) : new Date(d))
export const formatDate = (d: string | null | undefined) => (d ? parse(d).toLocaleDateString('pt-BR') : '—')
export const formatDateTime = (d: string | null | undefined) =>
  d ? parse(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

export const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin',
  financeiro: 'Financeiro',
  produtor: 'Produtor',
  visualizador: 'Visualizador',
  promoter: 'Promoter',
}

export const EVENT_STATUS_LABEL: Record<string, string> = {
  planejamento: 'Planejamento',
  confirmado: 'Confirmado',
  em_andamento: 'Em andamento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
}

export const TX_STATUS_LABEL: Record<string, string> = { pendente: 'Pendente', pago: 'Pago', cancelado: 'Cancelado' }
export const TX_TYPE_LABEL: Record<string, string> = { receita: 'Receita', despesa: 'Despesa', transferencia: 'Transferência' }

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito',
  boleto: 'Boleto',
  transferencia: 'Transferência',
  outro: 'Outro',
}

export const SALE_CHANNEL_LABEL: Record<string, string> = {
  site: 'Site',
  promoter: 'Promoter',
  porta: 'Porta',
  lista: 'Lista',
  antecipada: 'Antecipada',
}

export const STAFF_TYPE_LABEL: Record<string, string> = {
  funcionario: 'Funcionário',
  produtor: 'Produtor',
  promoter: 'Promoter',
  representante: 'Representante comercial',
  seguranca: 'Segurança',
  dj: 'DJ',
  prestador: 'Prestador de serviço',
}
