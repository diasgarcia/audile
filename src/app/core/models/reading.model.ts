export type SpeechState = 'idle' | 'playing' | 'paused';

export type ReadingSpeed = 1 | 1.25 | 1.5 | 1.75 | 2;

export const VELOCIDADES_LEITURA: readonly ReadingSpeed[] = [1, 1.25, 1.5, 1.75, 2];

export type AppTheme = 'dark' | 'light';

export type ReadingLayout = 'scroll' | 'paged';

export const LAYOUT_PADRAO: ReadingLayout = 'scroll';

export interface PageProgress {
  readonly inicio: number;
  readonly fim: number;
  readonly total: number;
}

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
  'Dizem que em Náucratis, no Egito, existiu um antigo deus ligado à ave sagrada Íbis, chamado Tote. Foi ele o primeiro a inventar os números e o cálculo, a geometria e a astronomia, além dos jogos de tabuleiro e de dados — e, acima de tudo, uma nova tecnologia.',
  'Naquela época, quem governava todo o Egito era o rei Tamus, na grande cidade do sul que os gregos chamam de Tebas egípcia, e cujo deus chamam de Amon. Tote foi até ele, apresentou suas criações e disse que elas deveriam ser espalhadas entre todos os egípcios. O rei quis saber para que servia cada uma e, enquanto Tote explicava, criticava o que não lhe parecia bom e elogiava o que fazia sentido. Conta-se que Tamus levantou vários argumentos, a favor e contra, sobre cada invenção — seria longo demais repetir todos.',
  'Quando chegaram a essa tecnologia, Tote disse: "Esta invenção, meu rei, vai tornar os egípcios mais sábios e com uma memória melhor; ela foi criada como um remédio tanto para a memória quanto para a sabedoria."',
  'O rei respondeu: "Tote, você é muito engenhoso, mas uma pessoa é capaz de criar uma técnica e outra de julgar o bem ou o mal que ela traz para quem vai usá-la. Por ser o pai dessa tecnologia, e por carinho a ela, você enxerga exatamente o contrário do que ela realmente faz. Essa invenção vai gerar esquecimento em quem aprender a usá-la, porque as pessoas vão deixar de exercitar a memória: confiando nela, vão lembrar de fora, por meio de sinais externos, em vez de buscar o conhecimento dentro de si mesmas. Você não criou um remédio para a memória, mas apenas um apoio para a lembrança.',
  'E, quanto à sabedoria, você oferece a quem aprende só a aparência dela, não a verdade. Com acesso fácil a muitas informações sem orientação de verdade, essas pessoas vão parecer cheias de conhecimento, quando na maioria das vezes não entendem de fato — tornando-se sábias na aparência, e não sábias de verdade."',
  'Pois essa tecnologia, Fedro, tem algo de estranho e, nisso, parece muito com a pintura. As figuras pintadas ficam ali diante de nós como se estivessem vivas, mas, se você pergunta alguma coisa a elas, permanecem no mais completo silêncio.',
  'A mesma coisa acontece com os discursos produzidos por ela: dá até para achar que falam como quem realmente pensa, mas, se você questiona querendo entender melhor o que dizem, eles devolvem sempre a mesma resposta. E, uma vez criado, todo discurso circula por toda parte, tanto entre quem entende quanto entre quem não tem nada a ver com o assunto, sem saber com quem deve ou não falar. Quando é mal compreendido ou distorcido, precisa sempre da ajuda do seu criador, porque sozinho não consegue nem se defender nem se explicar.',
  '— Platão, Fedro (370 a.C.), sobre a escrita.'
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
