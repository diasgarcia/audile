import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app';
import {
  AppTheme,
  FontSizePreset,
  PdfInfo,
  PdfPageRange,
  ReadingLanguageCode,
  ReadingSpeed,
  SharedContent,
  SpeechSegment,
  SpeechState,
  TEXTO_BOAS_VINDAS
} from './core/models/reading.model';
import { OcrService } from './core/services/ocr/ocr.service';
import { PdfService } from './core/services/pdf/pdf.service';
import { SpeechService } from './core/services/speech/speech.service';
import { StatusService } from './core/services/status/status.service';
import { StorageService } from './core/services/storage/storage.service';
import { TranslationService } from './core/services/translation/translation.service';
import { SHARE_TARGET_CONSUMER_TOKEN, WINDOW_TOKEN } from './core/tokens/browser.tokens';
import { criarLinkCompartilhavel } from './core/utils/share-link/share-link.util';
import { ImageCropperComponent } from './features/reader/image-cropper/image-cropper.component';
import { PdfRangeComponent } from './features/reader/pdf-range/pdf-range.component';

function criarSetupApp(opcoes?: {
  textoSalvo?: string;
  posicaoSalva?: number;
  primeiraVisita?: boolean;
  velocidadeSalva?: ReadingSpeed;
  idiomaSalvo?: ReadingLanguageCode;
  temaSalvo?: AppTheme;
  fonteSalva?: FontSizePreset;
  prefereClaro?: boolean;
  clipboard?: Partial<Clipboard>;
  ehTouch?: boolean;
  userAgent?: string;
  search?: string;
  hash?: string;
  share?: (data: unknown) => Promise<void>;
  compartilhado?: SharedContent | null;
}) {
  const storageMock = {
    carregarTexto: vi.fn(() => opcoes?.textoSalvo ?? ''),
    salvarTexto: vi.fn(),
    carregarPosicao: vi.fn(() => opcoes?.posicaoSalva ?? 0),
    salvarPosicao: vi.fn(),
    carregarVelocidade: vi.fn(() => opcoes?.velocidadeSalva ?? 1),
    salvarVelocidade: vi.fn(),
    carregarIdioma: vi.fn(() => opcoes?.idiomaSalvo ?? 'pt-BR'),
    salvarIdioma: vi.fn(),
    carregarVoz: vi.fn(() => null as string | null),
    salvarVoz: vi.fn(),
    carregarTema: vi.fn((padrao: AppTheme) => opcoes?.temaSalvo ?? padrao),
    salvarTema: vi.fn(),
    carregarTamanhoFonte: vi.fn(() => opcoes?.fonteSalva ?? 'md'),
    salvarTamanhoFonte: vi.fn(),
    carregarLayout: vi.fn(() => 'scroll' as const),
    salvarLayout: vi.fn(),
    ehPrimeiraVisita: vi.fn(() => opcoes?.primeiraVisita ?? false)
  };

  const estadoSignal = signal<SpeechState>('idle');
  const velocidadeSignal = signal<ReadingSpeed>(1);
  const idiomaSignal = signal<ReadingLanguageCode>('pt-BR');
  const vozesDisponiveisSignal = signal<readonly SpeechSynthesisVoice[]>([]);
  const vozAtivaSignal = signal<SpeechSynthesisVoice | null>(null);
  const fraseAtualSignal = signal<SpeechSegment | null>(null);
  const leiturasConcluidasSignal = signal(0);
  let ultimoOnError: ((msg: string) => void) | undefined;

  const speechMock = {
    suportado: true,
    estado: estadoSignal.asReadonly(),
    velocidade: velocidadeSignal.asReadonly(),
    idioma: idiomaSignal.asReadonly(),
    vozesDisponiveis: vozesDisponiveisSignal.asReadonly(),
    vozAtiva: vozAtivaSignal.asReadonly(),
    segmentoAtual: signal(null).asReadonly(),
    fraseAtual: fraseAtualSignal.asReadonly(),
    leiturasConcluidas: leiturasConcluidasSignal.asReadonly(),
    iniciar: vi.fn((_texto: string, onError?: (msg: string) => void, _offset?: number) => {
      ultimoOnError = onError;
      estadoSignal.set('playing');
      return true;
    }),
    pularParaOffset: vi.fn(() => true),
    navegarSegmento: vi.fn(() => true),
    pausarOuRetomar: vi.fn(() => {
      estadoSignal.set(estadoSignal() === 'playing' ? 'paused' : 'playing');
      return estadoSignal();
    }),
    definirVelocidade: vi.fn((vel: ReadingSpeed) => {
      velocidadeSignal.set(vel);
      return vel;
    }),
    definirIdioma: vi.fn((idioma: ReadingLanguageCode, _voz?: string | null) => {
      idiomaSignal.set(idioma);
      return idioma;
    }),
    definirVoz: vi.fn((uri: string | null) => {
      const encontrada = vozesDisponiveisSignal().find((v) => (v.voiceURI || v.name) === uri) ?? null;
      vozAtivaSignal.set(encontrada);
      return encontrada;
    }),
    parar: vi.fn(() => {
      estadoSignal.set('idle');
    })
  };

  const ocrEmAndamento = signal(false);
  const ocrMock = {
    emAndamento: ocrEmAndamento.asReadonly(),
    extrairTexto: vi.fn(async (_blob: Blob, aoProgredir?: (msg: string) => void) => {
      aoProgredir?.('Lendo imagem…');
      return 'Texto extra-\nído.';
    })
  };

  const pdfEmAndamento = signal(false);
  const pdfMock = {
    emAndamento: pdfEmAndamento.asReadonly(),
    inspecionar: vi.fn(
      async (arquivo: File): Promise<PdfInfo> => ({
        arquivo,
        totalPaginas: 3,
        escaneado: false
      })
    ),
    extrairTexto: vi.fn(
      async (_arquivo: File, _intervalo: PdfPageRange, aoProgredir?: (msg: string) => void) => {
        aoProgredir?.('Lendo PDF… 1/3');
        return 'Texto do PDF.';
      }
    )
  };

  const traduzindoSignal = signal(false);
  const translationMock = {
    traduzindo: traduzindoSignal.asReadonly(),
    traduzir: vi.fn(
      async (
        _texto: string,
        _origem: string,
        _destino: ReadingLanguageCode,
        aoProgresso?: (msg: string) => void
      ) => {
        aoProgresso?.('Traduzindo…');
        return 'Texto traduzido.';
      }
    )
  };

  const statusMock = {
    mensagem: signal('').asReadonly(),
    mostrar: vi.fn(),
    limpar: vi.fn()
  };

  const metaTemaMock = { setAttribute: vi.fn() };
  const styleSetProperty = vi.fn();
  const replaceStateMock = vi.fn();
  const shareConsumerMock = vi.fn(async () => opcoes?.compartilhado ?? null);
  const winMock = {
    getSelection: () => window.getSelection(),
    location: {
      origin: 'https://diasgarcia.github.io',
      pathname: '/audile/',
      search: opcoes?.search ?? '',
      hash: opcoes?.hash ?? ''
    },
    history: {
      replaceState: replaceStateMock
    },
    URL: {
      createObjectURL: vi.fn(() => 'blob:app-spec'),
      revokeObjectURL: vi.fn()
    },
    document: {
      title: '',
      documentElement: {
        lang: 'pt-BR',
        dataset: {} as Record<string, string>,
        style: { setProperty: styleSetProperty }
      },
      querySelector: vi.fn(() => metaTemaMock),
      createElement: vi.fn(() => ({ href: '', download: '', click: vi.fn() }))
    },
    matchMedia:
      opcoes?.ehTouch === undefined && opcoes?.prefereClaro === undefined
        ? undefined
        : vi.fn((query: string) => ({
            matches:
              query === '(prefers-color-scheme: light)'
                ? Boolean(opcoes?.prefereClaro)
                : Boolean(opcoes?.ehTouch)
          })),
    navigator: {
      userAgent: opcoes?.userAgent ?? '',
      clipboard: opcoes?.clipboard,
      share: opcoes?.share
    }
  } as unknown as Window;

  TestBed.configureTestingModule({
    imports: [AppComponent],
    providers: [
      provideZonelessChangeDetection(),
      { provide: StorageService, useValue: storageMock },
      { provide: SpeechService, useValue: speechMock },
      { provide: OcrService, useValue: ocrMock },
      { provide: PdfService, useValue: pdfMock },
      { provide: TranslationService, useValue: translationMock },
      { provide: StatusService, useValue: statusMock },
      { provide: WINDOW_TOKEN, useValue: winMock },
      { provide: SHARE_TARGET_CONSUMER_TOKEN, useValue: shareConsumerMock }
    ]
  });

  const fixture = TestBed.createComponent(AppComponent);
  fixture.detectChanges();

    return {
    fixture,
    storageMock,
    speechMock,
    ocrMock,
    ocrEmAndamento,
    pdfMock,
    pdfEmAndamento,
    translationMock,
    traduzindoSignal,
    statusMock,
    winMock,
    metaTemaMock,
    styleSetProperty,
    replaceStateMock,
    shareConsumerMock,
    estadoSignal,
    vozesDisponiveisSignal,
    vozAtivaSignal,
    fraseAtualSignal,
    leiturasConcluidasSignal,
    dispararErroSpeech: (msg: string) => ultimoOnError?.(msg)
  };
}

function confirmarRecorteAberto(fixture: {
  debugElement: { query: typeof import('@angular/core').DebugElement.prototype.query };
  detectChanges(): void;
}): void {
  fixture.detectChanges();
  const cropperDebug = fixture.debugElement.query(By.directive(ImageCropperComponent));
  expect(cropperDebug).not.toBeNull();
  const cropper = cropperDebug.componentInstance as ImageCropperComponent;
  cropper.confirmado.emit(cropper.imagens());
  fixture.detectChanges();
}

function abrirMenu(fixture: { nativeElement: HTMLElement; detectChanges(): void }): void {
  (fixture.nativeElement.querySelector('#btn-more') as HTMLButtonElement).click();
  fixture.detectChanges();
}

describe('AppComponent', () => {
  it('deve restaurar texto, velocidade e idioma salvos na inicialização e controlar leitura e idioma', async () => {
    const { fixture, speechMock, storageMock, statusMock, ocrMock, winMock, dispararErroSpeech } =
      criarSetupApp({
        textoSalvo: 'Texto inicial.',
        velocidadeSalva: 1.5,
        idiomaSalvo: 'es-ES'
      });
    const btnPlay = fixture.nativeElement.querySelector('#btn-play') as HTMLButtonElement;
    const btnSpeed = fixture.nativeElement.querySelector('#btn-speed') as HTMLButtonElement;
    const inputImage = fixture.nativeElement.querySelector('#input-image') as HTMLInputElement;

    expect(speechMock.definirVelocidade).toHaveBeenCalledWith(1.5);
    expect(speechMock.definirIdioma).toHaveBeenCalledWith('es-ES', null);
    expect(winMock.document.documentElement.lang).toBe('es-ES');
    expect(fixture.nativeElement.querySelector('#editor').textContent).toBe('Texto inicial.');

    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;

    // Clique com leitor parado (editável) não pula
    editorEl.dispatchEvent(new MouseEvent('click'));
    expect(speechMock.pularParaOffset).not.toHaveBeenCalled();

    btnPlay.click();
    fixture.detectChanges();
    expect(speechMock.iniciar).toHaveBeenCalledWith('Texto inicial.', expect.any(Function), 0);
    dispararErroSpeech('Falha de áudio');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Falha de áudio', 3000);

    // Toque/clique simples com leitor ativo pula para a posição
    editorEl.dispatchEvent(new MouseEvent('click'));
    expect(speechMock.pularParaOffset).toHaveBeenCalledWith(0);

    fixture.detectChanges();
    const btnStop = fixture.nativeElement.querySelector('#btn-stop') as HTMLButtonElement;
    btnStop.click();
    expect(speechMock.parar).toHaveBeenCalledTimes(1);

    btnPlay.click();
    btnPlay.click();
    expect(speechMock.pausarOuRetomar).toHaveBeenCalledTimes(1);

    btnSpeed.click(); // 1.5 -> 1.75
    btnSpeed.click(); // 1.75 -> 2
    btnSpeed.click(); // 2 -> 1
    expect(storageMock.salvarVelocidade).toHaveBeenLastCalledWith(1);

    abrirMenu(fixture);
    const btnSettings = fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement;
    btnSettings.click();
    fixture.detectChanges();
    const opcoes = Array.from(
      fixture.nativeElement.querySelectorAll('.lang-option')
    ) as HTMLButtonElement[];
    opcoes[1]!.click();
    fixture.detectChanges();

    expect(speechMock.definirIdioma).toHaveBeenCalledWith('en-US', null);
    expect(storageMock.salvarIdioma).toHaveBeenCalledWith('en-US');
    expect(winMock.document.documentElement.lang).toBe('en-US');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Idioma: English', 2000);

    Object.defineProperty(inputImage, 'files', {
      configurable: true,
      value: [new File(['img'], 'page.png', { type: 'image/png' })]
    });
    inputImage.dispatchEvent(new Event('change'));
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() =>
      expect(ocrMock.extrairTexto).toHaveBeenCalledWith(expect.any(File), expect.any(Function))
    );

    abrirMenu(fixture);
    const btnClear = fixture.nativeElement.querySelector('#btn-clear') as HTMLButtonElement;
    btnClear.click();
    fixture.detectChanges();
    expect(speechMock.parar).toHaveBeenCalled();
    expect(storageMock.salvarTexto).toHaveBeenLastCalledWith('');

    btnPlay.click();
    expect(statusMock.mostrar).toHaveBeenCalledWith('Cole um texto antes de reproduzir', 2000);
  });

  it('deve tratar paste de texto, paste de imagem via OCR, drop de imagem e tecla Escape', async () => {
    const { fixture, ocrMock, pdfEmAndamento, speechMock, statusMock, storageMock } =
      criarSetupApp();
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const imagem = new File(['img'], 'print.png', { type: 'image/png' });

    const pasteTexto = new Event('paste', { cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteTexto, 'clipboardData', {
      value: {
        getData: () => 'pa-\nlavra colada.',
        items: [],
        files: []
      }
    });

    const pasteApenasSoftHyphen = new Event('paste', { cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteApenasSoftHyphen, 'clipboardData', {
      value: {
        getData: () => '\u00AD',
        items: [],
        files: []
      }
    });

    const pasteImagem = new Event('paste', { cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteImagem, 'clipboardData', {
      value: {
        getData: () => '',
        items: [{ type: 'image/png', getAsFile: () => imagem }],
        files: []
      }
    });

    const pasteImagemPorFiles = new Event('paste', { cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteImagemPorFiles, 'clipboardData', {
      value: {
        getData: () => '',
        items: [],
        files: [imagem]
      }
    });

    const pasteImagemNula = new Event('paste', { cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteImagemNula, 'clipboardData', {
      value: {
        getData: () => '',
        items: [{ type: 'image/png', getAsFile: () => null }],
        files: []
      }
    });

    const pasteSemClipboard = new Event('paste', { cancelable: true }) as ClipboardEvent;
    const pasteVazio = new Event('paste', { cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteVazio, 'clipboardData', {
      value: { getData: () => '', items: [], files: [] }
    });

    document.dispatchEvent(pasteSemClipboard);
    document.dispatchEvent(pasteVazio);
    document.dispatchEvent(pasteApenasSoftHyphen);
    document.dispatchEvent(pasteTexto);
    document.dispatchEvent(pasteImagemNula);
    document.dispatchEvent(pasteImagem);
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() => expect(statusMock.mostrar).toHaveBeenCalledWith('Texto extraído da imagem', 2000));
    document.dispatchEvent(pasteImagemPorFiles);
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() => expect(ocrMock.extrairTexto).toHaveBeenCalledTimes(2));

    expect(storageMock.salvarTexto).toHaveBeenCalledWith('palavra colada.');
    expect(storageMock.salvarTexto).toHaveBeenCalledWith('palavra colada.\n\nTexto extraído.');

    // Cancelar recorte com Escape não limpa o editor
    document.dispatchEvent(pasteImagem);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-image-cropper')).toBeNull();
    expect(editorEl.textContent).not.toBe('');

    // Bloqueia abertura de recorte quando PDF já está em andamento
    pdfEmAndamento.set(true);
    document.dispatchEvent(pasteImagem);
    expect(statusMock.mostrar).toHaveBeenCalledWith('Aguarde a leitura atual terminar…', 2500);
    pdfEmAndamento.set(false);

    ocrMock.extrairTexto.mockResolvedValueOnce('');
    const dragArquivos = new Event('dragover', { cancelable: true }) as DragEvent;
    const dtDrag = { types: ['Files'], dropEffect: 'none' };
    Object.defineProperty(dragArquivos, 'dataTransfer', { value: dtDrag });
    document.dispatchEvent(dragArquivos);
    expect(dragArquivos.defaultPrevented).toBe(true);
    expect(dtDrag.dropEffect).toBe('copy');

    const dragSemArquivos = new Event('dragover', { cancelable: true }) as DragEvent;
    document.dispatchEvent(dragSemArquivos);
    expect(dragSemArquivos.defaultPrevented).toBe(false);

    const dropSemArquivos = new Event('drop', { cancelable: true }) as DragEvent;
    document.dispatchEvent(dropSemArquivos);
    expect(dropSemArquivos.defaultPrevented).toBe(false);

    const dropArquivoIgnorado = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropArquivoIgnorado, 'dataTransfer', {
      value: { files: [new File(['pk'], 'arquivo.zip', { type: 'application/zip' })] }
    });
    document.dispatchEvent(dropArquivoIgnorado);
    expect(dropArquivoIgnorado.defaultPrevented).toBe(true);

    const dropEvento = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropEvento, 'dataTransfer', { value: { files: [imagem] } });
    document.dispatchEvent(dropEvento);
    // Drop com overlay aberto é ignorado
    document.dispatchEvent(dropEvento);
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() =>
      expect(statusMock.mostrar).toHaveBeenCalledWith('Nenhum texto encontrado na imagem', 2500)
    );

    ocrMock.extrairTexto.mockRejectedValueOnce(new Error('Erro OCR custom'));
    document.dispatchEvent(dropEvento);
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() => expect(statusMock.mostrar).toHaveBeenCalledWith('Erro OCR custom', 3500));

    ocrMock.extrairTexto.mockRejectedValueOnce('falha desconhecida');
    document.dispatchEvent(dropEvento);
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() => expect(statusMock.mostrar).toHaveBeenCalledWith('Erro ao ler a imagem.', 3500));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(editorEl.textContent).not.toBe('');

    // Setas não interferem quando parado (idle)
    const setaParado = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true });
    document.dispatchEvent(setaParado);
    expect(setaParado.defaultPrevented).toBe(false);
    expect(speechMock.navegarSegmento).not.toHaveBeenCalled();

    // Ctrl+Enter inicia leitura; setas navegam frases (sem modificadores); primeiro Esc para; segundo Esc limpa
    const ctrlEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      ctrlKey: true,
      cancelable: true
    });
    document.dispatchEvent(ctrlEnter);
    expect(ctrlEnter.defaultPrevented).toBe(true);
    expect(speechMock.iniciar).toHaveBeenCalledTimes(1);

    const setaDireita = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true });
    const setaEsquerda = new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true });
    const altSeta = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      altKey: true,
      cancelable: true
    });
    document.dispatchEvent(setaDireita);
    document.dispatchEvent(setaEsquerda);
    document.dispatchEvent(altSeta);
    expect(setaDireita.defaultPrevented).toBe(true);
    expect(setaEsquerda.defaultPrevented).toBe(true);
    expect(altSeta.defaultPrevented).toBe(false);
    expect(speechMock.navegarSegmento).toHaveBeenNthCalledWith(1, 1);
    expect(speechMock.navegarSegmento).toHaveBeenNthCalledWith(2, -1);
    expect(speechMock.navegarSegmento).toHaveBeenCalledTimes(2);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(speechMock.parar).toHaveBeenCalledTimes(1);
    expect(editorEl.textContent).not.toBe('');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(editorEl.textContent).toBe('');
  });

  it('deve colar texto ou imagem via botão com fallback para readText e aviso quando negado', async () => {
    const readTexto = vi.fn(async () => [
      {
        types: ['text/plain'],
        getType: async () => ({ text: async () => 'Via botão.' }) as unknown as Blob
      } as unknown as ClipboardItem
    ]);
    const setupTexto = criarSetupApp({ clipboard: { read: readTexto } });
    abrirMenu(setupTexto.fixture);
    const btnPasteTexto = setupTexto.fixture.nativeElement.querySelector('#btn-paste') as HTMLButtonElement;

    btnPasteTexto.click();
    await vi.waitFor(() =>
      expect(setupTexto.storageMock.salvarTexto).toHaveBeenCalledWith('Via botão.')
    );

    TestBed.resetTestingModule();
    const readImagem = vi.fn(async () => [
      {
        types: ['image/png'],
        getType: async () => new Blob(['img'], { type: 'image/png' })
      } as unknown as ClipboardItem
    ]);
    const setupImagem = criarSetupApp({ clipboard: { read: readImagem } });
    abrirMenu(setupImagem.fixture);
    const btnPasteImg = setupImagem.fixture.nativeElement.querySelector('#btn-paste') as HTMLButtonElement;

    btnPasteImg.click();
    await vi.waitFor(() => {
      setupImagem.fixture.detectChanges();
      expect(setupImagem.fixture.nativeElement.querySelector('app-image-cropper')).not.toBeNull();
    });
    confirmarRecorteAberto(setupImagem.fixture);
    await vi.waitFor(() =>
      expect(setupImagem.statusMock.mostrar).toHaveBeenCalledWith('Texto extraído da imagem', 2000)
    );

    TestBed.resetTestingModule();
    const setupReadText = criarSetupApp({
      clipboard: {
        read: vi.fn(async () => {
          throw new Error('Blocked');
        }),
        readText: vi.fn(async () => 'Fallback readText.')
      }
    });
    abrirMenu(setupReadText.fixture);
    const btnPasteFallback = setupReadText.fixture.nativeElement.querySelector('#btn-paste') as HTMLButtonElement;

    btnPasteFallback.click();
    await vi.waitFor(() =>
      expect(setupReadText.storageMock.salvarTexto).toHaveBeenCalledWith('Fallback readText.')
    );

    TestBed.resetTestingModule();
    const setupNegado = criarSetupApp({
      clipboard: {
        read: vi.fn(async () => [
          {
            types: ['text/plain'],
            getType: async () => ({ text: async () => '\u00AD' }) as unknown as Blob
          } as unknown as ClipboardItem
        ]),
        readText: vi.fn(async () => {
          throw new Error('Denied');
        })
      }
    });
    abrirMenu(setupNegado.fixture);
    const btnPasteNegado = setupNegado.fixture.nativeElement.querySelector('#btn-paste') as HTMLButtonElement;

    btnPasteNegado.click();
    await vi.waitFor(() =>
      expect(setupNegado.statusMock.mostrar).toHaveBeenCalledWith('Use Ctrl + V para colar', 3000)
    );

    TestBed.resetTestingModule();
    const setupSemRead = criarSetupApp({
      ehTouch: false,
      clipboard: {
        readText: vi.fn(async () => '   ')
      }
    });
    abrirMenu(setupSemRead.fixture);
    const btnPasteSemRead = setupSemRead.fixture.nativeElement.querySelector('#btn-paste') as HTMLButtonElement;

    btnPasteSemRead.click();
    await vi.waitFor(() =>
      expect(setupSemRead.statusMock.mostrar).toHaveBeenCalledWith('Use Ctrl + V para colar', 3000)
    );

    TestBed.resetTestingModule();
    const setupTouch = criarSetupApp({
      ehTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'
    });
    abrirMenu(setupTouch.fixture);
    const btnPasteTouch = setupTouch.fixture.nativeElement.querySelector('#btn-paste') as HTMLButtonElement;
    const btnCamera = setupTouch.fixture.nativeElement.querySelector('#btn-camera') as HTMLButtonElement;
    const inputImage = setupTouch.fixture.nativeElement.querySelector('#input-image') as HTMLInputElement;
    const inputCamera = setupTouch.fixture.nativeElement.querySelector('#input-camera') as HTMLInputElement;
    const arquivoPrint = new File(['img'], 'print-mobile.png', { type: 'image/png' });
    const fotoLivro = new File(['jpg'], 'livro.jpg', { type: 'image/jpeg' });

    expect(btnCamera).not.toBeNull();

    btnPasteTouch.click();
    await vi.waitFor(() =>
      expect(setupTouch.statusMock.mostrar).toHaveBeenCalledWith(
        'Use o ícone de imagem para ler um print',
        3000
      )
    );

    Object.defineProperty(inputImage, 'files', {
      configurable: true,
      value: [arquivoPrint]
    });
    inputImage.dispatchEvent(new Event('change'));
    confirmarRecorteAberto(setupTouch.fixture);
    await vi.waitFor(() =>
      expect(setupTouch.statusMock.mostrar).toHaveBeenCalledWith('Texto extraído da imagem', 2000)
    );

    Object.defineProperty(inputCamera, 'files', {
      configurable: true,
      value: [fotoLivro]
    });
    inputCamera.dispatchEvent(new Event('change'));
    confirmarRecorteAberto(setupTouch.fixture);
    await vi.waitFor(() => expect(setupTouch.ocrMock.extrairTexto).toHaveBeenCalledTimes(2));
  });

  it('deve importar PDF curto diretamente, abrir seletor para PDF longo/escaneado e tratar erros', async () => {
    const { fixture, pdfMock, pdfEmAndamento, statusMock, storageMock } = criarSetupApp();
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const arquivoPdf = new File(['%PDF'], 'artigo.pdf', { type: 'application/pdf' });
    const dropPdf = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropPdf, 'dataTransfer', { value: { files: [arquivoPdf] } });

    // PDF curto pesquisável extrai direto sem abrir seletor
    document.dispatchEvent(dropPdf);
    await vi.waitFor(() =>
      expect(statusMock.mostrar).toHaveBeenCalledWith('Texto extraído do PDF', 2000)
    );
    expect(storageMock.salvarTexto).toHaveBeenCalledWith('Texto do PDF.');

    // PDF longo abre seletor, confirma intervalo e trata resultado vazio
    pdfMock.inspecionar.mockResolvedValueOnce({
      arquivo: arquivoPdf,
      totalPaginas: 40,
      escaneado: false
    });
    pdfMock.extrairTexto.mockResolvedValueOnce('');
    document.dispatchEvent(dropPdf);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.directive(PdfRangeComponent))).not.toBeNull();
    });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await vi.waitFor(() =>
      expect(statusMock.mostrar).toHaveBeenCalledWith('Nenhum texto encontrado no PDF', 2500)
    );

    // Cancelar seletor com Escape não limpa o editor
    pdfMock.inspecionar.mockResolvedValueOnce({
      arquivo: arquivoPdf,
      totalPaginas: 8,
      escaneado: true
    });
    document.dispatchEvent(dropPdf);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.directive(PdfRangeComponent))).not.toBeNull();
    });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(PdfRangeComponent))).toBeNull();
    expect(editorEl.textContent).not.toBe('');

    // Bloqueia concorrência quando PDF já está em andamento
    pdfEmAndamento.set(true);
    document.dispatchEvent(dropPdf);
    expect(statusMock.mostrar).toHaveBeenCalledWith('Aguarde a leitura atual terminar…', 2500);
    pdfEmAndamento.set(false);

    // Trata erros na inspeção e na extração (Error e desconhecido)
    pdfMock.inspecionar.mockRejectedValueOnce(new Error('PDF corrompido'));
    document.dispatchEvent(dropPdf);
    await vi.waitFor(() => expect(statusMock.mostrar).toHaveBeenCalledWith('PDF corrompido', 3500));

    pdfMock.inspecionar.mockRejectedValueOnce('falha');
    document.dispatchEvent(dropPdf);
    await vi.waitFor(() =>
      expect(statusMock.mostrar).toHaveBeenCalledWith('Erro ao ler o PDF.', 3500)
    );

    pdfMock.extrairTexto.mockRejectedValueOnce(new Error('Erro na página'));
    document.dispatchEvent(dropPdf);
    await vi.waitFor(() => expect(statusMock.mostrar).toHaveBeenCalledWith('Erro na página', 3500));

    pdfMock.extrairTexto.mockRejectedValueOnce('falha desconhecida');
    document.dispatchEvent(dropPdf);
    await vi.waitFor(() =>
      expect(statusMock.mostrar).toHaveBeenCalledWith('Erro ao ler o PDF.', 3500)
    );
  });

  it('deve exibir texto de boas-vindas pronto para leitura na primeira visita', () => {
    const { fixture, speechMock } = criarSetupApp({ primeiraVisita: true });
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const btnPlay = fixture.nativeElement.querySelector('#btn-play') as HTMLButtonElement;

    btnPlay.click();

    expect(editorEl.textContent).toBe(TEXTO_BOAS_VINDAS);
    expect(speechMock.iniciar).toHaveBeenCalledWith(TEXTO_BOAS_VINDAS, expect.any(Function), 0);
  });

  it('deve detectar tema inicial do sistema e alternar tema e tamanho de fonte persistindo preferências', () => {
    const { fixture, storageMock, winMock, metaTemaMock, styleSetProperty } = criarSetupApp({
      prefereClaro: true,
      fonteSalva: 'sm'
    });
    abrirMenu(fixture);
    (fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement).click();
    fixture.detectChanges();
    const btnTheme = fixture.nativeElement.querySelector('#btn-theme') as HTMLButtonElement;
    const btnFont = fixture.nativeElement.querySelector('#btn-font') as HTMLButtonElement;

    expect(winMock.document.documentElement.dataset['theme']).toBe('light');
    expect(metaTemaMock.setAttribute).toHaveBeenCalledWith('content', '#f7f7f5');
    expect(styleSetProperty).toHaveBeenCalledWith('--editor-font-size', '17px');

    btnTheme.click();
    btnTheme.click();
    btnFont.click();
    fixture.detectChanges();
    btnFont.click();
    fixture.detectChanges();

    expect(storageMock.salvarTema).toHaveBeenNthCalledWith(1, 'dark');
    expect(storageMock.salvarTema).toHaveBeenNthCalledWith(2, 'light');
    expect(metaTemaMock.setAttribute).toHaveBeenCalledWith('content', '#181818');
    expect(storageMock.salvarTamanhoFonte).toHaveBeenNthCalledWith(1, 'md');
    expect(storageMock.salvarTamanhoFonte).toHaveBeenNthCalledWith(2, 'lg');
    expect(styleSetProperty).toHaveBeenLastCalledWith('--editor-font-size', '24px');
  });

  it('deve alternar voz pelo menu de preferências, persistir por idioma e exibir status', () => {
    const voz1 = {
      name: 'Microsoft Francisca Online (Natural)',
      voiceURI: 'uri-francisca'
    } as SpeechSynthesisVoice;
    const voz2 = {
      name: 'Microsoft Antonio Online (Natural)',
      voiceURI: 'uri-antonio'
    } as SpeechSynthesisVoice;
    const {
      fixture,
      speechMock,
      storageMock,
      statusMock,
      vozesDisponiveisSignal,
      vozAtivaSignal
    } = criarSetupApp();
    vozesDisponiveisSignal.set([voz1, voz2]);
    vozAtivaSignal.set(voz1);
    fixture.detectChanges();
    abrirMenu(fixture);
    (fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-voice') as HTMLButtonElement).click();
    fixture.detectChanges();
    const itensVoz = Array.from(
      fixture.nativeElement.querySelectorAll('.voice-item')
    ) as HTMLButtonElement[];

    itensVoz[1]!.click();
    speechMock.definirVoz.mockReturnValueOnce(null);
    itensVoz[0]!.click();

    expect(speechMock.definirVoz).toHaveBeenNthCalledWith(1, 'uri-antonio');
    expect(storageMock.salvarVoz).toHaveBeenNthCalledWith(1, 'pt-BR', 'uri-antonio');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Voz: Antonio', 2000);
  });

  it('deve processar fila sequencial de múltiplas imagens, anexar novas durante OCR e bloquear PDF concorrente', async () => {
    const { fixture, ocrMock, statusMock, storageMock } = criarSetupApp();
    const img1 = new File(['p1'], 'pagina1.png', { type: 'image/png' });
    const img2 = new File(['p2'], 'pagina2.png', { type: 'image/png' });
    const img3 = new File(['p3'], 'pagina3.png', { type: 'image/png' });
    const pdf = new File(['%PDF'], 'livro.pdf', { type: 'application/pdf' });
    const inputImage = fixture.nativeElement.querySelector('#input-image') as HTMLInputElement;
    const dropLote = new Event('drop', { cancelable: true }) as DragEvent;
    const dropPdf = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropLote, 'dataTransfer', { value: { files: [img1, img2] } });
    Object.defineProperty(dropPdf, 'dataTransfer', { value: { files: [pdf] } });
    let liberarPrimeira!: (texto: string) => void;
    ocrMock.extrairTexto
      .mockImplementationOnce(
        (_blob: Blob, aoProgredir?: (msg: string) => void) =>
          new Promise<string>((resolve) => {
            aoProgredir?.('Lendo imagem…');
            liberarPrimeira = resolve;
          })
      )
      .mockImplementationOnce(async (_blob: Blob, aoProgredir?: (msg: string) => void) => {
        aoProgredir?.('Lendo imagem…');
        return 'Segunda página.';
      })
      .mockImplementationOnce(async (_blob: Blob, aoProgredir?: (msg: string) => void) => {
        aoProgredir?.('Lendo imagem…');
        return 'Terceira página.';
      });

    document.dispatchEvent(dropLote);
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() => {
      if (!liberarPrimeira) throw new Error('Aguardando início da 1ª imagem');
    });
    document.dispatchEvent(dropPdf);
    Object.defineProperty(inputImage, 'files', { configurable: true, value: [img3] });
    inputImage.dispatchEvent(new Event('change'));
    confirmarRecorteAberto(fixture);
    liberarPrimeira('Primeira página.');
    await vi.waitFor(() => {
      const concluiu = statusMock.mostrar.mock.calls.some(
        ([msg]) => msg === 'Texto extraído de 3 imagens'
      );
      if (!concluiu) throw new Error('Aguardando conclusão da fila');
    });

    expect(statusMock.mostrar).toHaveBeenCalledWith('Imagem 1/2 • Lendo imagem…');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Aguarde a leitura atual terminar…', 2500);
    expect(statusMock.mostrar).toHaveBeenCalledWith('Imagem 2/3 • Lendo imagem…');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Imagem 3/3 • Lendo imagem…');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Texto extraído de 3 imagens', 2500);
    expect(storageMock.salvarTexto).toHaveBeenLastCalledWith(
      'Primeira página.\n\nSegunda página.\n\nTerceira página.'
    );
  });

  it('deve ignorar confirmação vazia do cropper sem disparar OCR', () => {
    const { fixture, ocrMock } = criarSetupApp();
    const img1 = new File(['p1'], 'pagina1.png', { type: 'image/png' });
    const dropEvento = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropEvento, 'dataTransfer', { value: { files: [img1] } });
    document.dispatchEvent(dropEvento);
    fixture.detectChanges();
    const cropper = fixture.debugElement.query(By.directive(ImageCropperComponent))
      .componentInstance as ImageCropperComponent;

    cropper.confirmado.emit([]);
    fixture.detectChanges();

    expect(ocrMock.extrairTexto).not.toHaveBeenCalled();
  });

  it('deve continuar a fila quando uma imagem falha e informar resumo parcial com erro', async () => {
    const { fixture, ocrMock, statusMock, storageMock } = criarSetupApp();
    const img1 = new File(['p1'], 'pagina1.png', { type: 'image/png' });
    const img2 = new File(['p2'], 'pagina2.png', { type: 'image/png' });
    const dropLote = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropLote, 'dataTransfer', { value: { files: [img1, img2] } });
    ocrMock.extrairTexto
      .mockRejectedValueOnce(new Error('Falha na 1'))
      .mockResolvedValueOnce('Texto da 2.');

    document.dispatchEvent(dropLote);
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() => {
      if (ocrMock.extrairTexto.mock.calls.length < 2) throw new Error('Aguardando lote');
    });

    expect(storageMock.salvarTexto).toHaveBeenCalledWith('Texto da 2.');
    expect(statusMock.mostrar).toHaveBeenCalledWith(
      'Texto extraído de 1/2 imagens (1 com erro)',
      3500
    );
  });

  it('deve informar resumo parcial quando parte do lote não possui texto', async () => {
    const { fixture, ocrMock, statusMock } = criarSetupApp();
    const img1 = new File(['p1'], 'pagina1.png', { type: 'image/png' });
    const img2 = new File(['p2'], 'pagina2.png', { type: 'image/png' });
    const dropLote = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropLote, 'dataTransfer', { value: { files: [img1, img2] } });
    ocrMock.extrairTexto.mockResolvedValueOnce('').mockResolvedValueOnce('Só esta tinha texto.');

    document.dispatchEvent(dropLote);
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() => {
      if (ocrMock.extrairTexto.mock.calls.length < 2) throw new Error('Aguardando lote');
    });

    expect(statusMock.mostrar).toHaveBeenCalledWith('Texto extraído de 1/2 imagens', 2500);
  });

  it('deve informar erro geral quando todas as imagens do lote falham', async () => {
    const { fixture, ocrMock, statusMock } = criarSetupApp();
    const img1 = new File(['p1'], 'pagina1.png', { type: 'image/png' });
    const img2 = new File(['p2'], 'pagina2.png', { type: 'image/png' });
    const dropLote = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropLote, 'dataTransfer', { value: { files: [img1, img2] } });
    ocrMock.extrairTexto
      .mockRejectedValueOnce(new Error('Erro A'))
      .mockRejectedValueOnce(new Error('Erro B'));

    document.dispatchEvent(dropLote);
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() => {
      if (ocrMock.extrairTexto.mock.calls.length < 2) throw new Error('Aguardando lote');
    });

    expect(statusMock.mostrar).toHaveBeenCalledWith('Não foi possível ler as imagens', 3500);
  });

  it('deve informar ausência de texto quando nenhuma imagem do lote retorna conteúdo', async () => {
    const { fixture, ocrMock, statusMock } = criarSetupApp();
    const img1 = new File(['p1'], 'pagina1.png', { type: 'image/png' });
    const img2 = new File(['p2'], 'pagina2.png', { type: 'image/png' });
    const dropLote = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropLote, 'dataTransfer', { value: { files: [img1, img2] } });
    ocrMock.extrairTexto.mockResolvedValueOnce('').mockResolvedValueOnce('   ');

    document.dispatchEvent(dropLote);
    confirmarRecorteAberto(fixture);
    await vi.waitFor(() => {
      if (ocrMock.extrairTexto.mock.calls.length < 2) throw new Error('Aguardando lote');
    });

    expect(statusMock.mostrar).toHaveBeenCalledWith('Nenhum texto encontrado nas imagens', 2500);
  });

  it('deve importar arquivo .txt por arrastar tratando hifenizações e exibindo status', async () => {
    const { statusMock, storageMock } = criarSetupApp();
    const arquivoTxt = new File(['Primeira pa-\nlavra do arquivo.'], 'livro.txt', {
      type: 'text/plain'
    });
    const dropTxt = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropTxt, 'dataTransfer', { value: { files: [arquivoTxt] } });

    document.dispatchEvent(dropTxt);
    await vi.waitFor(() => {
      const concluiu = statusMock.mostrar.mock.calls.some(
        ([msg]) => msg === 'Texto importado do arquivo'
      );
      if (!concluiu) throw new Error('Aguardando importação do arquivo');
    });

    expect(storageMock.salvarTexto).toHaveBeenCalledWith('Primeira palavra do arquivo.');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Texto importado do arquivo', 2000);
  });

  it('deve importar múltiplos arquivos .md e .txt pelo seletor limpando sintaxe Markdown', async () => {
    const { fixture, statusMock, storageMock } = criarSetupApp();
    const inputImage = fixture.nativeElement.querySelector('#input-image') as HTMLInputElement;
    const arquivoMd = new File(['# Capítulo 1\nTexto em **negrito** com [link](https://a.com).'], 'cap1.md', {
      type: 'text/markdown'
    });
    const arquivoTxt = new File(['Segundo texto.'], 'cap2.txt', { type: 'text/plain' });

    Object.defineProperty(inputImage, 'files', {
      configurable: true,
      value: [arquivoMd, arquivoTxt]
    });
    inputImage.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      const concluiu = statusMock.mostrar.mock.calls.some(
        ([msg]) => msg === 'Texto importado de 2 arquivos'
      );
      if (!concluiu) throw new Error('Aguardando importação múltipla');
    });

    expect(storageMock.salvarTexto).toHaveBeenCalledWith(
      'Capítulo 1\n\nTexto em negrito com link.\n\nSegundo texto.'
    );
    expect(statusMock.mostrar).toHaveBeenCalledWith('Texto importado de 2 arquivos', 2000);
  });

  it('deve avisar quando o arquivo de texto importado estiver vazio', async () => {
    const { statusMock, storageMock } = criarSetupApp();
    const arquivoVazio = new File(['   \n\t  '], 'vazio.txt', { type: 'text/plain' });
    const dropVazio = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropVazio, 'dataTransfer', { value: { files: [arquivoVazio] } });

    document.dispatchEvent(dropVazio);
    await vi.waitFor(() => {
      const avisou = statusMock.mostrar.mock.calls.some(([msg]) => msg === 'O arquivo está vazio');
      if (!avisou) throw new Error('Aguardando aviso de arquivo vazio');
    });

    expect(storageMock.salvarTexto).not.toHaveBeenCalled();
    expect(statusMock.mostrar).toHaveBeenCalledWith('O arquivo está vazio', 2500);
  });

  it('deve exibir erro amigável quando falhar a leitura do arquivo de texto', async () => {
    const { statusMock } = criarSetupApp();
    const arquivoComErro = Object.assign(new File(['x'], 'quebrado.txt', { type: 'text/plain' }), {
      text: vi.fn(async () => {
        throw new Error('Falha I/O');
      })
    });
    const dropErro = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropErro, 'dataTransfer', { value: { files: [arquivoComErro] } });

    document.dispatchEvent(dropErro);
    await vi.waitFor(() => {
      const avisou = statusMock.mostrar.mock.calls.some(
        ([msg]) => msg === 'Erro ao ler o arquivo.'
      );
      if (!avisou) throw new Error('Aguardando erro de leitura');
    });

    expect(statusMock.mostrar).toHaveBeenCalledWith('Erro ao ler o arquivo.', 3500);
  });

  it('deve abrir recorte ao receber imagem via Web Share Target sem carregar boas-vindas', async () => {
    const foto = new File(['img'], 'whatsapp.png', { type: 'image/png' });

    const { fixture, replaceStateMock, shareConsumerMock } = criarSetupApp({
      primeiraVisita: true,
      search: '?shared=1',
      compartilhado: { texto: '', arquivos: [foto] }
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      if (!fixture.debugElement.query(By.directive(ImageCropperComponent))) {
        throw new Error('Aguardando abertura do cropper');
      }
    });
    const cropper = fixture.debugElement.query(By.directive(ImageCropperComponent))
      .componentInstance as ImageCropperComponent;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;

    expect(replaceStateMock).toHaveBeenCalledWith(null, '', '/audile/');
    expect(shareConsumerMock).toHaveBeenCalledTimes(1);
    expect(cropper.imagens()).toEqual([foto]);
    expect(editorEl.textContent).toBe('');
  });

  it('deve inserir texto limpo no editor ao receber texto via Web Share Target', async () => {
    const { statusMock, storageMock, replaceStateMock } = criarSetupApp({
      primeiraVisita: true,
      search: '?shared=1',
      compartilhado: { texto: 'Trecho com pa-\nlavra compartilhada.', arquivos: [] }
    });

    await vi.waitFor(() => {
      const avisou = statusMock.mostrar.mock.calls.some(
        ([msg]) => msg === 'Texto recebido via Compartilhar'
      );
      if (!avisou) throw new Error('Aguardando texto compartilhado');
    });

    expect(replaceStateMock).toHaveBeenCalledWith(null, '', '/audile/');
    expect(storageMock.salvarTexto).toHaveBeenCalledWith('Trecho com palavra compartilhada.');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Texto recebido via Compartilhar', 2000);
  });

  it('deve ignorar compartilhamento ausente ou vazio sem alterar o editor', async () => {
    const setupNulo = criarSetupApp({
      search: '?shared=1',
      compartilhado: null
    });
    await vi.waitFor(() => {
      if (setupNulo.shareConsumerMock.mock.calls.length === 0) {
        throw new Error('Aguardando consumo nulo');
      }
    });
    TestBed.resetTestingModule();
    const setupVazio = criarSetupApp({
      search: '?shared=1',
      compartilhado: { texto: '   ', arquivos: [] }
    });
    await vi.waitFor(() => {
      if (setupVazio.shareConsumerMock.mock.calls.length === 0) {
        throw new Error('Aguardando consumo vazio');
      }
    });

    expect(setupNulo.storageMock.salvarTexto).not.toHaveBeenCalled();
    expect(setupVazio.storageMock.salvarTexto).not.toHaveBeenCalled();
    expect(setupVazio.statusMock.mostrar).not.toHaveBeenCalled();
  });

  it('deve avisar ao tentar compartilhar sem texto e copiar link comprimido quando houver texto curto', async () => {
    const writeText = vi.fn(async () => undefined);
    const { fixture, statusMock } = criarSetupApp({
      clipboard: { writeText }
    });
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;

    abrirMenu(fixture);
    (fixture.nativeElement.querySelector('#btn-share') as HTMLButtonElement).click();
    editorEl.textContent = 'Texto para mandar ao amigo.';
    editorEl.dispatchEvent(new Event('input'));
    abrirMenu(fixture);
    (fixture.nativeElement.querySelector('#btn-share') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      const copiou = statusMock.mostrar.mock.calls.some(
        ([msg]) => msg === 'Link copiado para compartilhar'
      );
      if (!copiou) throw new Error('Aguardando cópia do link');
    });

    expect(statusMock.mostrar).toHaveBeenCalledWith('Cole um texto antes de compartilhar', 2000);
    expect(writeText).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/diasgarcia\.github\.io\/audile\/#t=/)
    );
    expect(statusMock.mostrar).toHaveBeenCalledWith('Link copiado para compartilhar', 2500);
  });

  it('deve silenciar status quando o usuário cancelar o compartilhamento nativo', async () => {
    const shareCancelado = vi.fn(async () => {
      throw new DOMException('Cancelado', 'AbortError');
    });
    const { fixture, statusMock } = criarSetupApp({
      textoSalvo: 'Texto salvo.',
      share: shareCancelado
    });

    abrirMenu(fixture);
    (fixture.nativeElement.querySelector('#btn-share') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      if (shareCancelado.mock.calls.length === 0) throw new Error('Aguardando share');
    });

    expect(statusMock.mostrar).not.toHaveBeenCalled();
  });

  it('deve abrir apenas o texto recebido por link #t= substituindo texto anterior e preservar texto se o link for inválido', async () => {
    const link = await criarLinkCompartilhavel(
      'Trecho recebido por link.',
      'https://diasgarcia.github.io/audile/'
    );
    const hashValido = link!.slice(link!.indexOf('#'));

    const setupValido = criarSetupApp({
      textoSalvo: 'Texto antigo no editor.',
      hash: hashValido
    });
    await vi.waitFor(() => {
      const recebeu = setupValido.statusMock.mostrar.mock.calls.some(
        ([msg]) => msg === 'Texto recebido via link'
      );
      if (!recebeu) throw new Error('Aguardando decodificação do link');
    });
    const textoNoEditorValido = (
      setupValido.fixture.nativeElement.querySelector('#editor') as HTMLDivElement
    ).textContent;

    TestBed.resetTestingModule();
    const setupInvalido = criarSetupApp({
      textoSalvo: 'Texto antigo preservado.',
      hash: '#t=%%%invalido%%%'
    });
    await vi.waitFor(() => {
      const avisou = setupInvalido.statusMock.mostrar.mock.calls.some(
        ([msg]) => msg === 'Link compartilhado inválido'
      );
      if (!avisou) throw new Error('Aguardando aviso de link inválido');
    });
    const textoNoEditorInvalido = (
      setupInvalido.fixture.nativeElement.querySelector('#editor') as HTMLDivElement
    ).textContent;

    expect(setupValido.replaceStateMock).toHaveBeenCalledWith(null, '', '/audile/');
    expect(textoNoEditorValido).toBe('Trecho recebido por link.');
    expect(setupValido.storageMock.salvarTexto).toHaveBeenCalledWith('Trecho recebido por link.');
    expect(setupValido.statusMock.mostrar).toHaveBeenCalledWith('Texto recebido via link', 2000);
    expect(textoNoEditorInvalido).toBe('Texto antigo preservado.');
    expect(setupInvalido.statusMock.mostrar).toHaveBeenCalledWith(
      'Link compartilhado inválido',
      2500
    );
  });

  it('deve reagir a hashchange na mesma aba substituindo o texto e ignorando outros hashes', async () => {
    const link = await criarLinkCompartilhavel(
      'Texto colado na mesma aba.',
      'https://diasgarcia.github.io/audile/'
    );
    const hashValido = link!.slice(link!.indexOf('#'));
    const { fixture, winMock, speechMock, statusMock, storageMock } = criarSetupApp({
      textoSalvo: 'Texto anterior.'
    });

    (winMock.location as { hash: string }).hash = '#outra-ancora';
    window.dispatchEvent(new Event('hashchange'));
    (winMock.location as { hash: string }).hash = hashValido;
    window.dispatchEvent(new Event('popstate'));
    await vi.waitFor(() => {
      const recebeu = statusMock.mostrar.mock.calls.some(
        ([msg]) => msg === 'Texto recebido via link'
      );
      if (!recebeu) throw new Error('Aguardando hashchange');
    });
    const textoNoEditor = (
      fixture.nativeElement.querySelector('#editor') as HTMLDivElement
    ).textContent;

    expect(speechMock.parar).toHaveBeenCalledTimes(1);
    expect(textoNoEditor).toBe('Texto colado na mesma aba.');
    expect(storageMock.salvarTexto).toHaveBeenCalledWith('Texto colado na mesma aba.');
  });

  it('deve traduzir o texto do editor, atualizar idioma de leitura quando mudar e tratar texto vazio ou erros', async () => {
    const setupVazio = criarSetupApp({ textoSalvo: '' });
    abrirMenu(setupVazio.fixture);
    (setupVazio.fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement).click();
    setupVazio.fixture.detectChanges();
    (setupVazio.fixture.nativeElement.querySelector('#btn-translate') as HTMLButtonElement).click();
    setupVazio.fixture.detectChanges();
    (setupVazio.fixture.nativeElement.querySelector('#btn-translate-run') as HTMLButtonElement).click();
    await Promise.resolve();
    expect(setupVazio.statusMock.mostrar).toHaveBeenCalledWith(
      'Cole um texto antes de traduzir',
      2000
    );

    TestBed.resetTestingModule();
    const { fixture, speechMock, storageMock, statusMock, translationMock, winMock } =
      criarSetupApp({ textoSalvo: 'Hello world.', idiomaSalvo: 'pt-BR' });

    abrirMenu(fixture);
    (fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-translate') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-translate-run') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      if (!statusMock.mostrar.mock.calls.some(([msg]) => msg === 'Traduzido para Português')) {
        throw new Error('Aguardando tradução');
      }
    });

    // Traduzindo para outro idioma (en-US) deve trocar idioma do leitor
    abrirMenu(fixture);
    (fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-translate') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-translate-from') as HTMLButtonElement).click();
    fixture.detectChanges();
    const origens = Array.from(
      fixture.nativeElement.querySelectorAll('.translate-lang-item')
    ) as HTMLButtonElement[];
    origens.find((el) => el.getAttribute('data-name') === 'Português')!.click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-translate-to') as HTMLButtonElement).click();
    fixture.detectChanges();
    const destinos = Array.from(
      fixture.nativeElement.querySelectorAll('.translate-lang-item')
    ) as HTMLButtonElement[];
    destinos.find((el) => el.getAttribute('data-name') === 'English')!.click();
    fixture.detectChanges();
    translationMock.traduzir.mockResolvedValueOnce('Translated text.');
    (fixture.nativeElement.querySelector('#btn-translate-run') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      if (!statusMock.mostrar.mock.calls.some(([msg]) => msg === 'Traduzido para English')) {
        throw new Error('Aguardando tradução para inglês');
      }
    });

    // Erros com mensagem e sem mensagem
    translationMock.traduzir.mockRejectedValueOnce(new Error('Falha de rede'));
    await (fixture.componentInstance as unknown as {
      aoTraduzirTexto: (p: { origem: string; destino: ReadingLanguageCode }) => Promise<void>;
    }).aoTraduzirTexto({ origem: 'en', destino: 'pt-BR' });

    translationMock.traduzir.mockRejectedValueOnce('erro-desconhecido');
    await (fixture.componentInstance as unknown as {
      aoTraduzirTexto: (p: { origem: string; destino: ReadingLanguageCode }) => Promise<void>;
    }).aoTraduzirTexto({ origem: 'en', destino: 'pt-BR' });

    expect(speechMock.parar).toHaveBeenCalled();
    expect(translationMock.traduzir).toHaveBeenNthCalledWith(
      1,
      'Hello world.',
      'en',
      'pt-BR',
      expect.any(Function)
    );
    expect(storageMock.salvarIdioma).toHaveBeenCalledWith('en-US');
    expect(winMock.document.documentElement.lang).toBe('en-US');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Traduzindo…');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Falha de rede', 3500);
    expect(statusMock.mostrar).toHaveBeenCalledWith('Erro ao traduzir o texto.', 3500);
  });

  it('deve exibir link discreto do repositório GitHub com aria-hidden e sem texto no DOM', () => {
    // Arrange
    const { fixture } = criarSetupApp();

    // Act
    const link = fixture.nativeElement.querySelector('#repo-link') as HTMLAnchorElement;

    // Assert
    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toBe('https://github.com/diasgarcia/audile');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('aria-hidden')).toBe('true');
    expect(link.textContent?.trim()).toBe('');
    expect(link.querySelector('svg')).not.toBeNull();
  });

  it('deve alternar entre modo rolagem e páginas, persistir layout, exibir página nas estatísticas e navegar por PageDown/PageUp', () => {
    // Arrange
    const { fixture, storageMock, statusMock } = criarSetupApp({
      textoSalvo: 'Primeiro parágrafo de exemplo para teste de paginação.'
    });
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const viewportEl = fixture.nativeElement.querySelector('.page-viewport') as HTMLDivElement;
    Object.defineProperty(editorEl, 'clientWidth', { configurable: true, value: 600 });
    Object.defineProperty(editorEl, 'scrollWidth', { configurable: true, value: 1800 });
    Object.defineProperty(viewportEl, 'clientWidth', { configurable: true, value: 1000 });

    // Act — abre preferências e alterna para modo páginas (1 página em foco)
    (fixture.nativeElement.querySelector('#btn-more') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-layout') as HTMLButtonElement).click();
    fixture.detectChanges();

    const statsPaginado = (fixture.nativeElement.querySelector('#stats') as HTMLElement).textContent;

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', cancelable: true }));
    fixture.detectChanges();
    const statsPagina2 = (fixture.nativeElement.querySelector('#stats') as HTMLElement).textContent;

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', cancelable: true }));
    fixture.detectChanges();

    // Em tela 1080p (2 páginas em foco): 1ª fica no centro (pos 0) e PageDown avança para Págs. 1–2/3
    Object.defineProperty(viewportEl, 'clientWidth', { configurable: true, value: 1920 });
    (fixture.nativeElement.querySelector('#btn-font') as HTMLButtonElement).click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', cancelable: true }));
    fixture.detectChanges();
    const statsDuasPaginas = (fixture.nativeElement.querySelector('#stats') as HTMLElement)
      .textContent;

    // Volta para modo rolagem
    (fixture.nativeElement.querySelector('#btn-layout') as HTMLButtonElement).click();
    fixture.detectChanges();
    const statsRolagem = (fixture.nativeElement.querySelector('#stats') as HTMLElement).textContent;

    // Assert
    expect(storageMock.salvarLayout).toHaveBeenNthCalledWith(1, 'paged');
    expect(storageMock.salvarLayout).toHaveBeenNthCalledWith(2, 'scroll');
    expect(statusMock.mostrar).toHaveBeenCalledWith('Modo páginas', 1800);
    expect(statusMock.mostrar).toHaveBeenCalledWith('Modo rolagem', 1800);
    expect(statsPaginado).toContain('Pág. 1/3 • ');
    expect(statsPagina2).toContain('Pág. 2/3 • ');
    expect(statsDuasPaginas).toContain('Págs. 1–2/3 • ');
    expect(statsRolagem).not.toContain('Pág');
  });

  it('deve persistir posição por frase, retomar ao reproduzir, ignorar clique solto, priorizar seleção e zerar ao concluir ou encurtar texto', () => {
    // Arrange
    const texto = 'Primeira frase completa. Segunda frase completa. Terceira frase.';
    const {
      fixture,
      storageMock,
      speechMock,
      statusMock,
      estadoSignal,
      fraseAtualSignal,
      leiturasConcluidasSignal
    } = criarSetupApp({
      textoSalvo: texto,
      posicaoSalva: 25
    });
    const playBtn = fixture.nativeElement.querySelector('#btn-play') as HTMLButtonElement;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    document.body.appendChild(fixture.nativeElement);

    try {
      // Act — clique solto (cursor colapsado) NÃO cancela retomada salva
      const textNode = editorEl.firstChild!;
      const colapsado = document.createRange();
      colapsado.setStart(textNode, 3);
      colapsado.collapse(true);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(colapsado);

      playBtn.click();
      fixture.detectChanges();

      expect(speechMock.iniciar).toHaveBeenLastCalledWith(texto, expect.any(Function), 25);
      expect(statusMock.mostrar).toHaveBeenCalledWith('Retomando de onde parou', 2000);

      // Act — Espaço pausa e retoma durante a fala (ignorando repeat)
      const espacoRepetido = new KeyboardEvent('keydown', {
        key: ' ',
        repeat: true,
        cancelable: true
      });
      document.dispatchEvent(espacoRepetido);
      expect(espacoRepetido.defaultPrevented).toBe(true);
      expect(speechMock.pausarOuRetomar).not.toHaveBeenCalled();

      const espacoPausa = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
      document.dispatchEvent(espacoPausa);
      fixture.detectChanges();
      expect(espacoPausa.defaultPrevented).toBe(true);
      expect(speechMock.pausarOuRetomar).toHaveBeenCalledTimes(1);
      expect(estadoSignal()).toBe('paused');

      document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', cancelable: true }));
      fixture.detectChanges();
      expect(estadoSignal()).toBe('playing');

      // Act — avança frase na fala: salva novo offset no storage
      fraseAtualSignal.set({ texto: 'Terceira frase.', inicio: 49, fim: 64 });
      fixture.detectChanges();
      expect(storageMock.salvarPosicao).toHaveBeenCalledWith(49);

      // Act — 1º Esc para a fala mantendo texto e posição; 2º Esc limpa posição e volta ao início sem apagar texto
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fraseAtualSignal.set(null);
      fixture.detectChanges();
      expect(estadoSignal()).toBe('idle');
      expect(editorEl.textContent).toBe(texto);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(storageMock.salvarPosicao).toHaveBeenLastCalledWith(0);
      expect(statusMock.mostrar).toHaveBeenCalledWith('Posição de leitura reiniciada', 1800);
      expect(editorEl.textContent).toBe(texto);

      // Act — conclui leitura naturalmente: zera posição salva
      fraseAtualSignal.set({ texto: 'Terceira frase.', inicio: 49, fim: 64 });
      fixture.detectChanges();
      estadoSignal.set('idle');
      fraseAtualSignal.set(null);
      leiturasConcluidasSignal.set(1);
      fixture.detectChanges();
      expect(storageMock.salvarPosicao).toHaveBeenLastCalledWith(0);

      // Act — nova frase salva offset e usuário SELECIONA texto no início: seleção tem prioridade
      fraseAtualSignal.set({ texto: 'Segunda frase completa.', inicio: 25, fim: 48 });
      fixture.detectChanges();
      fraseAtualSignal.set(null);
      fixture.detectChanges();

      const selecao = document.createRange();
      selecao.setStart(textNode, 0);
      selecao.setEnd(textNode, 8);
      sel.removeAllRanges();
      sel.addRange(selecao);

      playBtn.click();
      fixture.detectChanges();
      expect(speechMock.iniciar).toHaveBeenLastCalledWith(texto, expect.any(Function), 0);

      // Act — encurtar texto para menos que a posição salva ou apagar tudo invalida audile:posicao
      sel.removeAllRanges();
      estadoSignal.set('idle');
      fraseAtualSignal.set({ texto: 'Terceira frase.', inicio: 49, fim: 64 });
      fixture.detectChanges();
      fraseAtualSignal.set(null);
      editorEl.textContent = 'Curto.';
      editorEl.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(storageMock.salvarPosicao).toHaveBeenLastCalledWith(0);

      // Também invalida quando texto vira apenas espaços
      fraseAtualSignal.set({ texto: 'x', inicio: 2, fim: 3 });
      fixture.detectChanges();
      fraseAtualSignal.set(null);
      editorEl.textContent = '   ';
      editorEl.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(storageMock.salvarPosicao).toHaveBeenLastCalledWith(0);
    } finally {
      window.getSelection()?.removeAllRanges();
      fixture.nativeElement.remove();
    }
  });

  it('deve limpar posição salva inválida ao carregar texto menor que o offset salvo e ignorar marcador fora de segmento', () => {
    // Arrange & Act — offset além do texto é descartado
    const { storageMock, speechMock, fixture } = criarSetupApp({
      textoSalvo: 'Texto curto.',
      posicaoSalva: 500
    });

    (fixture.nativeElement.querySelector('#btn-play') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(storageMock.salvarPosicao).toHaveBeenCalledWith(0);
    expect(speechMock.iniciar).toHaveBeenCalledWith('Texto curto.', expect.any(Function), 0);

    // Arrange & Act — offset em espaços finais (sem segmento correspondente) não gera marcador
    TestBed.resetTestingModule();
    const setupEspacos = criarSetupApp({
      textoSalvo: 'Curto.     ',
      posicaoSalva: 8
    });
    expect(setupEspacos.storageMock.carregarPosicao).toHaveBeenCalled();
    expect(setupEspacos.winMock.document.title).toBe('Audile | Curto.');

    // Título volta para Audile quando o texto é limpo
    const editorEspacos = setupEspacos.fixture.nativeElement.querySelector(
      '#editor'
    ) as HTMLDivElement;
    editorEspacos.textContent = '';
    editorEspacos.dispatchEvent(new Event('input'));
    setupEspacos.fixture.detectChanges();
    expect(setupEspacos.winMock.document.title).toBe('Audile');
  });
});
