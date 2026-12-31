import {
  E2E_FONT_LABELS,
  E2E_LANGUAGES,
  E2E_THEMES,
  type E2eFontLabel,
  type E2eLanguage,
  type E2eTheme
} from './options.data';

export interface PaginationData {
  readonly homeRoute: string;
  readonly longText: string;
  readonly lightTheme: E2eTheme;
  readonly englishLanguage: E2eLanguage;
  readonly largeFont: E2eFontLabel;
  readonly secondaryVoice: { readonly index: number; readonly displayName: string };
  readonly pagePrefix: RegExp;
  readonly singlePageLabel: string;
  readonly scrubRatio: number;
  readonly keys: {
    readonly nextPage: string;
    readonly nextSentence: string;
  };
}

export function createPaginationData(): PaginationData {
  const longText = Array.from(
    { length: 28 },
    (_, index) =>
      `Parágrafo ${index + 1} do texto de leitura contínua para validar paginação horizontal, barra de progresso interativa e retomada automática entre várias páginas no navegador.`
  ).join('\n\n');

  return {
    homeRoute: '/',
    longText,
    lightTheme: E2E_THEMES.light,
    englishLanguage: E2E_LANGUAGES.enUs,
    largeFont: E2E_FONT_LABELS.large,
    secondaryVoice: { index: 1, displayName: 'Guy' },
    pagePrefix: /Pág/,
    singlePageLabel: '1/1',
    scrubRatio: 0.75,
    keys: {
      nextPage: 'PageDown',
      nextSentence: 'ArrowRight'
    }
  };
}
