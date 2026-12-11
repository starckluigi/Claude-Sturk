import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  BarChart3, CalendarDays, FileText, LayoutDashboard, LogOut, Menu, Settings, Sparkles, Truck, UserCog, Users, Wallet, X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useMe } from '@/lib/auth'
import { ROLE_LABEL } from '@/lib/format'

export const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/eventos', label: 'Eventos', icon: CalendarDays },
  { to: '/financeiro', label: 'Financeiro', icon: Wallet },
  { to: '/clientes', label: 'Clientes / CRM', icon: Users },
  { to: '/fornecedores', label: 'Fornecedores', icon: Truck },
  { to: '/equipe', label: 'Equipe & Comissões', icon: UserCog },
  { to: '/documentos', label: 'Documentos', icon: FileText },
  { to: '/relatorios', label: 'Relatórios', icon: BarChart3 },
  { to: '/assistente', label: 'Assistente IA', icon: Sparkles },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
]

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-2 pb-5 pt-1">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent font-bold text-accent-fg">E</div>
      <div className="flex flex-col">
        <span className="text-sm font-semibold">Evento ERP</span>
        <span className="text-xs text-muted">Gestão da agência</span>
      </div>
    </div>
  )
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { data: me } = useMe()
  return (
    <div className="flex h-full flex-col gap-1 px-3 py-5">
      <Brand />
      <nav aria-label="Módulos" className="flex flex-col gap-1">
        {NAV.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            end={i.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition ${
                isActive ? 'bg-accent-soft font-medium text-fg' : 'text-[#C9C9D3] hover:bg-line-soft hover:text-fg'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <i.icon className={`h-4 w-4 ${isActive ? 'text-accent-text' : ''}`} aria-hidden />
                {i.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto border-t border-line-soft pt-4">
        {me && (
          <div className="px-2 pb-2">
            <p className="truncate text-sm font-medium">{me.name}</p>
            <p className="truncate text-xs text-muted">{me.roles.map((r) => ROLE_LABEL[r]).join(', ')}</p>
          </div>
        )}
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-muted hover:bg-line-soft hover:text-fg"
        >
          <LogOut className="h-4 w-4" aria-hidden />
          Sair
        </button>
      </div>
    </div>
  )
}

export function Layout() {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-line-soft bg-sidebar lg:block">
        <SidebarContent />
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-72 max-w-[85%] border-r border-line-soft bg-sidebar">
            <button
              type="button"
              aria-label="Fechar menu"
              className="absolute right-3 top-4 flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-line-soft"
              onClick={() => setOpen(false)}
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line-soft bg-bg/90 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            aria-label="Abrir menu"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-line-soft"
            onClick={() => setOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold">Evento ERP</span>
        </header>
        <main className="flex-1 px-4 py-6 md:px-10 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
