const site = import.meta.env?.VITE_PUBLIC_SITE_URL || 'https://pokedex20-two.vercel.app'

// A origem da tela pode ser localhost ou uma prévia protegida da Vercel.
export function publicLink(section, id) {
  return new URL('/' + section + '/' + encodeURIComponent(id), site).href
}

export async function copyPublicLink(section, id) {
  const url = publicLink(section, id)
  try {
    await navigator.clipboard.writeText(url)
    return true
  } catch {
    window.prompt('Copie o link público abaixo', url)
    return false
  }
}
