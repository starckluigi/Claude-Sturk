import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { useMe, useSession } from '@/lib/auth'
import { isConfigured } from '@/lib/supabase'
import { Layout } from '@/components/Layout'
import { ErrorBox, Spinner } from '@/components/ui'
import { LoginPage, NoAccessPage, SetupPage, SignupPage } from '@/pages/Auth'
import { DashboardPage } from '@/pages/Dashboard'
import { ComingSoon } from '@/pages/ComingSoon'

/** Só deixa passar quem está logado e tem um papel definido. */
function Protected() {
  const { session, loading } = useSession()
  const me = useMe()
  if (loading) return <Spinner />
  if (!session) return <Navigate to="/login" replace />
  if (me.isPending) return <Spinner />
  if (me.error) return <div className="p-6"><ErrorBox error={me.error} /></div>
  if (me.data.roles.length === 0) return <NoAccessPage />
  return <Outlet />
}

const SOON: Record<string, [string, string[]]> = {
  eventos: ['Eventos', ['Cadastro completo de eventos', 'Abas de financeiro, equipe, vendas, fornecedores e documentos', 'Relatório de encerramento']],
  financeiro: ['Financeiro', ['Lançamentos, contas a pagar e a receber', 'Fluxo de caixa, transferências e conciliação', 'Inadimplência e exportação']],
  clientes: ['Clientes / CRM', ['Cadastro de clientes', 'Funil comercial', 'Histórico de negociações']],
  fornecedores: ['Fornecedores', ['Cadastro por categoria', 'Contratos, pagamentos e avaliações']],
  equipe: ['Equipe & Comissões', ['Funcionários, produtores e promoters', 'Cálculo automático de comissões', 'Painel do promoter']],
  documentos: ['Documentos', ['Envio de contratos, notas e comprovantes', 'Vínculo com eventos, clientes e fornecedores']],
  relatorios: ['Relatórios', ['Lucratividade por evento e por cliente', 'Comparativos e filtros por período']],
  assistente: ['Assistente IA', ['Perguntas sobre os dados da empresa', 'Alertas e resumos automáticos']],
  configuracoes: ['Configurações', ['Usuários e papéis de acesso', 'Contas e categorias financeiras']],
}

export default function App() {
  if (!isConfigured) return <SetupPage />
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/cadastro" element={<SignupPage />} />
      <Route element={<Protected />}>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          {Object.entries(SOON).map(([path, [title, items]]) => (
            <Route key={path} path={`${path}/*`} element={<ComingSoon title={title} items={items} />} />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  )
}
