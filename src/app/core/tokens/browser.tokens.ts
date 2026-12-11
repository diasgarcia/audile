import { InjectionToken } from '@angular/core';
import {
  ImagePreprocessor,
  OcrAssetFetcher,
  OcrAssetProgress,
  OnnxRuntimeApi,
  OnnxRuntimeLoader,
  WakeLockApi
} from '../models/reading.model';
import { preprocessarImagemParaOcr } from '../utils/image-preprocessor.util';
import { ORT_WASM_CDN_PATH, PADDLE_OCR_CACHE_NAME } from '../utils/paddle-ocr.util';

export const OCR_IDLE_TIMEOUT_DEFAULT_MS = 25 * 60 * 1000;

export interface ModuloOnnxRuntime {
  readonly env?: OnnxRuntimeApi['env'];
  readonly InferenceSession?: OnnxRuntimeApi['InferenceSession'];
  readonly Tensor?: OnnxRuntimeApi['Tensor'];
  readonly default?: OnnxRuntimeApi;
}

export function resolverModuloOnnxRuntime(modulo: ModuloOnnxRuntime): OnnxRuntimeApi {
  if (
    modulo.env &&
    modulo.InferenceSession &&
    typeof modulo.InferenceSession.create === 'function' &&
    typeof modulo.Tensor === 'function'
  ) {
    return modulo as OnnxRuntimeApi;
  }
  if (
    modulo.default &&
    modulo.default.env &&
    modulo.default.InferenceSession &&
    typeof modulo.default.InferenceSession.create === 'function' &&
    typeof modulo.default.Tensor === 'function'
  ) {
    return modulo.default;
  }
  throw new Error('Não foi possível inicializar o motor de OCR.');
}

export async function importarOnnxRuntime(): Promise<OnnxRuntimeApi> {
  const modulo = (await import('onnxruntime-web/wasm')) as unknown as ModuloOnnxRuntime;
  const ort = resolverModuloOnnxRuntime(modulo);
  ort.env.wasm.wasmPaths = ORT_WASM_CDN_PATH;
  ort.env.wasm.numThreads = 1;
  return ort;
}

export async function buscarAssetOcrComCache(
  url: string,
  aoProgredir?: OcrAssetProgress,
  fetchFn: typeof fetch = fetch,
  cacheStorage: CacheStorage | null = typeof caches !== 'undefined' ? caches : null
): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  if (cacheStorage) {
    try {
      cache = await cacheStorage.open(PADDLE_OCR_CACHE_NAME);
      const emCache = await cache.match(url);
      if (emCache) {
        const bufferCache = await emCache.arrayBuffer();
        aoProgredir?.(bufferCache.byteLength, bufferCache.byteLength);
        return bufferCache;
      }
    } catch {
      cache = null;
    }
  }

  const resposta = await fetchFn(url);
  if (!resposta.ok) {
    throw new Error(`Não foi possível baixar o modelo de OCR (HTTP ${resposta.status}).`);
  }

  if (cache) {
    try {
      await cache.put(url, resposta.clone());
    } catch {
      // Continua mesmo se o navegador negar persistência em cache.
    }
  }

  const total = Number(resposta.headers?.get('content-length') ?? 0);
  if (aoProgredir && total > 0 && resposta.body && typeof resposta.body.getReader === 'function') {
    const reader = resposta.body.getReader();
    const partes: Uint8Array[] = [];
    let carregados = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      partes.push(value);
      carregados += value.byteLength;
      aoProgredir(carregados, total);
    }

    const combinado = new Uint8Array(carregados);
    let offset = 0;
    for (const parte of partes) {
      combinado.set(parte, offset);
      offset += parte.byteLength;
    }
    return combinado.buffer;
  }

  const buffer = await resposta.arrayBuffer();
  aoProgredir?.(buffer.byteLength, buffer.byteLength);
  return buffer;
}

export function obterLocalStoragePadrao(win: Window): Storage | null {
  try {
    return win.localStorage;
  } catch {
    return null;
  }
}

export function obterSpeechSynthesisPadrao(win: Window): SpeechSynthesis | null {
  return 'speechSynthesis' in win ? win.speechSynthesis : null;
}

export function obterWakeLockPadrao(win: Window): WakeLockApi | null {
  const nav = win.navigator as Navigator & { readonly wakeLock?: WakeLockApi };
  return nav.wakeLock && typeof nav.wakeLock.request === 'function' ? nav.wakeLock : null;
}

export const WINDOW_TOKEN = new InjectionToken<Window>('WINDOW_TOKEN', {
  providedIn: 'root',
  factory: () => window
});

export const LOCAL_STORAGE_TOKEN = new InjectionToken<Storage | null>('LOCAL_STORAGE_TOKEN', {
  providedIn: 'root',
  factory: () => obterLocalStoragePadrao(window)
});

export const SPEECH_SYNTHESIS_TOKEN = new InjectionToken<SpeechSynthesis | null>(
  'SPEECH_SYNTHESIS_TOKEN',
  {
    providedIn: 'root',
    factory: () => obterSpeechSynthesisPadrao(window)
  }
);

export const WAKE_LOCK_TOKEN = new InjectionToken<WakeLockApi | null>('WAKE_LOCK_TOKEN', {
  providedIn: 'root',
  factory: () => obterWakeLockPadrao(window)
});

export const ONNX_RUNTIME_LOADER_TOKEN = new InjectionToken<OnnxRuntimeLoader>(
  'ONNX_RUNTIME_LOADER_TOKEN',
  {
    providedIn: 'root',
    factory: () => importarOnnxRuntime
  }
);

export const OCR_ASSET_FETCHER_TOKEN = new InjectionToken<OcrAssetFetcher>(
  'OCR_ASSET_FETCHER_TOKEN',
  {
    providedIn: 'root',
    factory: () => (url: string, aoProgredir?: OcrAssetProgress) =>
      buscarAssetOcrComCache(url, aoProgredir)
  }
);

export const OCR_IDLE_TIMEOUT_MS = new InjectionToken<number>('OCR_IDLE_TIMEOUT_MS', {
  providedIn: 'root',
  factory: () => OCR_IDLE_TIMEOUT_DEFAULT_MS
});

export const IMAGE_PREPROCESSOR_TOKEN = new InjectionToken<ImagePreprocessor>(
  'IMAGE_PREPROCESSOR_TOKEN',
  {
    providedIn: 'root',
    factory: () => (arquivoOuBlob: Blob) => preprocessarImagemParaOcr(arquivoOuBlob)
  }
);
