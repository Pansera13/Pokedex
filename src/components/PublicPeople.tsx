import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const MAX_PEOPLE = 100

// Explorar: perfis que o próprio usuário marcou como públicos (abre /u/:id)
export default function PublicPeople() {
  const [state, setState] = useState<{ status: 'loading' | 'ok' | 'error'; people: { id: string; name: string }[]; error: string }>({ status: 'loading', people: [], error: '' })

  useEffect(() => {
    let cancelled = false
    async function load() {
      const { data: settings, error } = await supabase.from('profile_settings').select('id').eq('is_public', true).limit(MAX_PEOPLE)
      if (error) throw error
      const ids = settings.map(r => r.id)
      if (!ids.length) return []
      const { data: profiles, error: namesError } = await supabase.from('profiles').select('id, display_name').in('id', ids)
      if (namesError) throw namesError
      const names = new Map(profiles.map(p => [p.id, p.display_name]))
      return ids
        .map(id => ({ id, name: names.get(id) || 'Usuário' }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    }
    load()
      .then(people => { if (!cancelled) setState({ status: 'ok', people, error: '' }) })
      .catch(err => { if (!cancelled) setState({ status: 'error', people: [], error: err?.message ?? '' }) })
    return () => { cancelled = true }
  }, [])

  return (
    <section aria-label="Perfis públicos" className="flex flex-col gap-2">
      <h2 className="text-sm font-bold text-gray-700 dark:text-gray-300">Perfis públicos</h2>
      {state.status === 'loading' && <p role="status" className="text-sm text-gray-400 dark:text-gray-500">Carregando...</p>}
      {state.status === 'error' && <p role="alert" className="text-sm text-red-500">Não foi possível carregar os perfis públicos. {state.error}</p>}
      {state.status === 'ok' && !state.people.length && <p className="text-sm text-gray-400 dark:text-gray-500">Nenhum perfil público ainda.</p>}
      {state.people.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {state.people.map(p => (
            <li key={p.id}>
              <Link to={`/u/${p.id}`} className="inline-block text-sm px-3 py-1.5 rounded-full border border-violet-200 bg-white/70 text-violet-800 hover:bg-violet-50 dark:border-violet-400/30 dark:bg-violet-500/10 dark:text-violet-200 dark:hover:bg-violet-500/20">
                {p.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
