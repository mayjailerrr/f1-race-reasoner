import { createContext } from 'react'

export type Theme = 'light' | 'dark'

export type ThemeContextValue = {
  theme: Theme
  setTheme: (theme: Theme) => void
}

export const THEME_STORAGE_KEY = 'vite-ui-theme'

export const ThemeContext = createContext<ThemeContextValue | null>(null)
