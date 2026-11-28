export type SpeechState = 'idle' | 'playing' | 'paused';

export type ReadingSpeed = 1 | 1.25 | 1.5 | 1.75 | 2;

export const VELOCIDADES_LEITURA: readonly ReadingSpeed[] = [1, 1.25, 1.5, 1.75, 2];

export interface TextStats {
  readonly palavras: number;
  readonly totalSegundos: number;
  readonly textoFormatado: string;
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
