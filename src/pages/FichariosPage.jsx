import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'

export default function FichariosPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const mode = searchParams.get('mode') || 'pc'
  const galleryRoute = mode === 'mobile' ? '/mobile' : '/pc'
  const { session } = useAuth()
  const [ficharios, setFicharios] = useState([])
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState(null)

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('ficharios')
        .select('id, name, is_public, created_at')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })
      setFicharios(data || [])
      setLoading(false)
    }
    load()
  }, [session.user.id])

  async function handleDelete(id) {
    if (!window.confirm('Excluir este fichário e todas as suas folhas?')) return
    setDeletingId(id)
    await supabase.from('ficharios').delete().eq('id', id)
    setFicharios(prev => prev.filter(f => f.id !== id))
    setDeletingId(null)
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white shadow-sm shrink-0">
        <div className="px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate('/')} className="text-gray-400 hover:text-gray-600 transition-colors">
            ← Início
          </button>
          <h1 className="text-xl font-bold text-gray-900">Fichários</h1>
          <span className="text-sm text-gray-500 ml-auto">{session?.user?.user_metadata?.display_name}</span>
          <button onClick={handleSignOut} className="text-sm font-medium text-gray-500 hover:text-red-600 transition-colors">
            Sair
          </button>
        </div>
      </header>

      <div className="flex-1 p-4 max-w-lg mx-auto w-full">
        {/* Pokédex — always visible default fichario */}
        <div className="mb-6">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Padrão</p>
          <button
            onClick={() => navigate(galleryRoute)}
            className="w-full flex items-center gap-4 p-4 bg-blue-50 border-2 border-blue-200 rounded-2xl hover:bg-blue-100 active:scale-95 transition-all"
          >
            <span className="text-3xl">{mode === 'mobile' ? '📱' : '🖥️'}</span>
            <div className="text-left">
              <p className="font-bold text-blue-900 text-lg">Pokédex</p>
              <p className="text-xs text-blue-500">Fichário padrão · sempre visível</p>
            </div>
          </button>
        </div>

        {/* User ficharios */}
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Meus Fichários</p>
          <button
            onClick={() => navigate(`/ficharios/new?mode=${mode}`)}
            className="text-sm font-semibold text-violet-600 hover:text-violet-800 transition-colors"
          >
            + Novo
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-gray-400 py-8 text-center">Carregando...</p>
        ) : ficharios.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-400 text-sm mb-4">Nenhum fichário criado ainda.</p>
            <button
              onClick={() => navigate(`/ficharios/new?mode=${mode}`)}
              className="px-6 py-3 bg-violet-600 text-white font-semibold rounded-xl hover:bg-violet-700 active:scale-95 transition-all shadow"
            >
              Criar primeiro fichário
            </button>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {ficharios.map(f => (
              <li key={f.id} className="flex items-center gap-3 bg-white rounded-2xl shadow-sm border border-gray-100 px-4 py-3">
                <button
                  onClick={() => navigate(`/ficharios/${f.id}?mode=${mode}`)}
                  className="flex-1 text-left"
                >
                  <p className="font-semibold text-gray-800">{f.name}</p>
                  <p className="text-xs text-gray-400">{f.is_public ? '🌐 Público' : '🔒 Privado'}</p>
                </button>
                <button
                  onClick={() => handleDelete(f.id)}
                  disabled={deletingId === f.id}
                  className="text-xs text-red-400 hover:text-red-600 transition-colors disabled:opacity-40"
                >
                  Excluir
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
