import { InjectionToken } from '@angular/core';
import { ImagePreprocessor, TesseractApi, TesseractLoader } from '../models/reading.model';
import { preprocessarImagemParaOcr } from '../utils/image-preprocessor.util';

export const OCR_IDLE_TIMEOUT_DEFAULT_MS = 25 * 60 * 1000;

export async function importarTesseract(): Promise<TesseractApi> {
  const modulo = await import('tesseract.js');
  return modulo as unknown as TesseractApi;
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

export const TESSERACT_LOADER_TOKEN = new InjectionToken<TesseractLoader>('TESSERACT_LOADER_TOKEN', {
  providedIn: 'root',
  factory: () => importarTesseract
});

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
