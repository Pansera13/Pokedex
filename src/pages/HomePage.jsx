import { useNavigate } from 'react-router-dom'

export default function HomePage() {
  const navigate = useNavigate()


  return (
    <div className="min-h-full bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 backdrop-blur-md">
        <div className="px-4 py-3 flex items-center gap-3">
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Pokédex TCG</h1>
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center gap-6 p-8">
        <p className="text-gray-500 text-sm mb-2 dark:text-gray-400">Escolha o modo de visualização</p>

        <button
          onClick={() => navigate('/ficharios?mode=pc')}
          className="w-full max-w-xs py-5 bg-blue-600 text-white text-lg font-semibold rounded-2xl hover:bg-blue-700 active:scale-95 transition-all shadow-md dark:bg-blue-500 dark:hover:bg-blue-600"
        >
          🖥️ Pokédex PC
        </button>

        <button
          onClick={() => navigate('/ficharios?mode=mobile')}
          className="w-full max-w-xs py-5 bg-emerald-600 text-white text-lg font-semibold rounded-2xl hover:bg-emerald-700 active:scale-95 transition-all shadow-md dark:bg-emerald-500 dark:hover:bg-emerald-600"
        >
          📱 Pokédex Mobile
        </button>

      </div>
    </div>
  )
}
