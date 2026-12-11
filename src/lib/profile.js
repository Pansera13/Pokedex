import { supabase } from './supabase'
import { INTERNAL_LABELS, isInternalName, EXCESSO } from './ficharios'

const AVATAR_TTL = 60 * 60 * 24 * 7

export const profileLink = userId => `${window.location.origin}/u/${userId}`

// Visibilidade do perfil. O dono ganha a linha na 1ª visita (privado); para os outros, null = perfil privado
export async function getProfileSettings(userId, isOwner) {
  if (isOwner) {
    const { error } = await supabase.from('profile_settings').upsert({ id: userId }, { onConflict: 'id', ignoreDuplicates: true })
    if (error) return { error: error.message }
  }
  const { data, error } = await supabase.from('profile_settings').select('id, is_public').eq('id', userId).maybeSingle()
  return error ? { error: error.message } : { settings: data }
}

// Nome, foto, decks e fichários públicos e se a lista de desejos é pública.
// As regras do banco só entregam isso a visitantes quando o perfil é público.
export async function loadPublicProfile(userId) {
  const [profileRes, decksRes, fichRes, wishRes] = await Promise.all([
    supabase.from('profiles').select('display_name, avatar_url').eq('id', userId).maybeSingle(),
    supabase.from('decks')
      .select('id, name, is_public, cover_card_id, cover_image_url, created_at, deck_cards(id, name, image_url, category, energy_type, rarity, hp, quantity, created_at)')
      .eq('user_id', userId).eq('is_public', true).order('created_at', { ascending: false }),
    supabase.from('ficharios').select('id, name, created_at').eq('user_id', userId).eq('is_public', true).order('created_at'),
    supabase.from('wishlist_settings').select('is_public').eq('id', userId).maybeSingle(),
  ])
  const error = profileRes.error ?? decksRes.error ?? fichRes.error ?? wishRes.error
  if (error) return { error: error.message }

  let avatarUrl = null
  if (profileRes.data?.avatar_url) {
    const { data } = await supabase.storage.from('avatars').createSignedUrl(profileRes.data.avatar_url, AVATAR_TTL)
    avatarUrl = data?.signedUrl ?? null
  }

  // Fichários internos: só o Excesso aparece (com nome amigável); as folhas extras da Pokédex não
  const ficharios = (fichRes.data ?? [])
    .filter(f => !isInternalName(f.name) || f.name === EXCESSO)
    .map(f => ({ id: f.id, name: isInternalName(f.name) ? INTERNAL_LABELS[f.name] : f.name }))

  return {
    profile: {
      name: profileRes.data?.display_name ?? null,
      avatarUrl,
      decks: decksRes.data ?? [],
      ficharios,
      wishlistPublic: !!wishRes.data?.is_public,
    },
  }
}
