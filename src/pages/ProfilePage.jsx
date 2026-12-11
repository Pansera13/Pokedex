import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import CollectionValue from '../components/CollectionValue'
import CollectionStats from '../components/CollectionStats'
import Achievements from '../components/Achievements'
import { useCollection } from '../hooks/useCollection'

export default function ProfilePage() {
  const navigate = useNavigate()
  const { session, profile, setProfile } = useAuth()
  // Uma carga só da coleção para valor, estatísticas e medalhas
  const collection = useCollection(session?.user?.id)

  const [name, setName] = useState(profile?.display_name ?? '')
  const [nameError, setNameError] = useState('')
  const [nameSuccess, setNameSuccess] = useState(false)
  const [savingName, setSavingName] = useState(false)

  const [photoError, setPhotoError] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(profile?.avatarSignedUrl ?? null)
  const fileInputRef = useRef(null)

  async function handleSaveName() {
    if (!name.trim()) {
      setNameError('O nome não pode estar vazio.')
      return
    }
    setNameError('')
    setSavingName(true)
    const trimmed = name.trim()
    try {
      const { error: profileErr } = await supabase.from('profiles').upsert({ id: session.user.id, display_name: trimmed })
      if (profileErr) { setNameError(`Não foi possível salvar o nome. ${profileErr.message}`); return }
      // O nome também fica nos dados da conta (usado ao recriar o perfil no login)
      const { error: userErr } = await supabase.auth.updateUser({ data: { display_name: trimmed } })
      if (userErr) console.warn('Nome salvo no perfil, mas não nos dados da conta:', userErr.message)
      setProfile(prev => ({ ...prev, display_name: trimmed }))
      setNameSuccess(true)
      setTimeout(() => setNameSuccess(false), 2500)
    } finally {
      setSavingName(false)
    }
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setPhotoError('Apenas arquivos de imagem são permitidos.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setPhotoError('A imagem deve ter no máximo 2 MB.')
      return
    }

    setPhotoError('')
    setUploadingPhoto(true)

    try {
      const ext = file.name.split('.').pop()
      const path = `${session.user.id}/avatar.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, file, { upsert: true, contentType: file.type })
      if (uploadError) { setPhotoError('Erro ao enviar a foto. Tente novamente.'); return }

      // Sem gravar avatar_url no perfil, a foto sumiria no próximo login
      const { error: profileErr } = await supabase.from('profiles')
        .upsert({ id: session.user.id, display_name: profile?.display_name ?? name, avatar_url: path })
      if (profileErr) { setPhotoError(`A foto foi enviada, mas não foi salva no perfil. ${profileErr.message}`); return }

      const { data: signed } = await supabase.storage
        .from('avatars')
        .createSignedUrl(path, 60 * 60 * 24 * 7)

      const signedUrl = signed?.signedUrl ?? null
      setPreviewUrl(signedUrl)
      setProfile(prev => ({ ...prev, avatar_url: path, avatarSignedUrl: signedUrl }))
    } finally {
      setUploadingPhoto(false)
    }
  }

  const initial = (profile?.display_name ?? name).charAt(0).toUpperCase() || '?'

  return (
    <div className="min-h-full bg-por-do-sol flex flex-col">
      <header className="superficie-vidro shadow-sm shrink-0 backdrop-blur-md">
        <div className="px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-gray-400 hover:text-gray-600 transition-colors dark:text-gray-500 dark:hover:text-gray-300">
            ← Voltar
          </button>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Meu Perfil</h1>
          <div className="ml-auto">
          </div>
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center p-6 gap-8 max-w-md mx-auto w-full">

        {/* Avatar preview */}
        <div className="flex flex-col items-center gap-3">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-24 h-24 rounded-full overflow-hidden flex items-center justify-center bg-blue-500 text-white text-3xl font-bold hover:opacity-80 transition-opacity relative"
            title="Clique para trocar a foto"
          >
            {previewUrl ? (
              <img src={previewUrl} alt="avatar" className="w-full h-full object-cover" />
            ) : (
              initial
            )}
            <div className="absolute inset-0 bg-black/20 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center">
              <span className="text-xs text-white font-medium">Trocar</span>
            </div>
          </button>
          <p className="text-xs text-gray-500 dark:text-gray-400">Clique no avatar para trocar a foto</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          {uploadingPhoto && <p className="text-sm text-blue-500">Enviando foto...</p>}
          {photoError && <p className="text-sm text-red-500">{photoError}</p>}
        </div>

        {/* Nome */}
        <div className="w-full flex flex-col gap-2">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Nome de exibição</label>
          <input
            type="text"
            value={name}
            onChange={e => { setName(e.target.value); setNameError('') }}
            className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-white/15 bg-white dark:bg-white/5 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
            placeholder="Seu nome"
          />
          {nameError && <p className="text-sm text-red-500">{nameError}</p>}
          {nameSuccess && <p className="text-sm text-green-500">Nome atualizado!</p>}
          <button
            onClick={handleSaveName}
            disabled={savingName}
            className="mt-1 px-4 py-2 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 active:scale-95 transition-all disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            {savingName ? 'Salvando...' : 'Salvar nome'}
          </button>
        </div>

        {/* Info: campos bloqueados */}
        <div className="w-full rounded-xl bg-gray-100 dark:bg-white/5 px-4 py-3 text-sm text-gray-500 dark:text-gray-400">
          Email e senha não podem ser alterados por aqui.
        </div>

      </div>

      {session?.user?.id && (
        <div className="w-full max-w-3xl mx-auto px-6 pb-10 flex flex-col gap-8">
          <CollectionValue collection={collection} />
          <CollectionStats collection={collection} />
          <Achievements collection={collection} />
        </div>
      )}
    </div>
  )
}
