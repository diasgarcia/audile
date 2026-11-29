export type SpeechState = 'idle' | 'playing' | 'paused';

export type ReadingSpeed = 1 | 1.25 | 1.5 | 1.75 | 2;

export const VELOCIDADES_LEITURA: readonly ReadingSpeed[] = [1, 1.25, 1.5, 1.75, 2];

export type ReadingLanguageCode =
  | 'pt-BR'
  | 'en-US'
  | 'es-ES'
  | 'fr-FR'
  | 'de-DE'
  | 'it-IT';

export interface ReadingLanguage {
  readonly codigo: ReadingLanguageCode;
  readonly sigla: string;
  readonly nome: string;
  readonly ocrLang: string;
  readonly prefixoBcp47: string;
  readonly vozesPreferidas: readonly string[];
}

export const IDIOMA_PADRAO: ReadingLanguageCode = 'pt-BR';

export const IDIOMAS_LEITURA: readonly ReadingLanguage[] = [
  {
    codigo: 'pt-BR',
    sigla: 'PT',
    nome: 'Português',
    ocrLang: 'por',
    prefixoBcp47: 'pt',
    vozesPreferidas: ['francisca', 'antonio']
  },
  {
    codigo: 'en-US',
    sigla: 'EN',
    nome: 'English',
    ocrLang: 'eng',
    prefixoBcp47: 'en',
    vozesPreferidas: ['aria', 'andrew', 'jenny', 'guy']
  },
  {
    codigo: 'es-ES',
    sigla: 'ES',
    nome: 'Español',
    ocrLang: 'spa',
    prefixoBcp47: 'es',
    vozesPreferidas: ['elvira', 'dalia', 'alvaro']
  },
  {
    codigo: 'fr-FR',
    sigla: 'FR',
    nome: 'Français',
    ocrLang: 'fra',
    prefixoBcp47: 'fr',
    vozesPreferidas: ['denise', 'henri']
  },
  {
    codigo: 'de-DE',
    sigla: 'DE',
    nome: 'Deutsch',
    ocrLang: 'deu',
    prefixoBcp47: 'de',
    vozesPreferidas: ['katja', 'conrad']
  },
  {
    codigo: 'it-IT',
    sigla: 'IT',
    nome: 'Italiano',
    ocrLang: 'ita',
    prefixoBcp47: 'it',
    vozesPreferidas: ['elsa', 'isabella', 'diego']
  }
];

export interface TextStats {
  readonly palavras: number;
  readonly totalSegundos: number;
  readonly textoFormatado: string;
}

export interface SpeechSegment {
  readonly texto: string;
  readonly inicio: number;
  readonly fim: number;
}

export interface TesseractLoggerInfo {
  readonly status?: string;
  readonly progress?: number;
}

export interface TesseractWorker {
  recognize(image: Blob | HTMLCanvasElement): Promise<{ readonly data?: { readonly text?: string } }>;
  setParameters(params: Readonly<Record<string, string>>): Promise<unknown>;
  terminate(): Promise<unknown>;
}

export interface TesseractWorkerOptions {
  readonly langPath?: string;
  readonly cachePath?: string;
  readonly logger?: (info: TesseractLoggerInfo) => void;
}

export interface TesseractApi {
  createWorker(
    lang: string,
    oem?: number,
    options?: TesseractWorkerOptions
  ): Promise<TesseractWorker>;
}

export type TesseractLoader = () => Promise<TesseractApi>;

export interface PreprocessedImage {
  readonly canvas: HTMLCanvasElement;
  readonly liberar: () => void;
}

export type ImagePreprocessor = (arquivoOuBlob: Blob) => Promise<PreprocessedImage>;
