export type ThemeName = "light" | "dark"

const THEME_KEY = "my-fitness-theme"

export function storedTheme(): ThemeName {
  try {
    const value = localStorage.getItem(THEME_KEY)
    if (value === "light" || value === "dark") return value
  } catch {
    /* private window */
  }
  return "dark"
}

export function rememberTheme(theme: ThemeName) {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* private window */
  }
}
