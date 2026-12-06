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
import AuthGuard from './components/AuthGuard'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<AuthGuard />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/pc" element={<GalleryPage />} />
        <Route path="/mobile" element={<MobileGalleryPage />} />
        <Route path="/pokemon/:id" element={<PokemonDetailPage />} />
        <Route path="/ficharios" element={<FichariosPage />} />
        <Route path="/ficharios/new" element={<NewFicharioPage />} />
        <Route path="/ficharios/:id" element={<FicharioDetailPage />} />
        <Route path="/perfil" element={<ProfilePage />} />
      </Route>
    </Routes>
  )
}
