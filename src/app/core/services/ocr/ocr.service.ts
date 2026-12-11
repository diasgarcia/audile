import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import {
  OcrWorkerLike,
  OcrWorkerResponse,
  PreprocessedImage
} from '../../models/reading.model';
import {
  IMAGE_PREPROCESSOR_TOKEN,
  OCR_ASSET_FETCHER_TOKEN,
  OCR_IDLE_TIMEOUT_MS,
  OCR_WORKER_FACTORY_TOKEN,
  ONNX_RUNTIME_LOADER_TOKEN
} from '../../tokens/browser.tokens';
import {
  criarMotorPaddleOcr,
  encerrarMotorPaddleOcr,
  MotorPaddleOcr,
  reconhecerRgbaComPaddle
} from '../../utils/paddle-ocr/paddle-ocr.util';

@Injectable({ providedIn: 'root' })
export class OcrService implements OnDestroy {
  private readonly carregarOrt = inject(ONNX_RUNTIME_LOADER_TOKEN);
  private readonly buscarAsset = inject(OCR_ASSET_FETCHER_TOKEN);
  private readonly criarWorker = inject(OCR_WORKER_FACTORY_TOKEN);
  private readonly preprocessarImagem = inject(IMAGE_PREPROCESSOR_TOKEN);
  private readonly idleTimeoutMs = inject(OCR_IDLE_TIMEOUT_MS);

  private readonly _emAndamento = signal(false);
  readonly emAndamento = this._emAndamento.asReadonly();

  private workerAtivo: OcrWorkerLike | null = null;
  private promessaMotorLocal: Promise<MotorPaddleOcr> | null = null;
  private motorLocalAtivo: MotorPaddleOcr | null = null;
  private proximoIdRequisicao = 1;
  private callbackProgresso: ((mensagem: string) => void) | null = null;
  private timerLimpador: ReturnType<typeof setTimeout> | null = null;

  async extrairTexto(
    arquivoOuBlob: Blob,
    aoProgredir?: (mensagem: string) => void
  ): Promise<string> {
    if (this._emAndamento()) {
      throw new Error('Aguarde o OCR atual terminar…');
    }

    this.cancelarLimpador();
    this._emAndamento.set(true);
    this.callbackProgresso = aoProgredir ?? null;
    this.reportarProgresso('Preparando imagem…');

    let imagemPreparada: PreprocessedImage | null = null;
    try {
      imagemPreparada = await this.preprocessarImagem(arquivoOuBlob);
      const { rgba, largura, altura } = this.extrairImageData(imagemPreparada.canvas);
      imagemPreparada.liberar();
      imagemPreparada = null;

      const worker = this.obterWorker();
      if (worker) {
        return await this.reconhecerNoWorker(worker, rgba, largura, altura);
      }

      const motor = await this.obterMotorLocal();
      return await reconhecerRgbaComPaddle(motor, rgba, largura, altura, (msg) =>
        this.reportarProgresso(msg)
      );
    } finally {
      imagemPreparada?.liberar();
      this.callbackProgresso = null;
      this._emAndamento.set(false);
      if (this.workerAtivo || this.motorLocalAtivo || this.promessaMotorLocal) {
        this.agendarLimpador();
      }
    }
  }

  async encerrarMotor(): Promise<void> {
    this.cancelarLimpador();

    const worker = this.workerAtivo;
    this.workerAtivo = null;
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    }

    const motor = this.motorLocalAtivo;
    this.motorLocalAtivo = null;
    this.promessaMotorLocal = null;
    if (motor) {
      await encerrarMotorPaddleOcr(motor);
    }
  }

  ngOnDestroy(): void {
    void this.encerrarMotor();
  }

  private extrairImageData(canvas: HTMLCanvasElement): {
    readonly rgba: Uint8ClampedArray;
    readonly largura: number;
    readonly altura: number;
  } {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Contexto 2D indisponível para OCR.');
    }
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return {
      rgba: imageData.data,
      largura: canvas.width,
      altura: canvas.height
    };
  }

  private obterWorker(): OcrWorkerLike | null {
    if (this.workerAtivo) {
      return this.workerAtivo;
    }

    const criado = this.criarWorker();
    if (criado) {
      this.workerAtivo = criado;
    }
    return criado;
  }

  private reconhecerNoWorker(
    worker: OcrWorkerLike,
    rgba: Uint8ClampedArray,
    largura: number,
    altura: number
  ): Promise<string> {
    const id = this.proximoIdRequisicao;
    this.proximoIdRequisicao += 1;

    return new Promise<string>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<OcrWorkerResponse>): void => {
        const msg = event.data;
        if (msg.id !== id) return;

        if (msg.tipo === 'progresso') {
          this.reportarProgresso(msg.mensagem);
        } else if (msg.tipo === 'resultado') {
          worker.onmessage = null;
          worker.onerror = null;
          resolve(msg.texto);
        } else {
          worker.onmessage = null;
          worker.onerror = null;
          reject(new Error(msg.mensagem));
        }
      };

      worker.onerror = (): void => {
        void this.encerrarMotor();
        reject(new Error('Erro interno no worker de OCR.'));
      };

      worker.postMessage(
        { tipo: 'reconhecer', id, buffer: rgba.buffer as ArrayBuffer, largura, altura },
        [rgba.buffer as ArrayBuffer]
      );
    });
  }

  private async obterMotorLocal(): Promise<MotorPaddleOcr> {
    if (this.promessaMotorLocal) {
      return this.promessaMotorLocal;
    }

    this.promessaMotorLocal = criarMotorPaddleOcr(this.carregarOrt, this.buscarAsset, (msg) =>
      this.reportarProgresso(msg)
    )
      .then((motor) => {
        this.motorLocalAtivo = motor;
        return motor;
      })
      .catch((erro: unknown) => {
        this.promessaMotorLocal = null;
        this.motorLocalAtivo = null;
        throw erro;
      });

    return this.promessaMotorLocal;
  }

  private reportarProgresso(mensagem: string): void {
    this.callbackProgresso?.(mensagem);
  }

  private agendarLimpador(): void {
    this.cancelarLimpador();
    this.timerLimpador = setTimeout(() => {
      void this.encerrarMotor();
    }, this.idleTimeoutMs);
  }

  private cancelarLimpador(): void {
    if (this.timerLimpador !== null) {
      clearTimeout(this.timerLimpador);
      this.timerLimpador = null;
    }
  }
}
