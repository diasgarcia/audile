import { InjectionToken } from '@angular/core';
import {
  ImagePreprocessor,
  MediaSessionApi,
  OcrAssetFetcher,
  OcrAssetProgress,
  OcrWorkerFactory,
  OcrWorkerLike,
  OnnxRuntimeLoader,
  PdfJsApi,
  PdfJsLoader,
  ShareTargetConsumer,
  TranslationAssetFetcher,
  TranslationWorkerFactory,
  TranslationWorkerLike,
  WakeLockApi
} from '../models/reading.model';
import { preprocessarImagemParaOcr } from '../utils/image-preprocessor/image-preprocessor.util';
import {
  buscarAssetOcrComCache,
  importarOnnxRuntime,
  ModuloOnnxRuntime,
  resolverModuloOnnxRuntime
} from '../utils/paddle-ocr/paddle-ocr.util';
import { consumirCompartilhamentoPendente } from '../utils/share-target/share-target.util';
import { buscarAssetTraducaoComCache } from '../utils/translation/translation.util';

export { buscarAssetOcrComCache, importarOnnxRuntime, resolverModuloOnnxRuntime };
export type { ModuloOnnxRuntime };

export const OCR_IDLE_TIMEOUT_DEFAULT_MS = 25 * 60 * 1000;

export async function importarPdfJs(baseUri: string = document.baseURI): Promise<PdfJsApi> {
  const pdfjs = (await import('pdfjs-dist')) as unknown as PdfJsApi;
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('assets/pdf.worker.min.mjs', baseUri).href;
  return pdfjs;
}

export function criarWorkerOcrPadrao(): OcrWorkerLike | null {
  if (typeof Worker !== 'function') {
    return null;
  }
  return new Worker(new URL('../workers/ocr.worker', import.meta.url), {
    type: 'module'
  });
}

export function criarWorkerTraducaoPadrao(
  baseUri: string = document.baseURI
): TranslationWorkerLike | null {
  if (typeof Worker !== 'function') {
    return null;
  }
  return new Worker(new URL('assets/bergamot/translator-worker.js', baseUri));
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

export function obterMediaSessionPadrao(win: Window): MediaSessionApi | null {
  const nav = win.navigator as Navigator & { readonly mediaSession?: MediaSessionApi };
  return nav.mediaSession && typeof nav.mediaSession.setActionHandler === 'function'
    ? nav.mediaSession
    : null;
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

export const MEDIA_SESSION_TOKEN = new InjectionToken<MediaSessionApi | null>(
  'MEDIA_SESSION_TOKEN',
  {
    providedIn: 'root',
    factory: () => obterMediaSessionPadrao(window)
  }
);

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

export const OCR_WORKER_FACTORY_TOKEN = new InjectionToken<OcrWorkerFactory>(
  'OCR_WORKER_FACTORY_TOKEN',
  {
    providedIn: 'root',
    factory: () => () => criarWorkerOcrPadrao()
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

export const PDF_JS_LOADER_TOKEN = new InjectionToken<PdfJsLoader>('PDF_JS_LOADER_TOKEN', {
  providedIn: 'root',
  factory: () => () => importarPdfJs()
});

export const SHARE_TARGET_CONSUMER_TOKEN = new InjectionToken<ShareTargetConsumer>(
  'SHARE_TARGET_CONSUMER_TOKEN',
  {
    providedIn: 'root',
    factory: () => () => consumirCompartilhamentoPendente()
  }
);

export const TRANSLATION_WORKER_FACTORY_TOKEN = new InjectionToken<TranslationWorkerFactory>(
  'TRANSLATION_WORKER_FACTORY_TOKEN',
  {
    providedIn: 'root',
    factory: () => () => criarWorkerTraducaoPadrao()
  }
);

export const TRANSLATION_ASSET_FETCHER_TOKEN = new InjectionToken<TranslationAssetFetcher>(
  'TRANSLATION_ASSET_FETCHER_TOKEN',
  {
    providedIn: 'root',
    factory: () => (url: string, aoProgredir?: OcrAssetProgress) =>
      buscarAssetTraducaoComCache(url, aoProgredir)
  }
);
