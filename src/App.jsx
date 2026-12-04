import { Routes, Route } from 'react-router-dom'
import GalleryPage from './pages/GalleryPage'
import PokemonDetailPage from './pages/PokemonDetailPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import AuthGuard from './components/AuthGuard'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<AuthGuard />}>
        <Route path="/" element={<GalleryPage />} />
        <Route path="/pokemon/:id" element={<PokemonDetailPage />} />
      </Route>
    </Routes>
  )
}
