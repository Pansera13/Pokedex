import { useTheme } from '../hooks/useTheme'

// size "sm" é para cabeçalhos; o padrão é para telas sem cabeçalho (login/cadastro)
export default function ThemeToggle({ className = '', size = 'md' }) {
  const [theme, toggle] = useTheme()
  const isDark = theme === 'dark'
  const box = size === 'sm' ? 'w-8 h-8' : 'w-10 h-10'
  const icon = size === 'sm' ? 16 : 20

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
      title={isDark ? 'Modo claro' : 'Modo escuro'}
      className={`${box} shrink-0 flex items-center justify-center rounded-full superficie-vidro border border-white/80 dark:border-white/15 shadow-sm text-gray-700 dark:text-amber-200 hover:scale-105 active:scale-95 transition-transform ${className}`}
    >
      {isDark ? (
        <svg width={icon} height={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      ) : (
        <svg width={icon} height={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
    </button>
  )
}
