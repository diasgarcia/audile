export type SpeechState = 'idle' | 'playing' | 'paused';

export type ReadingSpeed = 1 | 1.25 | 1.5 | 1.75 | 2;

export const VELOCIDADES_LEITURA: readonly ReadingSpeed[] = [1, 1.25, 1.5, 1.75, 2];

export type AppTheme = 'dark' | 'light';

export type FontSizePreset = 'sm' | 'md' | 'lg';

export const TAMANHOS_FONTE: readonly FontSizePreset[] = ['sm', 'md', 'lg'];

export const TAMANHO_FONTE_PADRAO: FontSizePreset = 'md';

export const FONT_SIZE_PX: Readonly<Record<FontSizePreset, string>> = {
  sm: '17px',
  md: '20px',
  lg: '24px'
};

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
  readonly prefixoBcp47: string;
  readonly vozesPreferidas: readonly string[];
}

export const IDIOMA_PADRAO: ReadingLanguageCode = 'pt-BR';

export const TEXTO_BOAS_VINDAS = [
  'Canta, ó Musa, a ira funesta de Aquiles, filho de Peleu, que trouxe dores sem conta aos aqueus e lançou ao Hades tantas almas valorosas de heróis, deixando seus corpos como presa para os cães e todas as aves. Cumpria-se assim a vontade de Zeus, desde o dia em que a discórdia separou Agamêmnon, senhor dos homens, e o divino Aquiles.',
  'Qual dos deuses os lançou à contenda feroz? O filho de Zeus e de Leto: irado com o rei, espalhou pelo acampamento uma peste cruel, e os guerreiros caíam sem cessar, porque o filho de Atreu havia desonrado Crises, seu sacerdote.',
  'Pois ele viera às velozes naus dos aqueus para resgatar a filha, trazendo consigo um resgate sem fim e empunhando, no cetro de ouro, as faixas do arqueiro Apolo. E suplicou a todos os aqueus, sobretudo aos dois filhos de Atreu, condutores dos povos: que os deuses do Olimpo lhes concedessem destruir a cidade de Príamo e retornar em paz para casa, mas que lhe devolvessem a filha amada, aceitando o resgate, por temor ao filho de Zeus, o flecheiro Apolo.',
  '— Homero, Ilíada (Canto I)'
].join('\n\n');

export const IDIOMAS_LEITURA: readonly ReadingLanguage[] = [
  {
    codigo: 'pt-BR',
    sigla: 'PT',
    nome: 'Português',
    prefixoBcp47: 'pt',
    vozesPreferidas: ['francisca', 'antonio']
  },
  {
    codigo: 'en-US',
    sigla: 'EN',
    nome: 'English',
    prefixoBcp47: 'en',
    vozesPreferidas: ['aria', 'andrew', 'jenny', 'guy']
  },
  {
    codigo: 'es-ES',
    sigla: 'ES',
    nome: 'Español',
    prefixoBcp47: 'es',
    vozesPreferidas: ['elvira', 'dalia', 'alvaro']
  },
  {
    codigo: 'fr-FR',
    sigla: 'FR',
    nome: 'Français',
    prefixoBcp47: 'fr',
    vozesPreferidas: ['denise', 'henri']
  },
  {
    codigo: 'de-DE',
    sigla: 'DE',
    nome: 'Deutsch',
    prefixoBcp47: 'de',
    vozesPreferidas: ['katja', 'conrad']
  },
  {
    codigo: 'it-IT',
    sigla: 'IT',
    nome: 'Italiano',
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

export interface WakeLockSentinelLike {
  release(): Promise<void>;
}

export interface WakeLockApi {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

export type MediaSessionActionName = 'play' | 'pause' | 'stop' | 'previoustrack' | 'nexttrack';

export type MediaSessionPlaybackStateLike = 'none' | 'paused' | 'playing';

export interface MediaMetadataInitLike {
  readonly title?: string;
  readonly artist?: string;
  readonly album?: string;
}

export interface MediaSessionApi {
  metadata: unknown;
  playbackState: MediaSessionPlaybackStateLike;
  setActionHandler(action: MediaSessionActionName, handler: (() => void) | null): void;
}

export interface OnnxTensor {
  readonly data: Float32Array;
  readonly dims: readonly number[];
}

export interface OnnxInferenceSession {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  run(feeds: Readonly<Record<string, OnnxTensor>>): Promise<Readonly<Record<string, OnnxTensor>>>;
  release(): Promise<void>;
}

export interface OnnxRuntimeApi {
  readonly env: {
    readonly wasm: {
      wasmPaths?: string;
      numThreads?: number;
    };
  };
  readonly InferenceSession: {
    create(
      buffer: ArrayBuffer | Uint8Array,
      options?: { readonly executionProviders?: readonly string[] }
    ): Promise<OnnxInferenceSession>;
  };
  readonly Tensor: new (
    type: 'float32',
    data: Float32Array,
    dims: readonly number[]
  ) => OnnxTensor;
}

export type OnnxRuntimeLoader = () => Promise<OnnxRuntimeApi>;

export type OcrAssetProgress = (carregados: number, total: number) => void;

export type OcrAssetFetcher = (url: string, aoProgredir?: OcrAssetProgress) => Promise<ArrayBuffer>;

export interface OcrTextBox {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly score: number;
}

export interface OcrWorkerRequest {
  readonly tipo: 'reconhecer';
  readonly id: number;
  readonly buffer: ArrayBuffer;
  readonly largura: number;
  readonly altura: number;
}

export type OcrWorkerResponse =
  | { readonly tipo: 'progresso'; readonly id: number; readonly mensagem: string }
  | { readonly tipo: 'resultado'; readonly id: number; readonly texto: string }
  | { readonly tipo: 'erro'; readonly id: number; readonly mensagem: string };

export interface OcrWorkerLike {
  onmessage: ((event: MessageEvent<OcrWorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: OcrWorkerRequest, transfer?: Transferable[]): void;
  terminate(): void;
}

export type OcrWorkerFactory = () => OcrWorkerLike | null;

export interface PreprocessedImage {
  readonly canvas: HTMLCanvasElement;
  readonly liberar: () => void;
}

export type ImagePreprocessor = (arquivoOuBlob: Blob) => Promise<PreprocessedImage>;

export interface PdfTextItemLike {
  readonly str?: string;
  readonly hasEOL?: boolean;
}

export interface PdfViewportLike {
  readonly width: number;
  readonly height: number;
}

export interface PdfPageLike {
  getTextContent(): Promise<{ readonly items: readonly PdfTextItemLike[] }>;
  getViewport(params: { readonly scale: number }): PdfViewportLike;
  render(params: {
    readonly canvas: HTMLCanvasElement;
    readonly canvasContext: CanvasRenderingContext2D;
    readonly viewport: PdfViewportLike;
  }): { readonly promise: Promise<void> };
  cleanup?(): void;
}

export interface PdfDocumentLike {
  readonly numPages: number;
  getPage(pageNumber: number): Promise<PdfPageLike>;
}

export interface PdfLoadingTaskLike {
  readonly promise: Promise<PdfDocumentLike>;
  destroy(): Promise<void>;
}

export interface PdfJsApi {
  readonly GlobalWorkerOptions: {
    workerSrc: string;
  };
  getDocument(src: { readonly data: Uint8Array }): PdfLoadingTaskLike;
}

export type PdfJsLoader = () => Promise<PdfJsApi>;

export interface PdfInfo {
  readonly arquivo: File;
  readonly totalPaginas: number;
  readonly escaneado: boolean;
}

export interface PdfPageRange {
  readonly inicio: number;
  readonly fim: number;
}

export interface SharedContent {
  readonly texto: string;
  readonly arquivos: readonly File[];
}

export type ShareTargetConsumer = () => Promise<SharedContent | null>;
