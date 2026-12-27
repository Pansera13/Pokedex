import { Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import TopNav from './TopNav'
import { CardSearchTargetProvider } from '../contexts/CardSearchTarget'

// Moldura das telas: menu fixo no topo (só para quem está logado) e o conteúdo da rota
// ocupando o resto da altura. As páginas usam h-full/min-h-full em vez de h-screen.
export default function AppShell() {
  const { session } = useAuth()
  return (
    <CardSearchTargetProvider>
      <div className="h-dvh flex flex-col bg-por-do-sol">
        {session && <TopNav />}
        <main className="relative flex-1 min-h-0 overflow-auto">
          <Outlet />
        </main>
      </div>
    </CardSearchTargetProvider>
  )
}
