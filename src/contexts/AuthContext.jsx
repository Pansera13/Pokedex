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

    supabase.auth.getSession()
      .then(async ({ data: { session } }) => {
        setSession(session)
        if (session?.user) setProfile(await safeLoadProfile(session.user))
      })
      .catch(err => console.warn('Não foi possível recuperar a sessão:', err))
      .finally(() => setLoading(false))

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      setSession(session)
      if (event === 'SIGNED_IN' && session?.user) {
        setProfile(await safeLoadProfile(session.user))
      }
      if (event === 'SIGNED_OUT') {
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
