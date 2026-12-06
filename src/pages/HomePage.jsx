import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'

export default function HomePage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const displayName = session?.user?.user_metadata?.display_name

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white shadow-sm shrink-0">
        <div className="px-4 py-3 flex items-center gap-3">
          <h1 className="text-xl font-bold text-gray-900">Pokédex TCG</h1>
          <span className="text-sm text-gray-500 ml-auto">{displayName}</span>
          <button
            onClick={handleSignOut}
            className="text-sm font-medium text-gray-500 hover:text-red-600 transition-colors"
          >
            Sair
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center gap-6 p-8">
        <p className="text-gray-500 text-sm mb-2">Escolha o modo de visualização</p>

        <button
          onClick={() => navigate('/ficharios?mode=pc')}
          className="w-full max-w-xs py-5 bg-blue-600 text-white text-lg font-semibold rounded-2xl hover:bg-blue-700 active:scale-95 transition-all shadow-md"
        >
          🖥️ Pokédex PC
        </button>

        <button
          onClick={() => navigate('/ficharios?mode=mobile')}
          className="w-full max-w-xs py-5 bg-emerald-600 text-white text-lg font-semibold rounded-2xl hover:bg-emerald-700 active:scale-95 transition-all shadow-md"
        >
          📱 Pokédex Mobile
        </button>

      </div>
    </div>
  )
}
