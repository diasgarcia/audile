import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TesseractApi } from '../models/reading.model';
import {
  IMAGE_PREPROCESSOR_TOKEN,
  importarTesseract,
  LOCAL_STORAGE_TOKEN,
  obterLocalStoragePadrao,
  obterSpeechSynthesisPadrao,
  OCR_IDLE_TIMEOUT_DEFAULT_MS,
  OCR_IDLE_TIMEOUT_MS,
  resolverModuloTesseract,
  SPEECH_SYNTHESIS_TOKEN,
  TESSERACT_LOADER_TOKEN,
  WINDOW_TOKEN
} from './browser.tokens';

describe('browser.tokens', () => {
  it('deve fornecer tokens padrão configurados corretamente no TestBed', () => {
    TestBed.configureTestingModule({});

    const win = TestBed.inject(WINDOW_TOKEN);
    const storage = TestBed.inject(LOCAL_STORAGE_TOKEN);
    const synth = TestBed.inject(SPEECH_SYNTHESIS_TOKEN);
    const loader = TestBed.inject(TESSERACT_LOADER_TOKEN);
    const timeout = TestBed.inject(OCR_IDLE_TIMEOUT_MS);
    const preprocessor = TestBed.inject(IMAGE_PREPROCESSOR_TOKEN);

    expect(win).toBe(window);
    expect(storage).toBe(window.localStorage);
    expect(synth).toBeNull();
    expect(loader).toBe(importarTesseract);
    expect(timeout).toBe(OCR_IDLE_TIMEOUT_DEFAULT_MS);
    expect(typeof preprocessor).toBe('function');
  });

  it('deve tratar acesso bloqueado ao localStorage e presença/ausência de speechSynthesis', () => {
    const fakeWinSemStorage = {
      get localStorage(): Storage {
        throw new Error('Blocked');
      }
    } as unknown as Window;
    const fakeSynth = {} as SpeechSynthesis;
    const fakeWinComSynth = { speechSynthesis: fakeSynth } as unknown as Window;

    const storageBloqueado = obterLocalStoragePadrao(fakeWinSemStorage);
    const synthPresente = obterSpeechSynthesisPadrao(fakeWinComSynth);
    const synthAusente = obterSpeechSynthesisPadrao({} as Window);

    expect(storageBloqueado).toBeNull();
    expect(synthPresente).toBe(fakeSynth);
    expect(synthAusente).toBeNull();
  });

  it('deve carregar módulo tesseract.js e repassar invocação do IMAGE_PREPROCESSOR_TOKEN', async () => {
    TestBed.configureTestingModule({});
    const loader = TestBed.inject(TESSERACT_LOADER_TOKEN);
    const preprocessor = TestBed.inject(IMAGE_PREPROCESSOR_TOKEN);
    const createBitmapOriginal = window.createImageBitmap;
    window.createImageBitmap = vi.fn(async () => ({
      width: 0,
      height: 0,
      close: vi.fn()
    })) as unknown as typeof window.createImageBitmap;

    try {
      const tesseract = await loader();

      expect(typeof tesseract.createWorker).toBe('function');
      await expect(preprocessor(new Blob(['x']))).rejects.toThrow('Dimensões inválidas da imagem.');
    } finally {
      window.createImageBitmap = createBitmapOriginal;
    }
  });

  it('deve resolver exportação nomeada ou default do tesseract e rejeitar módulo inválido', () => {
    const apiNomeada: TesseractApi = { createWorker: vi.fn() };
    const apiDefault: TesseractApi = { createWorker: vi.fn() };

    const resolvidoNomeado = resolverModuloTesseract(apiNomeada);
    const resolvidoDefault = resolverModuloTesseract({ default: apiDefault });

    expect(resolvidoNomeado).toBe(apiNomeada);
    expect(resolvidoDefault).toBe(apiDefault);
    expect(() => resolverModuloTesseract({})).toThrow(
      'Não foi possível inicializar o motor de OCR.'
    );
  });
});
