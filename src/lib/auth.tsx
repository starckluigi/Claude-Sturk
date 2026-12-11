import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'

export type Role = 'admin' | 'financeiro' | 'produtor' | 'visualizador' | 'promoter'

export type Me = {
  id: string
  name: string
  email: string
  roles: Role[]
  isStaff: boolean
  isPromoter: boolean
  isAdmin: boolean
  canEditFin: boolean
  canEditOps: boolean
}

type AuthState = { session: Session | null; loading: boolean }
const AuthContext = createContext<AuthState>({ session: null, loading: true })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true })
  const qc = useQueryClient()
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }))
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') qc.clear()
      setState({ session, loading: false })
    })
    return () => data.subscription.unsubscribe()
  }, [qc])
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}

export const useSession = () => useContext(AuthContext)

/** Perfil e papéis do usuário logado. As permissões reais são garantidas pelo banco (RLS). */
export function useMe() {
  const { session } = useSession()
  const uid = session?.user.id
  return useQuery({
    queryKey: ['me', uid],
    enabled: !!uid,
    queryFn: async (): Promise<Me> => {
      const [p, r] = await Promise.all([
        supabase.from('profiles').select('full_name, email').eq('id', uid!).maybeSingle(),
        supabase.from('user_roles').select('role').eq('user_id', uid!),
      ])
      if (p.error) throw new Error(p.error.message)
      if (r.error) throw new Error(r.error.message)
      const roles = (r.data ?? []).map((x) => x.role as Role)
      const has = (x: Role) => roles.includes(x)
      return {
        id: uid!,
        name: p.data?.full_name || session?.user.email?.split('@')[0] || 'Usuário',
        email: p.data?.email ?? session?.user.email ?? '',
        roles,
        isStaff: roles.some((x) => x !== 'promoter'),
        isPromoter: has('promoter'),
        isAdmin: has('admin'),
        canEditFin: has('admin') || has('financeiro'),
        canEditOps: has('admin') || has('financeiro') || has('produtor'),
      }
    },
  })
}
