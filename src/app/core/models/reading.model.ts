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
  'Ouvi contar, pois, que em Náucratis, no Egito, existiu um dos antigos deuses daquela região, aquele a quem pertence a ave sagrada chamada Íbis; o nome do próprio deus era Tote. Foi ele o primeiro a inventar o número e o cálculo, a geometria e a astronomia, além dos jogos de damas e de dados e, sobretudo, as letras.',
  'Reinava então sobre todo o Egito Tamus, na grande cidade da região superior a que os gregos chamam Tebas egípcia, e ao próprio deus chamam Amon. Tote foi até ele, mostrou-lhe suas artes e disse que deveriam ser transmitidas aos outros egípcios. O rei perguntou qual era a utilidade de cada uma e, enquanto Tote explicava, o rei censurava o que lhe parecia mal dito e elogiava o que lhe parecia bem. Dizem que Tamus expôs a Tote muitas razões, a favor e contra, sobre cada arte — o que seria longo demais enumerar.',
  'Quando chegaram às letras, disse Tote: "Este conhecimento, ó rei, tornará os egípcios mais sábios e com melhor memória; pois foi descoberto como um remédio tanto para a memória quanto para a sabedoria."',
  'O rei respondeu: "Ó engenhosíssimo Tote, um é capaz de gerar as coisas da arte, outro de julgar que parte de dano ou de benefício elas trazem aos que delas vão fazer uso. E agora tu, sendo o pai das letras, por afeição, atribuíste a elas o oposto do que realmente podem fazer. Pois essa invenção produzirá o esquecimento na alma dos que a aprenderem, pela falta de exercício da memória: confiando na escrita, lembrarão de fora, por meio de sinais estranhos, e não de dentro, por si mesmos. Portanto, não descobriste um remédio para a memória, mas para a recordação.',
  'Quanto à sabedoria, proporcionas aos discípulos a aparência dela, e não a verdade. Tornando-se ouvintes de muitas coisas sem instrução, parecerão ter muitos conhecimentos, quando, na maioria das vezes, são ignorantes e difíceis de conviver, tendo se tornado sábios na aparência em vez de sábios de verdade."',
  'Pois a escrita, Fedro, tem algo de terrível e, nisso, é verdadeiramente semelhante à pintura. Os seres gerados pela pintura permanecem de pé como se estivessem vivos, mas, se lhes perguntas algo, guardam o mais solene silêncio.',
  'O mesmo acontece com os discursos escritos: poderias pensar que falam como se tivessem inteligência; mas, se os interrogas, querendo aprender algo do que dizem, indicam sempre uma única e mesma coisa. E, uma vez escrito, todo discurso rola por toda parte, tanto entre os que entendem quanto entre aqueles a quem não convém, sem saber a quem deve falar e a quem não deve. Maltratado e insultado injustamente, precisa sempre da ajuda de seu pai, pois por si mesmo não é capaz nem de se defender nem de se socorrer.',
  '— Platão, Fedro (370 a.C.)'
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

export interface TranslationSourceLanguage {
  readonly codigo: string;
  readonly nome: string;
}

export interface TranslationRequest {
  readonly origem: string;
  readonly destino: ReadingLanguageCode;
}

export interface TranslationWorkerLike {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: 'message' | 'error', listener: (event: unknown) => void): void;
  removeEventListener(type: 'message' | 'error', listener: (event: unknown) => void): void;
  terminate(): void;
}

export type TranslationWorkerFactory = () => TranslationWorkerLike | null;

export type TranslationAssetFetcher = (
  url: string,
  aoProgredir?: OcrAssetProgress
) => Promise<ArrayBuffer>;

const CODIGOS_TRADUCAO_PRINCIPAIS = ['en', 'pt', 'es', 'fr', 'de', 'it'] as const;
const CODIGOS_TRADUCAO_EXTRAS = [
  'af', 'ar', 'bg', 'bn', 'ca', 'cs', 'da', 'el', 'et', 'eu', 'fa', 'fi', 'gl', 'gu', 'hbs',
  'he', 'hi', 'hu', 'id', 'is', 'ja', 'kn', 'ko', 'lt', 'lv', 'ml', 'mr', 'ms', 'nb', 'nl',
  'no', 'pl', 'ro', 'ru', 'sk', 'sl', 'sq', 'sv', 'ta', 'te', 'th', 'tr', 'uk', 'ur', 'vi', 'zh'
] as const;

function criarIdiomasTraducaoOrigem(): readonly TranslationSourceLanguage[] {
  const nomes = new Intl.DisplayNames(['pt-BR'], { type: 'language' });
  const formatar = (codigo: string): TranslationSourceLanguage => {
    const rotulo = nomes.of(codigo)!;
    return { codigo, nome: rotulo[0]!.toUpperCase() + rotulo.slice(1) };
  };
  const extras = CODIGOS_TRADUCAO_EXTRAS.map(formatar).sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR')
  );
  return [...CODIGOS_TRADUCAO_PRINCIPAIS.map(formatar), ...extras];
}

export const IDIOMAS_TRADUCAO_ORIGEM: readonly TranslationSourceLanguage[] =
  criarIdiomasTraducaoOrigem();
