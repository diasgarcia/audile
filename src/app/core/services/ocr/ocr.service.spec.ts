import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OcrWorkerLike,
  OcrWorkerRequest,
  OcrWorkerResponse,
  OnnxInferenceSession,
  OnnxRuntimeApi,
  OnnxTensor
} from '../../models/reading.model';
import {
  IMAGE_PREPROCESSOR_TOKEN,
  OCR_ASSET_FETCHER_TOKEN,
  OCR_IDLE_TIMEOUT_MS,
  OCR_WORKER_FACTORY_TOKEN,
  ONNX_RUNTIME_LOADER_TOKEN
} from '../../tokens/browser.tokens';
import {
  PADDLE_DET_MODEL_URL,
  PADDLE_DICT_URL,
  PADDLE_REC_MODEL_URL
} from '../../utils/paddle-ocr/paddle-ocr.util';
import { OcrService } from './ocr.service';

const VINTE_CINCO_MINUTOS_MS = 25 * 60 * 1000;

function criarCanvasMock(comCtx = true): HTMLCanvasElement {
  return {
    width: 32,
    height: 32,
    getContext: vi.fn(() =>
      comCtx
        ? {
            getImageData: vi.fn((_x: number, _y: number, w: number, h: number) => ({
              data: new Uint8ClampedArray(w * h * 4).fill(255)
            }))
          }
        : null
    )
  } as unknown as HTMLCanvasElement;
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

function criarSetupOcrLocal(opcoes?: {
  retangulosDet?: readonly { x0: number; y0: number; x1: number; y1: number }[];
  saidasRec?: readonly OnnxTensor[];
  dictConteudo?: string;
  comCtx?: boolean;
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
  const preprocessor = vi.fn(async () => ({
    canvas: criarCanvasMock(opcoes?.comCtx ?? true),
    liberar: liberarSpy
  }));

  TestBed.configureTestingModule({
    providers: [
      { provide: ONNX_RUNTIME_LOADER_TOKEN, useValue: loader },
      { provide: OCR_ASSET_FETCHER_TOKEN, useValue: fetcher },
      { provide: OCR_WORKER_FACTORY_TOKEN, useValue: () => null },
      { provide: IMAGE_PREPROCESSOR_TOKEN, useValue: preprocessor },
      { provide: OCR_IDLE_TIMEOUT_MS, useValue: VINTE_CINCO_MINUTOS_MS }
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
    recRelease
  };
}

describe('OcrService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('deve executar OCR no Web Worker com Transferable, reportar progresso, tratar erros e encerrar após inatividade', async () => {
    const mensagensEnviadas: { req: OcrWorkerRequest; transfer?: Transferable[] }[] = [];
    const terminate = vi.fn();
    let workerAtual: OcrWorkerLike | null = null;
    const criarWorker = vi.fn((): OcrWorkerLike => {
      const worker: OcrWorkerLike = {
        onmessage: null,
        onerror: null,
        postMessage: vi.fn((req: OcrWorkerRequest, transfer?: Transferable[]) => {
          mensagensEnviadas.push({ req, transfer });
        }),
        terminate
      };
      workerAtual = worker;
      return worker;
    });
    const liberarSpy = vi.fn();
    const preprocessor = vi.fn(async () => ({ canvas: criarCanvasMock(), liberar: liberarSpy }));

    TestBed.configureTestingModule({
      providers: [
        { provide: OCR_WORKER_FACTORY_TOKEN, useValue: criarWorker },
        { provide: IMAGE_PREPROCESSOR_TOKEN, useValue: preprocessor },
        { provide: OCR_IDLE_TIMEOUT_MS, useValue: VINTE_CINCO_MINUTOS_MS }
      ]
    });
    const service = TestBed.inject(OcrService);
    const progresso = vi.fn();
    const blob = new Blob(['img'], { type: 'image/png' });

    const p1 = service.extrairTexto(blob, progresso);
    await Promise.resolve();
    const id1 = mensagensEnviadas[0]!.req.id;
    workerAtual!.onmessage!({
      data: { tipo: 'progresso', id: 999, mensagem: 'Ignorar' }
    } as MessageEvent<OcrWorkerResponse>);
    workerAtual!.onmessage!({
      data: { tipo: 'progresso', id: id1, mensagem: 'Lendo imagem… 50%' }
    } as MessageEvent<OcrWorkerResponse>);
    workerAtual!.onmessage!({
      data: { tipo: 'resultado', id: id1, texto: 'Texto do worker' }
    } as MessageEvent<OcrWorkerResponse>);
    const texto1 = await p1;

    const p2 = service.extrairTexto(blob);
    await Promise.resolve();
    const id2 = mensagensEnviadas[1]!.req.id;
    workerAtual!.onmessage!({
      data: { tipo: 'erro', id: id2, mensagem: 'Falha no OCR' }
    } as MessageEvent<OcrWorkerResponse>);
    await expect(p2).rejects.toThrow('Falha no OCR');

    const p3 = service.extrairTexto(blob);
    await Promise.resolve();
    workerAtual!.onerror!(new Event('error') as ErrorEvent);
    await expect(p3).rejects.toThrow('Erro interno no worker de OCR.');

    const p4 = service.extrairTexto(blob);
    await Promise.resolve();
    const id4 = mensagensEnviadas[3]!.req.id;
    workerAtual!.onmessage!({
      data: { tipo: 'resultado', id: id4, texto: 'Recuperado' }
    } as MessageEvent<OcrWorkerResponse>);
    const texto4 = await p4;
    await vi.advanceTimersByTimeAsync(VINTE_CINCO_MINUTOS_MS);

    expect(texto1).toBe('Texto do worker');
    expect(texto4).toBe('Recuperado');
    expect(mensagensEnviadas[0]!.transfer).toHaveLength(1);
    expect(progresso).toHaveBeenCalledWith('Lendo imagem… 50%');
    expect(progresso).not.toHaveBeenCalledWith('Ignorar');
    expect(criarWorker).toHaveBeenCalledTimes(2);
    expect(terminate).toHaveBeenCalledTimes(2);
    expect(liberarSpy).toHaveBeenCalledTimes(4);
  });

  it('deve usar fallback local quando Worker não existir, reutilizar sessões e reportar progresso', async () => {
    const dict = 'O\nl\ná\nm\nu\nn\nd\no\n';
    const numClasses = 10;
    const { service, loader, fetcher, createSession, liberarSpy } = criarSetupOcrLocal({
      dictConteudo: dict,
      retangulosDet: [
        { x0: 2, y0: 4, x1: 10, y1: 8 },
        { x0: 14, y0: 3, x1: 22, y1: 9 },
        { x0: 2, y0: 22, x1: 12, y1: 26 }
      ],
      saidasRec: [
        criarSaidaRec([1, 2, 3], numClasses, 0.95),
        criarSaidaRec([4, 5, 6, 7, 8], numClasses, 0.92),
        criarSaidaRec([1], numClasses, 0.2)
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

  it('deve retornar vazio sem caixas e rejeitar quando contexto 2D do canvas estiver indisponível', async () => {
    const { service, recRun } = criarSetupOcrLocal({ retangulosDet: [] });
    const blob = new Blob(['vazio'], { type: 'image/png' });

    const texto = await service.extrairTexto(blob);

    expect(texto).toBe('');
    expect(recRun).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    const setupSemCtx = criarSetupOcrLocal({ comCtx: false });

    await expect(setupSemCtx.service.extrairTexto(blob)).rejects.toThrow(
      'Contexto 2D indisponível para OCR.'
    );
    expect(setupSemCtx.liberarSpy).toHaveBeenCalledTimes(1);
  });

  it('deve manter sessões locais antes de 25 minutos, reiniciar timer e liberar aos 25 minutos', async () => {
    const { service, loader, detRelease, recRelease } = criarSetupOcrLocal();
    const blob = new Blob(['img'], { type: 'image/png' });

    await service.extrairTexto(blob);
    await vi.advanceTimersByTimeAsync(20 * 60 * 1000);
    await service.extrairTexto(blob);
    await vi.advanceTimersByTimeAsync(24 * 60 * 1000);
    const liberadoAntes = detRelease.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1 * 60 * 1000);
    await service.extrairTexto(blob);

    expect(liberadoAntes).toBe(0);
    expect(detRelease).toHaveBeenCalledTimes(1);
    expect(recRelease).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('deve bloquear OCR simultâneo, permitir retry após falha de carga e liberar sessões no destroy', async () => {
    const { service, loader, detRun, detRelease, recRelease } = criarSetupOcrLocal();
    const blob = new Blob(['img'], { type: 'image/png' });

    loader.mockRejectedValueOnce(new Error('Sem internet'));
    await expect(service.extrairTexto(blob)).rejects.toThrow('Sem internet');

    const textoRetry = await service.extrairTexto(blob);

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
    const textoLento = await emCurso;

    detRelease.mockRejectedValueOnce(new Error('Já liberada'));
    recRelease.mockRejectedValueOnce(new Error('Já liberada'));
    service.ngOnDestroy();
    await Promise.resolve();

    expect(textoRetry).toBe('Olá');
    expect(textoLento).toBe('');
    expect(detRelease).toHaveBeenCalledTimes(1);
    expect(recRelease).toHaveBeenCalledTimes(1);
  });
});
