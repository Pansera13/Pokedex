// No node --test não existe import.meta.env
const site: string = import.meta.env?.VITE_PUBLIC_SITE_URL || 'https://pokedex20-two.vercel.app'

// A origem da tela pode ser localhost ou uma prévia protegida da Vercel.
export function publicLink(section: string, id: string): string {
  return new URL('/' + section + '/' + encodeURIComponent(id), site).href
}

export async function copyPublicLink(section: string, id: string): Promise<boolean> {
  const url = publicLink(section, id)
  try {
    await navigator.clipboard.writeText(url)
    return true
  } catch {
    window.prompt('Copie o link público abaixo', url)
    return false
  }
}
