import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TesseractApi,
  TesseractLoggerInfo,
  TesseractWorker,
  TesseractWorkerOptions
} from '../models/reading.model';
import {
  IMAGE_PREPROCESSOR_TOKEN,
  OCR_IDLE_TIMEOUT_MS,
  TESSERACT_LOADER_TOKEN
} from '../tokens/browser.tokens';
import {
  OcrService,
  TESSDATA_BEST_CACHE_PATH,
  TESSDATA_BEST_LANG_PATH
} from './ocr.service';

const VINTE_CINCO_MINUTOS_MS = 25 * 60 * 1000;

function criarWorkerMock(textoRetorno = 'Texto extraído') {
  const terminate = vi.fn(async () => undefined);
  const setParameters = vi.fn(async () => undefined);
  const recognize = vi.fn<TesseractWorker['recognize']>(async () => ({
    data: { text: textoRetorno }
  }));
  const worker: TesseractWorker = { recognize, setParameters, terminate };
  return { worker, recognize, setParameters, terminate };
}

describe('OcrService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('deve carregar Tesseract sob demanda, pré-processar imagem, reutilizar worker e reportar progresso', async () => {
    const { worker, recognize, setParameters } = criarWorkerMock('Texto do print');
    let loggerCapturado: ((info: TesseractLoggerInfo) => void) | undefined;

    const createWorker = vi.fn(
      async (_lang: string, _oem?: number, options?: TesseractWorkerOptions) => {
        loggerCapturado = options?.logger;
        loggerCapturado?.({ status: 'loading tesseract core' });
        return worker;
      }
    );

    const loader = vi.fn(async (): Promise<TesseractApi> => ({ createWorker }));
    const canvasMock = {} as HTMLCanvasElement;
    const liberarSpy = vi.fn();
    const preprocessor = vi.fn(async () => ({ canvas: canvasMock, liberar: liberarSpy }));

    TestBed.configureTestingModule({
      providers: [
        { provide: TESSERACT_LOADER_TOKEN, useValue: loader },
        { provide: IMAGE_PREPROCESSOR_TOKEN, useValue: preprocessor },
        { provide: OCR_IDLE_TIMEOUT_MS, useValue: VINTE_CINCO_MINUTOS_MS }
      ]
    });
    const service = TestBed.inject(OcrService);
    const progresso = vi.fn();
    const blob = new Blob(['img'], { type: 'image/png' });

    const texto1 = await service.extrairTexto(blob, progresso);
    loggerCapturado?.({ status: 'loading language traineddata' });
    loggerCapturado?.({ status: 'initializing api' });
    loggerCapturado?.({ status: 'recognizing text', progress: 0.72 });
    loggerCapturado?.({ status: 'done' });
    const texto2 = await service.extrairTexto(blob);
    const texto3 = await service.extrairTexto(blob, undefined, 'eng');

    expect(texto1).toBe('Texto do print');
    expect(texto2).toBe('Texto do print');
    expect(texto3).toBe('Texto do print');
    expect(loader).toHaveBeenCalledTimes(2);
    expect(createWorker).toHaveBeenNthCalledWith(
      1,
      'por',
      1,
      expect.objectContaining({
        langPath: TESSDATA_BEST_LANG_PATH,
        cachePath: TESSDATA_BEST_CACHE_PATH,
        logger: expect.any(Function)
      })
    );
    expect(createWorker).toHaveBeenNthCalledWith(
      2,
      'eng',
      1,
      expect.objectContaining({
        langPath: TESSDATA_BEST_LANG_PATH,
        cachePath: TESSDATA_BEST_CACHE_PATH,
        logger: expect.any(Function)
      })
    );
    expect(setParameters).toHaveBeenCalledWith({
      preserve_interword_spaces: '1',
      user_defined_dpi: '300'
    });
    expect(recognize).toHaveBeenCalledWith(canvasMock);
    expect(liberarSpy).toHaveBeenCalledTimes(3);
    expect(progresso).toHaveBeenCalledWith('Preparando imagem…');
    expect(progresso).toHaveBeenCalledWith('Carregando OCR…');
    expect(progresso).toHaveBeenCalledWith('Lendo imagem…');
    expect(service.emAndamento()).toBe(false);
  });

  it('deve manter worker ativo antes de 25 minutos, reiniciar timer em novo OCR e encerrar aos 25 minutos', async () => {
    const { worker, terminate } = criarWorkerMock('Ok');
    const loader = vi.fn(async (): Promise<TesseractApi> => ({
      createWorker: vi.fn(async () => worker)
    }));
    const preprocessor = vi.fn(async () => ({
      canvas: {} as HTMLCanvasElement,
      liberar: vi.fn()
    }));

    TestBed.configureTestingModule({
      providers: [
        { provide: TESSERACT_LOADER_TOKEN, useValue: loader },
        { provide: IMAGE_PREPROCESSOR_TOKEN, useValue: preprocessor },
        { provide: OCR_IDLE_TIMEOUT_MS, useValue: VINTE_CINCO_MINUTOS_MS }
      ]
    });
    const service = TestBed.inject(OcrService);
    const blob = new Blob(['img'], { type: 'image/png' });

    await service.extrairTexto(blob);
    await vi.advanceTimersByTimeAsync(20 * 60 * 1000);

    expect(terminate).not.toHaveBeenCalled();

    await service.extrairTexto(blob);
    await vi.advanceTimersByTimeAsync(24 * 60 * 1000);
    expect(terminate).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1 * 60 * 1000);

    expect(terminate).toHaveBeenCalledTimes(1);

    await service.extrairTexto(blob);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('deve usar blob original se pré-processamento falhar, bloquear OCR simultâneo e permitir retry após erro de carga', async () => {
    const { worker, recognize, terminate } = criarWorkerMock('');
    recognize.mockResolvedValueOnce({ data: {} });
    let falharCarga = true;
    const loader = vi.fn(async (): Promise<TesseractApi> => {
      if (falharCarga) {
        throw new Error('Sem internet');
      }
      return { createWorker: vi.fn(async () => worker) };
    });
    const preprocessor = vi.fn(async () => {
      throw new Error('Canvas indisponível');
    });

    TestBed.configureTestingModule({
      providers: [
        { provide: TESSERACT_LOADER_TOKEN, useValue: loader },
        { provide: IMAGE_PREPROCESSOR_TOKEN, useValue: preprocessor }
      ]
    });
    const service = TestBed.inject(OcrService);
    const blob = new Blob(['img'], { type: 'image/png' });

    await expect(service.extrairTexto(blob)).rejects.toThrow('Sem internet');
    falharCarga = false;

    const texto = await service.extrairTexto(blob);
    expect(texto).toBe('');
    expect(recognize).toHaveBeenCalledWith(blob);

    let resolverLento!: (v: { data: { text: string } }) => void;
    recognize.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolverLento = resolve;
        })
    );
    const emCurso = service.extrairTexto(blob);
    await Promise.resolve();
    await expect(service.extrairTexto(blob)).rejects.toThrow('Aguarde o OCR atual terminar…');
    resolverLento({ data: { text: 'Fim' } });
    expect(await emCurso).toBe('Fim');

    terminate.mockRejectedValueOnce(new Error('Já encerrado'));
    service.ngOnDestroy();
    await Promise.resolve();
    expect(terminate).toHaveBeenCalledTimes(1);
  });
});
