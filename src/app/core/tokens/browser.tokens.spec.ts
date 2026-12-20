import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { OnnxRuntimeApi } from '../models/reading.model';
import {
  calcularSha256Hex,
  ORT_WASM_CDN_PATH,
  PADDLE_ASSET_SHA256,
  PADDLE_DET_MODEL_URL,
  PADDLE_DICT_URL,
  PADDLE_MODEL_REVISION,
  PADDLE_OCR_CACHE_NAME,
  PADDLE_REC_MODEL_URL
} from '../utils/paddle-ocr/paddle-ocr.util';
import {
  buscarAssetOcrComCache,
  criarWorkerOcrPadrao,
  criarWorkerTraducaoPadrao,
  IMAGE_PREPROCESSOR_TOKEN,
  importarOnnxRuntime,
  LOCAL_STORAGE_TOKEN,
  MEDIA_SESSION_TOKEN,
  obterLocalStoragePadrao,
  obterMediaSessionPadrao,
  obterSpeechSynthesisPadrao,
  obterWakeLockPadrao,
  OCR_ASSET_FETCHER_TOKEN,
  OCR_IDLE_TIMEOUT_DEFAULT_MS,
  OCR_IDLE_TIMEOUT_MS,
  OCR_WORKER_FACTORY_TOKEN,
  ONNX_RUNTIME_LOADER_TOKEN,
  PDF_JS_LOADER_TOKEN,
  resolverModuloOnnxRuntime,
  SHARE_TARGET_CONSUMER_TOKEN,
  SPEECH_SYNTHESIS_TOKEN,
  TRANSLATION_ASSET_FETCHER_TOKEN,
  TRANSLATION_WORKER_FACTORY_TOKEN,
  WAKE_LOCK_TOKEN,
  WINDOW_TOKEN
} from './browser.tokens';

function criarOrtMock(): OnnxRuntimeApi {
  return {
    env: { wasm: {} },
    InferenceSession: { create: vi.fn() },
    Tensor: vi.fn() as unknown as OnnxRuntimeApi['Tensor']
  };
}

describe('browser.tokens', () => {
  it('deve fornecer tokens padrão configurados corretamente no TestBed', () => {
    TestBed.configureTestingModule({});

    const win = TestBed.inject(WINDOW_TOKEN);
    const storage = TestBed.inject(LOCAL_STORAGE_TOKEN);
    const synth = TestBed.inject(SPEECH_SYNTHESIS_TOKEN);
    const wakeLock = TestBed.inject(WAKE_LOCK_TOKEN);
    const mediaSession = TestBed.inject(MEDIA_SESSION_TOKEN);
    const loader = TestBed.inject(ONNX_RUNTIME_LOADER_TOKEN);
    const fetcher = TestBed.inject(OCR_ASSET_FETCHER_TOKEN);
    const workerFactory = TestBed.inject(OCR_WORKER_FACTORY_TOKEN);
    const timeout = TestBed.inject(OCR_IDLE_TIMEOUT_MS);
    const preprocessor = TestBed.inject(IMAGE_PREPROCESSOR_TOKEN);
    const pdfLoader = TestBed.inject(PDF_JS_LOADER_TOKEN);
    const shareConsumer = TestBed.inject(SHARE_TARGET_CONSUMER_TOKEN);

    expect(win).toBe(window);
    expect(storage).toBe(window.localStorage);
    expect(synth).toBeNull();
    expect(wakeLock).toBeNull();
    expect(mediaSession).toBeNull();
    expect(loader).toBe(importarOnnxRuntime);
    expect(typeof fetcher).toBe('function');
    expect(workerFactory()).toBeNull();
    expect(timeout).toBe(OCR_IDLE_TIMEOUT_DEFAULT_MS);
    expect(typeof preprocessor).toBe('function');
    expect(typeof pdfLoader).toBe('function');
    expect(typeof shareConsumer).toBe('function');
  });

  it('deve tratar acesso bloqueado ao localStorage e presença/ausência de speechSynthesis', () => {
    const fakeWinSemStorage = {
      get localStorage(): Storage {
        throw new Error('Blocked');
      }
    } as unknown as Window;
    const fakeSynth = {} as SpeechSynthesis;
    const fakeWakeLock = { request: vi.fn() };
    const fakeMediaSession = {
      metadata: null,
      playbackState: 'none',
      setActionHandler: vi.fn()
    };
    const fakeWinComSynth = {
      speechSynthesis: fakeSynth,
      navigator: { wakeLock: fakeWakeLock, mediaSession: fakeMediaSession }
    } as unknown as Window;
    const fakeWinSemApis = { navigator: {} } as unknown as Window;

    const storageBloqueado = obterLocalStoragePadrao(fakeWinSemStorage);
    const synthPresente = obterSpeechSynthesisPadrao(fakeWinComSynth);
    const synthAusente = obterSpeechSynthesisPadrao(fakeWinSemApis);
    const wakeLockPresente = obterWakeLockPadrao(fakeWinComSynth);
    const wakeLockAusente = obterWakeLockPadrao(fakeWinSemApis);
    const mediaPresente = obterMediaSessionPadrao(fakeWinComSynth);
    const mediaAusente = obterMediaSessionPadrao(fakeWinSemApis);

    expect(storageBloqueado).toBeNull();
    expect(synthPresente).toBe(fakeSynth);
    expect(synthAusente).toBeNull();
    expect(wakeLockPresente).toBe(fakeWakeLock);
    expect(wakeLockAusente).toBeNull();
    expect(mediaPresente).toBe(fakeMediaSession);
    expect(mediaAusente).toBeNull();
  });

  it('deve carregar módulo onnxruntime-web/wasm sob demanda e repassar invocação dos tokens', async () => {
    TestBed.configureTestingModule({});
    const loader = TestBed.inject(ONNX_RUNTIME_LOADER_TOKEN);
    const fetcher = TestBed.inject(OCR_ASSET_FETCHER_TOKEN);
    const preprocessor = TestBed.inject(IMAGE_PREPROCESSOR_TOKEN);
    const pdfLoader = TestBed.inject(PDF_JS_LOADER_TOKEN);
    const shareConsumer = TestBed.inject(SHARE_TARGET_CONSUMER_TOKEN);
    const translationWorkerFactory = TestBed.inject(TRANSLATION_WORKER_FACTORY_TOKEN);
    const translationFetcher = TestBed.inject(TRANSLATION_ASSET_FETCHER_TOKEN);
    const createBitmapOriginal = window.createImageBitmap;
    const fetchOriginal = globalThis.fetch;

    window.createImageBitmap = vi.fn(async () => ({
      width: 0,
      height: 0,
      close: vi.fn()
    })) as unknown as typeof window.createImageBitmap;
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      clone: () => ({}) as Response,
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer
    })) as unknown as typeof fetch;

    try {
      const ort = await loader();
      const pdfjs = await pdfLoader();
      const buffer = await fetcher('https://example.com/model.onnx');
      const bufferTraducao = await translationFetcher('https://example.com/model.bin');
      const workerTraducao = translationWorkerFactory();
      const compartilhado = await shareConsumer();

      expect(typeof ort.InferenceSession.create).toBe('function');
      expect(typeof ort.Tensor).toBe('function');
      expect(ort.env.wasm.wasmPaths).toBe(ORT_WASM_CDN_PATH);
      expect(ort.env.wasm.numThreads).toBe(1);
      expect(typeof pdfjs.getDocument).toBe('function');
      expect(pdfjs.GlobalWorkerOptions.workerSrc).toMatch(/assets\/pdf\.worker\.min\.mjs$/);
      expect(new Uint8Array(buffer)).toEqual(new Uint8Array([1, 2, 3]));
      expect(new Uint8Array(bufferTraducao)).toEqual(new Uint8Array([1, 2, 3]));
      expect(workerTraducao).toBeNull();
      expect(compartilhado).toBeNull();
      await expect(preprocessor(new Blob(['x']))).rejects.toThrow('Dimensões inválidas da imagem.');
    } finally {
      window.createImageBitmap = createBitmapOriginal;
      globalThis.fetch = fetchOriginal;
    }
  });

  it('deve resolver exportação nomeada ou default do onnxruntime e rejeitar módulo inválido', () => {
    const apiNomeada = criarOrtMock();
    const apiDefault = criarOrtMock();

    expect(resolverModuloOnnxRuntime(apiNomeada)).toBe(apiNomeada);
    expect(resolverModuloOnnxRuntime({ default: apiDefault })).toBe(apiDefault);
    expect(() => resolverModuloOnnxRuntime({})).toThrow(
      'Não foi possível inicializar o motor de OCR.'
    );
  });

  it('deve criar Worker de OCR quando suportado e retornar null quando indisponível', () => {
    const instancias: { url: URL; opcoes: WorkerOptions }[] = [];
    class WorkerMock {
      onmessage = null;
      onerror = null;
      postMessage = vi.fn();
      terminate = vi.fn();

      constructor(url: URL, opcoes: WorkerOptions) {
        instancias.push({ url, opcoes });
      }
    }
    const workerGlobalOriginal = globalThis.Worker;
    (globalThis as { Worker?: typeof Worker }).Worker = WorkerMock as unknown as typeof Worker;

    try {
      const criado = criarWorkerOcrPadrao();
      const criadoTraducao = criarWorkerTraducaoPadrao('https://audile.example/');
      (globalThis as { Worker?: typeof Worker }).Worker = undefined;
      const semSuporte = criarWorkerOcrPadrao();
      const semSuporteTraducao = criarWorkerTraducaoPadrao('https://audile.example/');

      expect(criado).toBeInstanceOf(WorkerMock);
      expect(instancias[0]?.opcoes).toEqual({ type: 'module' });
      expect(criadoTraducao).toBeInstanceOf(WorkerMock);
      expect(instancias[1]?.url.href).toBe(
        'https://audile.example/assets/bergamot/translator-worker.js'
      );
      expect(semSuporte).toBeNull();
      expect(semSuporteTraducao).toBeNull();
    } finally {
      (globalThis as { Worker?: typeof Worker }).Worker = workerGlobalOriginal;
    }
  });

  it('deve buscar assets de OCR usando Cache API com fallback seguro para rede e erros', async () => {
    const bytesCache = new Uint8Array([9, 8, 7]).buffer;
    const bytesRede = new Uint8Array([4, 5, 6]).buffer;

    const matchSpy = vi.fn(async () => ({ arrayBuffer: async () => bytesCache }) as Response);
    const putSpy = vi.fn(async () => undefined);
    const cacheMock = { match: matchSpy, put: putSpy } as unknown as Cache;
    const cacheStorageMock = { open: vi.fn(async () => cacheMock) } as unknown as CacheStorage;
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      clone: () => ({ cloned: true }) as unknown as Response,
      arrayBuffer: async () => bytesRede
    })) as unknown as typeof fetch;

    // Cache hit com callback de progresso
    const progressoCache = vi.fn();
    const hit = await buscarAssetOcrComCache(
      'https://example.com/a.onnx',
      progressoCache,
      fetchMock,
      cacheStorageMock
    );
    expect(cacheStorageMock.open).toHaveBeenCalledWith(PADDLE_OCR_CACHE_NAME);
    expect(hit).toBe(bytesCache);
    expect(progressoCache).toHaveBeenCalledWith(3, 3);
    expect(fetchMock).not.toHaveBeenCalled();

    // Cache miss + armazenamento em cache + fallback arrayBuffer sem stream
    matchSpy.mockResolvedValueOnce(undefined as unknown as Response);
    const progressoSemStream = vi.fn();
    const miss = await buscarAssetOcrComCache(
      'https://example.com/b.onnx',
      progressoSemStream,
      fetchMock,
      cacheStorageMock
    );
    expect(miss).toBe(bytesRede);
    expect(progressoSemStream).toHaveBeenCalledWith(3, 3);
    expect(putSpy).toHaveBeenCalledTimes(1);

    // Cache miss + leitura em stream com Content-Length
    matchSpy.mockResolvedValueOnce(undefined as unknown as Response);
    const progressoStream = vi.fn();
    const chunks = [new Uint8Array([10, 20]), new Uint8Array([30, 40])];
    let chunkIdx = 0;
    const fetchStream = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: (h: string) => (h === 'content-length' ? '4' : null) },
      clone: () => ({ cloned: true }) as unknown as Response,
      body: {
        getReader: () => ({
          read: async () => {
            if (chunkIdx < chunks.length) {
              return { done: false, value: chunks[chunkIdx++]! };
            }
            return { done: true, value: undefined };
          }
        })
      }
    })) as unknown as typeof fetch;
    const viaStream = await buscarAssetOcrComCache(
      'https://example.com/stream.onnx',
      progressoStream,
      fetchStream,
      cacheStorageMock
    );
    expect(new Uint8Array(viaStream)).toEqual(new Uint8Array([10, 20, 30, 40]));
    expect(progressoStream).toHaveBeenNthCalledWith(1, 2, 4);
    expect(progressoStream).toHaveBeenNthCalledWith(2, 4, 4);

    // Cache miss + erro ao salvar no cache (não deve falhar)
    matchSpy.mockResolvedValueOnce(undefined as unknown as Response);
    putSpy.mockRejectedValueOnce(new Error('QuotaExceeded'));
    const missSemPut = await buscarAssetOcrComCache(
      'https://example.com/c.onnx',
      undefined,
      fetchMock,
      cacheStorageMock
    );
    expect(missSemPut).toBe(bytesRede);

    // Erro ao abrir Cache API (deve seguir para fetch)
    const cacheStorageComErro = {
      open: vi.fn(async () => {
        throw new Error('Cache indisponível');
      })
    } as unknown as CacheStorage;
    const fallback = await buscarAssetOcrComCache(
      'https://example.com/d.onnx',
      undefined,
      fetchMock,
      cacheStorageComErro
    );
    expect(fallback).toBe(bytesRede);

    // Sem Cache API e resposta HTTP de erro
    const fetchErro = vi.fn(async () => ({
      ok: false,
      status: 503
    })) as unknown as typeof fetch;
    await expect(
      buscarAssetOcrComCache('https://example.com/e.onnx', undefined, fetchErro, null)
    ).rejects.toThrow('Não foi possível baixar o modelo de OCR (HTTP 503).');

    // Global caches definido para cobrir branch do parâmetro padrão
    const cachesOriginal = (globalThis as { caches?: CacheStorage }).caches;
    (globalThis as { caches?: CacheStorage }).caches = cacheStorageMock;
    try {
      const viaGlobalCaches = await buscarAssetOcrComCache(
        'https://example.com/a.onnx',
        undefined,
        fetchMock
      );
      expect(viaGlobalCaches).toBe(bytesCache);
    } finally {
      (globalThis as { caches?: CacheStorage }).caches = cachesOriginal;
    }
  });

  it('deve fixar commit SHA nas URLs dos modelos PaddleOCR com tabela SHA-256 correspondente', () => {
    const urls = [PADDLE_DET_MODEL_URL, PADDLE_REC_MODEL_URL, PADDLE_DICT_URL];

    const contemCommitFixo = urls.every((url) => url.includes(`/resolve/${PADDLE_MODEL_REVISION}/`));
    const contemMain = urls.some((url) => url.includes('/resolve/main/'));
    const hashes = urls.map((url) => PADDLE_ASSET_SHA256[url]);

    expect(contemCommitFixo).toBe(true);
    expect(contemMain).toBe(false);
    expect(hashes.every((hash) => typeof hash === 'string' && hash.length === 64)).toBe(true);
  });

  it('deve validar SHA-256 ao baixar modelo conhecido e salvar no cache apenas quando o hash confere', async () => {
    const bytesValidos = new Uint8Array([1, 2, 3]).buffer;
    const hashEsperado = PADDLE_ASSET_SHA256[PADDLE_DICT_URL]!;
    const digestValido = Uint8Array.from(
      Array.from({ length: 32 }, (_, i) => Number.parseInt(hashEsperado.slice(i * 2, i * 2 + 2), 16))
    ).buffer;
    const subtleMock = {
      digest: vi.fn(async () => digestValido)
    } as unknown as SubtleCrypto;
    const putSpy = vi.fn(async () => undefined);
    const cacheMock = {
      match: vi.fn(async () => undefined),
      put: putSpy
    } as unknown as Cache;
    const cacheStorageMock = { open: vi.fn(async () => cacheMock) } as unknown as CacheStorage;
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      clone: () => ({ cloned: true }) as unknown as Response,
      arrayBuffer: async () => bytesValidos
    })) as unknown as typeof fetch;

    const resultado = await buscarAssetOcrComCache(
      PADDLE_DICT_URL,
      undefined,
      fetchMock,
      cacheStorageMock,
      subtleMock
    );

    expect(resultado).toBe(bytesValidos);
    expect(subtleMock.digest).toHaveBeenCalledWith('SHA-256', bytesValidos);
    expect(putSpy).toHaveBeenCalledTimes(1);
  });

  it('deve rejeitar download com SHA-256 divergente sem gravar na Cache API', async () => {
    const bytesAdulterados = new Uint8Array([9, 9, 9]).buffer;
    const subtleMock = {
      digest: vi.fn(async () => new Uint8Array(32).buffer)
    } as unknown as SubtleCrypto;
    const putSpy = vi.fn(async () => undefined);
    const cacheMock = {
      match: vi.fn(async () => undefined),
      put: putSpy
    } as unknown as Cache;
    const cacheStorageMock = { open: vi.fn(async () => cacheMock) } as unknown as CacheStorage;
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      clone: () => ({ cloned: true }) as unknown as Response,
      arrayBuffer: async () => bytesAdulterados
    })) as unknown as typeof fetch;

    const acao = buscarAssetOcrComCache(
      PADDLE_DET_MODEL_URL,
      undefined,
      fetchMock,
      cacheStorageMock,
      subtleMock
    );

    await expect(acao).rejects.toThrow('Falha na verificação de integridade do modelo de OCR.');
    expect(putSpy).not.toHaveBeenCalled();
  });

  it('deve aplicar fallback seguro quando crypto.subtle estiver indisponível', async () => {
    const bytesRede = new Uint8Array([7, 8, 9]).buffer;
    const putSpy = vi.fn(async () => undefined);
    const cacheMock = {
      match: vi.fn(async () => undefined),
      put: putSpy
    } as unknown as Cache;
    const cacheStorageMock = { open: vi.fn(async () => cacheMock) } as unknown as CacheStorage;
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      clone: () => ({ cloned: true }) as unknown as Response,
      arrayBuffer: async () => bytesRede
    })) as unknown as typeof fetch;
    const descriptorOriginal = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined });

    try {
      const hashSemSubtle = await calcularSha256Hex(bytesRede);
      const bufferSemSubtle = await buscarAssetOcrComCache(
        PADDLE_REC_MODEL_URL,
        undefined,
        fetchMock,
        cacheStorageMock
      );

      expect(hashSemSubtle).toBeNull();
      expect(bufferSemSubtle).toBe(bytesRede);
      expect(putSpy).toHaveBeenCalledTimes(1);
    } finally {
      if (descriptorOriginal) {
        Object.defineProperty(globalThis, 'crypto', descriptorOriginal);
      }
    }
  });
});
