import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

async function loadProfile(userId, userMeta) {
  // Upsert garante que usuários existentes (antes do trigger) tenham linha em profiles
  if (userMeta?.display_name) {
    await supabase.from('profiles').upsert(
      { id: userId, display_name: userMeta.display_name },
      { onConflict: 'id', ignoreDuplicates: false }
    )
  }

  const { data } = await supabase
    .from('profiles')
    .select('display_name, avatar_url')
    .eq('id', userId)
    .single()

  if (!data) return null

  let avatarSignedUrl = null
  if (data.avatar_url) {
    const { data: signed } = await supabase.storage
      .from('avatars')
      .createSignedUrl(data.avatar_url, 60 * 60 * 24 * 7)
    avatarSignedUrl = signed?.signedUrl ?? null
  }

  return { display_name: data.display_name, avatar_url: data.avatar_url, avatarSignedUrl }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    // Perfil é opcional: se falhar (rede, RLS), o app abre mesmo assim em vez de travar em tela vazia
    async function safeLoadProfile(user) {
      try {
        return await loadProfile(user.id, user.user_metadata)
      } catch (err) {
        console.warn('Não foi possível carregar o perfil:', err)
        return null
      }
    }

    // O Supabase avisa SIGNED_IN toda vez que a aba volta a ficar visível, mesmo já logado.
    // O perfil só é relido quando o usuário muda de verdade, e a sessão só é trocada quando o token muda
    // (senão o app inteiro se redesenha e relê o perfil a cada troca de aba)
    let profileUserId = null
    const sameSession = (a, b) => a?.access_token === b?.access_token && a?.user?.id === b?.user?.id
    const applySession = next => setSession(prev => (sameSession(prev, next) ? prev : next))

    supabase.auth.getSession()
      .then(async ({ data: { session } }) => {
        applySession(session)
        if (session?.user) {
          profileUserId = session.user.id
          setProfile(await safeLoadProfile(session.user))
        }
      })
      .catch(err => console.warn('Não foi possível recuperar a sessão:', err))
      .finally(() => setLoading(false))

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      applySession(session)
      if (event === 'SIGNED_IN' && session?.user && session.user.id !== profileUserId) {
        profileUserId = session.user.id
        setProfile(await safeLoadProfile(session.user))
      }
      if (event === 'SIGNED_OUT') {
        profileUserId = null
        setProfile(null)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  return (
    <AuthContext.Provider value={{ session, loading, profile, setProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
