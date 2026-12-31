import { E2E_LANGUAGES, E2E_THEMES, type E2eLanguage, type E2eTheme } from './options.data';

export interface MockVoice {
  readonly name: string;
  readonly lang: E2eLanguage;
  readonly voiceURI: string;
  readonly default: boolean;
  readonly localService: boolean;
}

export interface ReadingData {
  readonly homeRoute: string;
  readonly defaultTheme: E2eTheme;
  readonly defaultLanguage: E2eLanguage;
  readonly fullText: string;
  readonly firstSentence: string;
  readonly resumedSentence: string;
  readonly finalSentence: string;
  readonly selectionPrefixLength: number;
  readonly normalSpeed: { readonly value: number; readonly label: string };
  readonly fastSpeed: { readonly value: number; readonly label: string };
  readonly keys: {
    readonly nextSentence: string;
    readonly pauseToggle: string;
    readonly escape: string;
  };
  readonly titles: {
    readonly empty: string;
    readonly filled: RegExp;
    readonly shortText: RegExp;
  };
  readonly messages: {
    readonly resuming: string;
    readonly positionReset: string;
  };
  readonly wordsLabel: string;
}

export const DEFAULT_MOCK_VOICES: readonly MockVoice[] = [
  {
    name: 'Microsoft Francisca Online (Natural)',
    lang: E2E_LANGUAGES.ptBr,
    voiceURI: 'pt-francisca',
    default: true,
    localService: false
  },
  {
    name: 'Microsoft Antonio Online (Natural)',
    lang: E2E_LANGUAGES.ptBr,
    voiceURI: 'pt-antonio',
    default: false,
    localService: false
  },
  {
    name: 'Microsoft Aria Online (Natural)',
    lang: E2E_LANGUAGES.enUs,
    voiceURI: 'en-aria',
    default: false,
    localService: false
  },
  {
    name: 'Microsoft Guy Online (Natural)',
    lang: E2E_LANGUAGES.enUs,
    voiceURI: 'en-guy',
    default: false,
    localService: false
  }
];

export function createReadingData(): ReadingData {
  return {
    homeRoute: '/',
    defaultTheme: E2E_THEMES.dark,
    defaultLanguage: E2E_LANGUAGES.ptBr,
    fullText: [
      'Capítulo de teste.',
      'Segunda frase para validar continuidade e retomada automática.',
      'Terceira frase usada para testar navegação entre sentenças e conclusão da leitura.'
    ].join(' '),
    firstSentence: 'Capítulo de teste',
    resumedSentence: 'Segunda frase para validar continuidade e retomada automática',
    finalSentence: 'Terceira frase usada para testar navegação entre sentenças e conclusão da leitura',
    selectionPrefixLength: 8,
    normalSpeed: { value: 1, label: '1x' },
    fastSpeed: { value: 1.25, label: '1.25x' },
    keys: {
      nextSentence: 'ArrowRight',
      pauseToggle: ' ',
      escape: 'Escape'
    },
    titles: {
      empty: 'Audile',
      filled: /^Audile \| /,
      shortText: /^Audile \| Capítulo de teste/
    },
    messages: {
      resuming: 'Retomando de onde parou',
      positionReset: 'Posição de leitura reiniciada'
    },
    wordsLabel: 'palavras'
  };
}
