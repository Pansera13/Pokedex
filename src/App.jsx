import { Routes, Route } from 'react-router-dom'
import GalleryPage from './pages/GalleryPage'
import MobileGalleryPage from './pages/MobileGalleryPage'
import PokemonDetailPage from './pages/PokemonDetailPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import HomePage from './pages/HomePage'
import FichariosPage from './pages/FichariosPage'
import NewFicharioPage from './pages/NewFicharioPage'
import FicharioDetailPage from './pages/FicharioDetailPage'
import ProfilePage from './pages/ProfilePage'
import ExcessoPage from './pages/ExcessoPage'
import DecksPage from './pages/DecksPage'
import DeckDetailPage from './pages/DeckDetailPage'
import WishlistPage from './pages/WishlistPage'
import TradesPage from './pages/TradesPage'
import SetsPage from './pages/SetsPage'
import SetDetailPage from './pages/SetDetailPage'
import PublicProfilePage from './pages/PublicProfilePage'
import AuthGuard from './components/AuthGuard'
import AppShell from './components/AppShell'
import PrintInventoryPage from './pages/PrintInventoryPage'

export default function App() {
  return (
    <Routes>
      {/* Moldura com o menu no topo (exibido só para quem está logado) */}
      <Route element={<AppShell />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/ficharios/:id" element={<FicharioDetailPage />} />
        <Route path="/decks/:id" element={<DeckDetailPage />} />
        <Route path="/desejos/:userId" element={<WishlistPage />} />
        <Route path="/u/:userId" element={<PublicProfilePage />} />
        <Route element={<AuthGuard />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/pc" element={<GalleryPage />} />
          <Route path="/mobile" element={<MobileGalleryPage />} />
          <Route path="/pokemon/:id" element={<PokemonDetailPage />} />
          <Route path="/ficharios" element={<FichariosPage />} />
          <Route path="/ficharios/new" element={<NewFicharioPage />} />
          <Route path="/perfil" element={<ProfilePage />} />
          <Route path="/excesso" element={<ExcessoPage />} />
          <Route path="/decks" element={<DecksPage />} />
          <Route path="/desejos" element={<WishlistPage />} />
          <Route path="/trocas" element={<TradesPage />} />
          <Route path="/sets" element={<SetsPage />} />
          <Route path="/sets/:id" element={<SetDetailPage />} />
        </Route>
      </Route>
      {/* Inventário para imprimir / salvar em PDF: sem o menu do topo */}
      <Route element={<AuthGuard />}>
        <Route path="/imprimir/:kind/:id?" element={<PrintInventoryPage />} />
      </Route>
    </Routes>
  )
}
