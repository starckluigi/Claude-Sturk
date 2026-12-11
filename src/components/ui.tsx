import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

type Variant = 'primary' | 'outline' | 'ghost' | 'danger'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-accent-fg font-semibold hover:brightness-110',
  outline: 'border border-input bg-card text-fg hover:bg-line-soft',
  ghost: 'text-muted hover:bg-line-soft hover:text-fg',
  danger: 'border border-input bg-card text-neg hover:bg-line-soft',
}

export function Button({ variant = 'outline', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    />
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-card ${className}`}>{children}</section>
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

const TONES = { pos: 'text-pos', neg: 'text-neg', warn: 'text-warn', none: 'text-fg' }
export function StatCard({ label, value, hint, tone = 'none' }: { label: string; value: string; hint?: string; tone?: keyof typeof TONES }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-card p-4">
      <span className="text-xs text-muted">{label}</span>
      <span className={`tabular text-[22px] font-semibold ${TONES[tone]}`}>{value}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-text">
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <h3 className="text-sm font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

const BADGE: Record<string, string> = {
  planejamento: 'bg-[#262629] text-[#C9C9D3]',
  confirmado: 'bg-[#22203A] text-[#B4A9FB]',
  em_andamento: 'bg-[#2A2414] text-warn',
  concluido: 'bg-[#13261C] text-pos',
  cancelado: 'bg-[#2A1618] text-neg',
}
export function Badge({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs ${BADGE[tone] ?? BADGE.planejamento}`}>{children}</span>
}

export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-sm text-muted">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent" aria-hidden />
      {label}
    </div>
  )
}

export function ErrorBox({ error }: { error: unknown }) {
  return (
    <div role="alert" className="rounded-xl border border-[#3A1F22] bg-[#1F1214] p-4 text-sm text-neg">
      {error instanceof Error ? error.message : 'Algo deu errado.'}
    </div>
  )
}
