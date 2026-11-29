import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OnnxInferenceSession,
  OnnxRuntimeApi,
  OnnxTensor
} from '../models/reading.model';
import {
  IMAGE_PREPROCESSOR_TOKEN,
  OCR_ASSET_FETCHER_TOKEN,
  OCR_IDLE_TIMEOUT_MS,
  ONNX_RUNTIME_LOADER_TOKEN
} from '../tokens/browser.tokens';
import {
  PADDLE_DET_MODEL_URL,
  PADDLE_DICT_URL,
  PADDLE_REC_MODEL_URL
} from '../utils/paddle-ocr.util';
import { OcrService } from './ocr.service';

const VINTE_CINCO_MINUTOS_MS = 25 * 60 * 1000;

function criarDocCanvasMock(): Document {
  return {
    createElement: vi.fn(() => {
      const canvas = {
        width: 0,
        height: 0,
        getContext: vi.fn(() => ({
          fillStyle: '',
          imageSmoothingEnabled: true,
          imageSmoothingQuality: 'high',
          fillRect: vi.fn(),
          drawImage: vi.fn(),
          getImageData: vi.fn((_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4).fill(255)
          }))
        }))
      };
      return canvas as unknown as HTMLCanvasElement;
    })
  } as unknown as Document;
}

function criarMapaDetComCaixas(
  detW: number,
  detH: number,
  retangulos: readonly { x0: number; y0: number; x1: number; y1: number }[]
): Float32Array {
  const mapa = new Float32Array(detW * detH);
  for (const r of retangulos) {
    for (let y = r.y0; y < r.y1; y += 1) {
      for (let x = r.x0; x < r.x1; x += 1) {
        mapa[y * detW + x] = 0.9;
      }
    }
  }
  return mapa;
}

function criarSaidaRec(indices: readonly number[], numClasses: number, prob = 0.95): OnnxTensor {
  const seqLen = indices.length;
  const data = new Float32Array(seqLen * numClasses);
  for (let t = 0; t < seqLen; t += 1) {
    data[t * numClasses + indices[t]!] = prob;
  }
  return { data, dims: [1, seqLen, numClasses] };
}

function criarSetupOcr(opcoes?: {
  retangulosDet?: readonly { x0: number; y0: number; x1: number; y1: number }[];
  saidasRec?: readonly OnnxTensor[];
  dictConteudo?: string;
}) {
  const dictConteudo = opcoes?.dictConteudo ?? 'O\nl\ná\nm\nu\nn\nd\no\n';
  const numClasses = dictConteudo.split(/\r?\n/).filter(Boolean).length + 2;
  const retangulos = opcoes?.retangulosDet ?? [{ x0: 4, y0: 4, x1: 12, y1: 10 }];
  const probMap = criarMapaDetComCaixas(32, 32, retangulos);
  const saidasRec = opcoes?.saidasRec ?? [criarSaidaRec([1, 2, 3], numClasses)];
  let indiceRec = 0;

  const detRelease = vi.fn(async () => undefined);
  const recRelease = vi.fn(async () => undefined);
  const detRun = vi.fn<OnnxInferenceSession['run']>(async () => ({
    out: { data: probMap, dims: [1, 1, 32, 32] }
  }));
  const recRun = vi.fn<OnnxInferenceSession['run']>(async () => {
    const saida = saidasRec[Math.min(indiceRec, saidasRec.length - 1)]!;
    indiceRec += 1;
    return { out: saida };
  });

  const detSession: OnnxInferenceSession = {
    inputNames: ['x'],
    outputNames: ['out'],
    run: detRun,
    release: detRelease
  };
  const recSession: OnnxInferenceSession = {
    inputNames: ['x'],
    outputNames: ['out'],
    run: recRun,
    release: recRelease
  };

  let chamadaCreate = 0;
  const createSession = vi.fn(async () => {
    chamadaCreate += 1;
    return chamadaCreate % 2 === 1 ? detSession : recSession;
  });

  class TensorMock implements OnnxTensor {
    constructor(
      public readonly type: 'float32',
      public readonly data: Float32Array,
      public readonly dims: readonly number[]
    ) {}
  }

  const ortMock: OnnxRuntimeApi = {
    env: { wasm: {} },
    InferenceSession: { create: createSession },
    Tensor: TensorMock as unknown as OnnxRuntimeApi['Tensor']
  };

  const loader = vi.fn(async () => ortMock);
  const fetcher = vi.fn(async (url: string, aoProgredir?: (c: number, t: number) => void) => {
    if (url === PADDLE_DICT_URL) {
      const buf = new TextEncoder().encode(dictConteudo).buffer;
      aoProgredir?.(buf.byteLength, buf.byteLength);
      return buf;
    }
    aoProgredir?.(50, 100);
    aoProgredir?.(100, 100);
    return new Uint8Array([1, 2, 3]).buffer;
  });

  const liberarSpy = vi.fn();
  const canvasMock = { width: 32, height: 32 } as HTMLCanvasElement;
  const preprocessor = vi.fn(async () => ({ canvas: canvasMock, liberar: liberarSpy }));

  TestBed.configureTestingModule({
    providers: [
      { provide: ONNX_RUNTIME_LOADER_TOKEN, useValue: loader },
      { provide: OCR_ASSET_FETCHER_TOKEN, useValue: fetcher },
      { provide: IMAGE_PREPROCESSOR_TOKEN, useValue: preprocessor },
      { provide: OCR_IDLE_TIMEOUT_MS, useValue: VINTE_CINCO_MINUTOS_MS },
      { provide: DOCUMENT, useValue: criarDocCanvasMock() }
    ]
  });

  const service = TestBed.inject(OcrService);
  return {
    service,
    loader,
    fetcher,
    preprocessor,
    liberarSpy,
    createSession,
    detRun,
    recRun,
    detRelease,
    recRelease,
    numClasses
  };
}

describe('OcrService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('deve carregar PaddleOCR ONNX sob demanda, reutilizar sessões e reportar progresso', async () => {
    const dict = 'O\nl\ná\nm\nu\nn\nd\no\n';
    const numClasses = 10;
    const { service, loader, fetcher, createSession, liberarSpy } = criarSetupOcr({
      dictConteudo: dict,
      retangulosDet: [
        // Mesma linha visual com y0/y1 levemente diferentes para cobrir atualização de limites da linha
        { x0: 2, y0: 4, x1: 10, y1: 8 },
        { x0: 14, y0: 3, x1: 22, y1: 9 },
        // Segunda linha com confiança baixa (deve ser filtrada e gerar linha vazia)
        { x0: 2, y0: 22, x1: 12, y1: 26 }
      ],
      saidasRec: [
        criarSaidaRec([1, 2, 3], numClasses, 0.95), // "Olá"
        criarSaidaRec([4, 5, 6, 7, 8], numClasses, 0.92), // "mundo"
        criarSaidaRec([1], numClasses, 0.2) // baixa confiança -> ignorado
      ]
    });

    const progresso = vi.fn();
    const blob = new Blob(['img'], { type: 'image/png' });

    const texto1 = await service.extrairTexto(blob, progresso);
    const texto2 = await service.extrairTexto(blob);

    expect(texto1).toBe('Olá mundo');
    expect(texto2).toBe('');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(PADDLE_DET_MODEL_URL, expect.any(Function));
    expect(fetcher).toHaveBeenCalledWith(PADDLE_REC_MODEL_URL, expect.any(Function));
    expect(fetcher).toHaveBeenCalledWith(PADDLE_DICT_URL, expect.any(Function));
    expect(createSession).toHaveBeenCalledTimes(2);
    expect(liberarSpy).toHaveBeenCalledTimes(2);
    expect(progresso).toHaveBeenCalledWith('Preparando imagem…');
    expect(progresso).toHaveBeenCalledWith('Baixando OCR… 0%');
    expect(progresso).toHaveBeenCalledWith('Baixando OCR… 100%');
    expect(progresso).toHaveBeenCalledWith('Inicializando OCR…');
    expect(progresso).toHaveBeenCalledWith('Detectando texto…');
    expect(progresso).toHaveBeenCalledWith('Lendo imagem… 33%');
    expect(progresso).toHaveBeenCalledWith('Lendo imagem… 100%');
    expect(service.emAndamento()).toBe(false);
  });

  it('deve retornar vazio quando detector não encontra caixas de texto', async () => {
    const { service, recRun } = criarSetupOcr({ retangulosDet: [] });
    const blob = new Blob(['vazio'], { type: 'image/png' });

    const texto = await service.extrairTexto(blob);

    expect(texto).toBe('');
    expect(recRun).not.toHaveBeenCalled();
  });

  it('deve manter sessões ativas antes de 25 minutos, reiniciar timer em novo OCR e liberar aos 25 minutos', async () => {
    const { service, loader, detRelease, recRelease } = criarSetupOcr();
    const blob = new Blob(['img'], { type: 'image/png' });

    await service.extrairTexto(blob);
    await vi.advanceTimersByTimeAsync(20 * 60 * 1000);
    expect(detRelease).not.toHaveBeenCalled();

    await service.extrairTexto(blob);
    await vi.advanceTimersByTimeAsync(24 * 60 * 1000);
    expect(detRelease).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1 * 60 * 1000);
    expect(detRelease).toHaveBeenCalledTimes(1);
    expect(recRelease).toHaveBeenCalledTimes(1);

    await service.extrairTexto(blob);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('deve bloquear OCR simultâneo, permitir retry após falha de carga e liberar sessões no destroy', async () => {
    const { service, loader, detRun, detRelease, recRelease } = criarSetupOcr();
    const blob = new Blob(['img'], { type: 'image/png' });

    loader.mockRejectedValueOnce(new Error('Sem internet'));
    await expect(service.extrairTexto(blob)).rejects.toThrow('Sem internet');

    // Retry após falha de carga
    expect(await service.extrairTexto(blob)).toBe('Olá');

    // Bloqueio de OCR simultâneo
    let resolverLento!: (v: Readonly<Record<string, OnnxTensor>>) => void;
    detRun.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolverLento = resolve;
        })
    );
    const emCurso = service.extrairTexto(blob);
    await Promise.resolve();
    await expect(service.extrairTexto(blob)).rejects.toThrow('Aguarde o OCR atual terminar…');
    resolverLento({ out: { data: new Float32Array(32 * 32), dims: [1, 1, 32, 32] } });
    expect(await emCurso).toBe('');

    // Destroy ignorando erro ao liberar sessões
    detRelease.mockRejectedValueOnce(new Error('Já liberada'));
    recRelease.mockRejectedValueOnce(new Error('Já liberada'));
    service.ngOnDestroy();
    await Promise.resolve();
    expect(detRelease).toHaveBeenCalledTimes(1);
    expect(recRelease).toHaveBeenCalledTimes(1);
  });
});
