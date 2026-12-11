import {
  OcrAssetFetcher,
  OcrWorkerRequest,
  OcrWorkerResponse,
  OnnxRuntimeLoader
} from '../../models/reading.model';
import {
  criarMotorPaddleOcr,
  MotorPaddleOcr,
  reconhecerRgbaComPaddle
} from '../paddle-ocr/paddle-ocr.util';

export interface EscopoWorkerOcr {
  onmessage: ((event: MessageEvent<OcrWorkerRequest>) => void) | null;
  postMessage(message: OcrWorkerResponse): void;
}

/**
 * Registra o manipulador de mensagens do Web Worker de OCR, reutilizando as sessões ONNX
 * carregadas sob demanda entre requisições consecutivas.
 */
export function registrarManipuladorWorkerOcr(
  escopo: EscopoWorkerOcr,
  carregarOrt: OnnxRuntimeLoader,
  buscarAsset: OcrAssetFetcher
): void {
  let promessaMotor: Promise<MotorPaddleOcr> | null = null;

  const obterMotor = (aoProgredir: (mensagem: string) => void): Promise<MotorPaddleOcr> => {
    if (promessaMotor) {
      return promessaMotor;
    }

    promessaMotor = criarMotorPaddleOcr(carregarOrt, buscarAsset, aoProgredir).catch(
      (erro: unknown) => {
        promessaMotor = null;
        throw erro;
      }
    );

    return promessaMotor;
  };

  const processar = async (requisicao: OcrWorkerRequest): Promise<void> => {
    const { id, buffer, largura, altura } = requisicao;
    const reportar = (mensagem: string): void => {
      escopo.postMessage({ tipo: 'progresso', id, mensagem });
    };

    try {
      const motor = await obterMotor(reportar);
      const rgba = new Uint8ClampedArray(buffer);
      const texto = await reconhecerRgbaComPaddle(motor, rgba, largura, altura, reportar);
      escopo.postMessage({ tipo: 'resultado', id, texto });
    } catch (erro: unknown) {
      const mensagem = erro instanceof Error && erro.message ? erro.message : 'Erro ao ler a imagem.';
      escopo.postMessage({ tipo: 'erro', id, mensagem });
    }
  };

  escopo.onmessage = (event: MessageEvent<OcrWorkerRequest>): void => {
    void processar(event.data);
  };
}
