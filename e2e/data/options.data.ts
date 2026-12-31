export const E2E_THEMES = {
  dark: 'dark',
  light: 'light'
} as const;

export type E2eTheme = (typeof E2E_THEMES)[keyof typeof E2E_THEMES];

export const E2E_LANGUAGES = {
  ptBr: 'pt-BR',
  enUs: 'en-US',
  esEs: 'es-ES',
  frFr: 'fr-FR',
  deDe: 'de-DE',
  itIt: 'it-IT'
} as const;

export type E2eLanguage = (typeof E2E_LANGUAGES)[keyof typeof E2E_LANGUAGES];

export const E2E_TRANSLATE_SOURCES = {
  en: 'en',
  pt: 'pt'
} as const;

export type E2eTranslateSource =
  (typeof E2E_TRANSLATE_SOURCES)[keyof typeof E2E_TRANSLATE_SOURCES];

export const E2E_FONT_LABELS = {
  small: 'A-',
  medium: 'A',
  large: 'A+'
} as const;

export type E2eFontLabel = (typeof E2E_FONT_LABELS)[keyof typeof E2E_FONT_LABELS];
