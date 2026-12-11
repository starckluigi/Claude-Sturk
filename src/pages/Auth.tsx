import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { useSession } from '@/lib/auth'
import { Button } from '@/components/ui'

function Shell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,rgba(139,124,246,0.18),transparent_60%)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent font-bold text-accent-fg">E</div>
          <span className="text-lg font-semibold">Evento ERP</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
        <div className="mt-6 rounded-xl border border-line bg-card p-6">{children}</div>
        <p className="mt-4 text-center text-sm text-muted">{footer}</p>
      </div>
    </div>
  )
}

function Field({ id, label, ...props }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <input id={id} {...props} className="h-11 rounded-lg border border-input bg-bg px-3 text-sm outline-none focus:border-accent" />
    </div>
  )
}

export function LoginPage() {
  const { session } = useSession()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  if (session) return <Navigate to="/" replace />
  async function submit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (error) return setError(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message)
    navigate('/')
  }
  return (
    <Shell title="Entrar" subtitle="Acesse o painel da agência." footer={<>Ainda não tem conta? <Link to="/cadastro" className="text-accent-text hover:underline">Criar conta</Link></>}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field id="email" label="E-mail" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field id="senha" label="Senha" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p role="alert" className="text-sm text-neg">{error}</p>}
        <Button type="submit" variant="primary" disabled={loading} className="h-11 w-full">{loading ? 'Entrando…' : 'Entrar'}</Button>
      </form>
    </Shell>
  )
}

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome'),
  email: z.string().trim().email('E-mail inválido'),
  password: z.string().min(8, 'A senha precisa de pelo menos 8 caracteres'),
})

export function SignupPage() {
  const { session } = useSession()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  if (session) return <Navigate to="/" replace />
  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = signupSchema.safeParse(form)
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Dados inválidos')
    setLoading(true)
    setError(null)
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: { emailRedirectTo: window.location.origin, data: { full_name: parsed.data.name } },
    })
    setLoading(false)
    if (error) return setError(error.message)
    if (data.session) navigate('/')
    else setSent(true)
  }
  return (
    <Shell title="Criar conta" subtitle="A primeira conta criada vira administradora." footer={<>Já tem conta? <Link to="/login" className="text-accent-text hover:underline">Entrar</Link></>}>
      {sent ? (
        <p className="text-sm leading-relaxed">Enviamos um link de confirmação para <strong>{form.email}</strong>. Abra o e-mail e confirme para entrar.</p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field id="nome" label="Nome" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Field id="email" label="E-mail" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Field id="senha" label="Senha" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          {error && <p role="alert" className="text-sm text-neg">{error}</p>}
          <Button type="submit" variant="primary" disabled={loading} className="h-11 w-full">{loading ? 'Criando…' : 'Criar conta'}</Button>
        </form>
      )}
    </Shell>
  )
}

export function NoAccessPage() {
  return (
    <Shell title="Aguardando liberação" subtitle="Sua conta foi criada." footer={<button type="button" className="text-accent-text hover:underline" onClick={() => supabase.auth.signOut()}>Sair</button>}>
      <p className="text-sm leading-relaxed">Um administrador da agência precisa definir o seu papel de acesso em <strong>Configurações › Usuários</strong>. Depois disso, é só entrar de novo.</p>
    </Shell>
  )
}

export function SetupPage() {
  return (
    <Shell title="Falta conectar o banco de dados" subtitle="O sistema ainda não sabe qual projeto Supabase usar." footer="Veja o passo a passo no README do projeto.">
      <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
        <li>No Supabase, abra <strong>Project Settings › API</strong>.</li>
        <li>Copie a <strong>Project URL</strong> e a chave <strong>anon public</strong>.</li>
        <li>Na Vercel, cadastre-as como <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> e publique de novo.</li>
      </ol>
    </Shell>
  )
}
