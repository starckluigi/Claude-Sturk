import { Hammer } from 'lucide-react'
import { Card, PageHeader } from '@/components/ui'

/** Página honesta para módulos que ainda não foram construídos. */
export function ComingSoon({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} />
      <Card className="p-8">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <Hammer className="h-5 w-5" aria-hidden />
        </div>
        <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-text">Em construção</span>
        <h2 className="mt-3 text-lg font-semibold">Este módulo chega numa próxima etapa</h2>
        <p className="mt-1 text-sm text-muted">A estrutura de dados já existe no banco. As telas vão trazer:</p>
        <ul className="mt-4 space-y-1.5 text-sm text-muted">
          {items.map((i) => (
            <li key={i} className="flex gap-2"><span className="text-accent-text">•</span>{i}</li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
