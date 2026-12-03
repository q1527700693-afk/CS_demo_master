import { readonly, ref } from 'vue'

export type BackgroundTheme = 'dark' | 'light'

const storageKey = 'csdm.background-theme'

function readTheme(): BackgroundTheme {
  try {
    return localStorage.getItem(storageKey) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

const currentTheme = ref(readTheme())
export const backgroundTheme = readonly(currentTheme)

export function setBackgroundTheme(theme: BackgroundTheme) {
  currentTheme.value = theme
  try {
    localStorage.setItem(storageKey, theme)
  } catch {
    // Keep the current view usable when browser storage is unavailable.
  }
}
