import { describe, expect, it, vi } from 'vitest';
import {
  OcrWorkerRequest,
  OcrWorkerResponse,
  OnnxInferenceSession,
  OnnxRuntimeApi,
  OnnxTensor
} from '../../models/reading.model';
import { EscopoWorkerOcr, registrarManipuladorWorkerOcr } from './ocr-worker-host.util';
import { PADDLE_DICT_URL } from '../paddle-ocr/paddle-ocr.util';

function criarOrtWorkerMock() {
  const mapaVazio = new Float32Array(32 * 32);
  const detSession: OnnxInferenceSession = {
    inputNames: ['x'],
    outputNames: ['out'],
    run: vi.fn(async () => ({ out: { data: mapaVazio, dims: [1, 1, 32, 32] } })),
    release: vi.fn(async () => undefined)
  };
  const recSession: OnnxInferenceSession = {
    inputNames: ['x'],
    outputNames: ['out'],
    run: vi.fn(async () => ({ out: { data: new Float32Array(4), dims: [1, 1, 4] } })),
    release: vi.fn(async () => undefined)
  };
  let chamadas = 0;
  class TensorMock implements OnnxTensor {
    constructor(
      public readonly type: 'float32',
      public readonly data: Float32Array,
      public readonly dims: readonly number[]
    ) {}
  }
  const ort: OnnxRuntimeApi = {
    env: { wasm: {} },
    InferenceSession: {
      create: vi.fn(async () => (++chamadas % 2 === 1 ? detSession : recSession))
    },
    Tensor: TensorMock as unknown as OnnxRuntimeApi['Tensor']
  };
  return { ort };
}

describe('ocr-worker-host.util', () => {
  it('deve carregar motor sob demanda, reutilizar sessões e reportar progresso e resultado', async () => {
    const mensagens: OcrWorkerResponse[] = [];
    const escopo: EscopoWorkerOcr = {
      onmessage: null,
      postMessage: vi.fn((msg: OcrWorkerResponse) => mensagens.push(msg))
    };
    const { ort } = criarOrtWorkerMock();
    const loader = vi.fn(async () => ort);
    const fetcher = vi.fn(async (url: string, aoProgredir?: (c: number, t: number) => void) => {
      const buf =
        url === PADDLE_DICT_URL
          ? new TextEncoder().encode('a\nb\n').buffer
          : new Uint8Array([1, 2, 3]).buffer;
      aoProgredir?.(buf.byteLength, buf.byteLength);
      return buf;
    });
    registrarManipuladorWorkerOcr(escopo, loader, fetcher);
    const rgba1 = new Uint8ClampedArray(32 * 32 * 4).fill(255);
    const rgba2 = new Uint8ClampedArray(32 * 32 * 4).fill(255);

    escopo.onmessage!({
      data: { tipo: 'reconhecer', id: 1, buffer: rgba1.buffer, largura: 32, altura: 32 }
    } as MessageEvent<OcrWorkerRequest>);
    await vi.waitFor(() => expect(mensagens).toContainEqual({ tipo: 'resultado', id: 1, texto: '' }));
    escopo.onmessage!({
      data: { tipo: 'reconhecer', id: 2, buffer: rgba2.buffer, largura: 32, altura: 32 }
    } as MessageEvent<OcrWorkerRequest>);
    await vi.waitFor(() => expect(mensagens).toContainEqual({ tipo: 'resultado', id: 2, texto: '' }));

    expect(loader).toHaveBeenCalledTimes(1);
    expect(mensagens).toContainEqual({ tipo: 'progresso', id: 1, mensagem: 'Baixando OCR… 0%' });
    expect(mensagens).toContainEqual({ tipo: 'progresso', id: 1, mensagem: 'Inicializando OCR…' });
    expect(mensagens).toContainEqual({ tipo: 'resultado', id: 1, texto: '' });
    expect(mensagens).toContainEqual({ tipo: 'resultado', id: 2, texto: '' });
  });

  it('deve reportar erros com mensagem e permitir nova tentativa após falha de carga', async () => {
    const mensagens: OcrWorkerResponse[] = [];
    const escopo: EscopoWorkerOcr = {
      onmessage: null,
      postMessage: vi.fn((msg: OcrWorkerResponse) => mensagens.push(msg))
    };
    const { ort } = criarOrtWorkerMock();
    const loader = vi
      .fn<() => Promise<OnnxRuntimeApi>>()
      .mockRejectedValueOnce(new Error('Falha na rede'))
      .mockRejectedValueOnce('erro desconhecido')
      .mockResolvedValueOnce(ort);
    const fetcher = vi.fn(async () => new Uint8Array([1]).buffer);
    registrarManipuladorWorkerOcr(escopo, loader, fetcher);

    const enviar = (id: number): void => {
      escopo.onmessage!({
        data: {
          tipo: 'reconhecer',
          id,
          buffer: new Uint8ClampedArray(32 * 32 * 4).buffer,
          largura: 32,
          altura: 32
        }
      } as MessageEvent<OcrWorkerRequest>);
    };

    enviar(1);
    await vi.waitFor(() =>
      expect(mensagens).toContainEqual({ tipo: 'erro', id: 1, mensagem: 'Falha na rede' })
    );
    enviar(2);
    await vi.waitFor(() =>
      expect(mensagens).toContainEqual({ tipo: 'erro', id: 2, mensagem: 'Erro ao ler a imagem.' })
    );
    enviar(3);
    await vi.waitFor(() =>
      expect(mensagens).toContainEqual({ tipo: 'resultado', id: 3, texto: '' })
    );

    expect(loader).toHaveBeenCalledTimes(3);
  });
});
