import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'

export default function UserAvatar({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const navigate = useNavigate()
  const { profile, setProfile } = useAuth()

  const dim = size === 'sm' ? 'w-8 h-8 text-xs' : 'w-10 h-10 text-sm'
  const initial = profile?.display_name?.charAt(0)?.toUpperCase() ?? '?'

  async function handleError() {
    if (!profile?.avatar_url) return
    const { data } = await supabase.storage
      .from('avatars')
      .createSignedUrl(profile.avatar_url, 60 * 60 * 24 * 7)
    if (data?.signedUrl) {
      setProfile(prev => (prev ? { ...prev, avatarSignedUrl: data.signedUrl } : prev))
    }
  }

  return (
    <button
      onClick={() => navigate('/perfil')}
      className={`${dim} rounded-full overflow-hidden flex items-center justify-center bg-blue-500 text-white font-semibold shrink-0 hover:ring-2 hover:ring-blue-400 transition-all`}
      title="Meu perfil"
    >
      {profile?.avatarSignedUrl ? (
        <img
          src={profile.avatarSignedUrl}
          alt="avatar"
          className="w-full h-full object-cover"
          onError={handleError}
        />
      ) : (
        initial
      )}
    </button>
  )
}
