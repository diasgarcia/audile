export interface PaginationData {
  readonly homeRoute: string;
  readonly longText: string;
  readonly lightTheme: 'light';
  readonly englishLanguage: 'en-US';
  readonly largeFont: 'A+';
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
    lightTheme: 'light',
    englishLanguage: 'en-US',
    largeFont: 'A+',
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
