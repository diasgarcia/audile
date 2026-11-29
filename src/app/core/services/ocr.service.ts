import { DOCUMENT } from '@angular/common';
import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import {
  OnnxInferenceSession,
  OnnxRuntimeApi,
  PreprocessedImage
} from '../models/reading.model';
import {
  IMAGE_PREPROCESSOR_TOKEN,
  OCR_ASSET_FETCHER_TOKEN,
  OCR_IDLE_TIMEOUT_MS,
  ONNX_RUNTIME_LOADER_TOKEN
} from '../tokens/browser.tokens';
import {
  calcularDimensoesDet,
  criarTensorDet,
  criarTensorRec,
  decodificarCtc,
  extrairCaixasTexto,
  extrairPixelsRedimensionados,
  LinhaReconhecida,
  montarTextoDeLinhas,
  ordenarCaixasLeitura,
  PADDLE_DET_MODEL_URL,
  PADDLE_DICT_URL,
  PADDLE_REC_MODEL_URL,
  parsearDicionarioPaddle,
  REC_IMG_HEIGHT,
  REC_MAX_WIDTH,
  REC_MIN_CONFIDENCE
} from '../utils/paddle-ocr.util';

const TAMANHOS_ESTIMADOS_OCR: readonly [number, number, number] = [2_429_873, 7_862_832, 1_634];

interface MotorPaddleOcr {
  readonly ort: OnnxRuntimeApi;
  readonly detSession: OnnxInferenceSession;
  readonly recSession: OnnxInferenceSession;
  readonly dicionario: readonly string[];
}

@Injectable({ providedIn: 'root' })
export class OcrService implements OnDestroy {
  private readonly carregarOrt = inject(ONNX_RUNTIME_LOADER_TOKEN);
  private readonly buscarAsset = inject(OCR_ASSET_FETCHER_TOKEN);
  private readonly preprocessarImagem = inject(IMAGE_PREPROCESSOR_TOKEN);
  private readonly idleTimeoutMs = inject(OCR_IDLE_TIMEOUT_MS);
  private readonly doc = inject(DOCUMENT);

  private readonly _emAndamento = signal(false);
  readonly emAndamento = this._emAndamento.asReadonly();

  private promessaMotor: Promise<MotorPaddleOcr> | null = null;
  private motorAtivo: MotorPaddleOcr | null = null;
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
      const motor = await this.obterMotor();
      return await this.reconhecerCanvas(motor, imagemPreparada.canvas);
    } finally {
      imagemPreparada?.liberar();
      this.callbackProgresso = null;
      this._emAndamento.set(false);
      if (this.motorAtivo || this.promessaMotor) {
        this.agendarLimpador();
      }
    }
  }

  async encerrarMotor(): Promise<void> {
    this.cancelarLimpador();
    const motor = this.motorAtivo;
    this.motorAtivo = null;
    this.promessaMotor = null;

    if (motor) {
      await Promise.all([
        motor.detSession.release().catch(() => undefined),
        motor.recSession.release().catch(() => undefined)
      ]);
    }
  }

  ngOnDestroy(): void {
    void this.encerrarMotor();
  }

  private async obterMotor(): Promise<MotorPaddleOcr> {
    if (this.promessaMotor) {
      return this.promessaMotor;
    }

    this.reportarProgresso('Baixando OCR… 0%');
    const carregados = [0, 0, 0];
    const totais = [...TAMANHOS_ESTIMADOS_OCR];
    const atualizarProgressoCarga = (indice: number, bytes: number, total: number): void => {
      carregados[indice] = bytes;
      totais[indice] = total;
      const somaTotal = totais[0]! + totais[1]! + totais[2]!;
      const somaCarregados = carregados[0]! + carregados[1]! + carregados[2]!;
      const pct = Math.min(100, Math.round((somaCarregados / somaTotal) * 100));
      this.reportarProgresso(`Baixando OCR… ${pct}%`);
    };

    this.promessaMotor = Promise.all([
      this.carregarOrt(),
      this.buscarAsset(PADDLE_DET_MODEL_URL, (b, t) => atualizarProgressoCarga(0, b, t)),
      this.buscarAsset(PADDLE_REC_MODEL_URL, (b, t) => atualizarProgressoCarga(1, b, t)),
      this.buscarAsset(PADDLE_DICT_URL, (b, t) => atualizarProgressoCarga(2, b, t))
    ])
      .then(async ([ort, detBuffer, recBuffer, dictBuffer]) => {
        this.reportarProgresso('Inicializando OCR…');
        const [detSession, recSession] = await Promise.all([
          ort.InferenceSession.create(detBuffer, { executionProviders: ['wasm'] }),
          ort.InferenceSession.create(recBuffer, { executionProviders: ['wasm'] })
        ]);
        const dictTexto = new TextDecoder('utf-8').decode(dictBuffer);
        const dicionario = parsearDicionarioPaddle(dictTexto);
        const motor: MotorPaddleOcr = { ort, detSession, recSession, dicionario };
        this.motorAtivo = motor;
        return motor;
      })
      .catch((erro: unknown) => {
        this.promessaMotor = null;
        this.motorAtivo = null;
        throw erro;
      });

    return this.promessaMotor;
  }

  private async reconhecerCanvas(
    motor: MotorPaddleOcr,
    canvas: HTMLCanvasElement
  ): Promise<string> {
    this.reportarProgresso('Detectando texto…');

    const { largura: detW, altura: detH } = calcularDimensoesDet(canvas.width, canvas.height);
    const pixelsDet = extrairPixelsRedimensionados(
      canvas,
      0,
      0,
      canvas.width,
      canvas.height,
      detW,
      detH,
      this.doc
    );
    const tensorDet = new motor.ort.Tensor(
      'float32',
      criarTensorDet(pixelsDet, detW, detH),
      [1, 3, detH, detW]
    );
    const detInputName = motor.detSession.inputNames[0]!;
    const detOutputName = motor.detSession.outputNames[0]!;
    const detSaida = await motor.detSession.run({ [detInputName]: tensorDet });
    const probMap = detSaida[detOutputName]!.data;

    const caixas = extrairCaixasTexto(probMap, detW, detH, canvas.width, canvas.height);
    const linhasCaixas = ordenarCaixasLeitura(caixas);
    if (linhasCaixas.length === 0) {
      return '';
    }

    const totalCaixas = caixas.length;
    let processadas = 0;
    const linhasReconhecidas: LinhaReconhecida[] = [];
    const recInputName = motor.recSession.inputNames[0]!;
    const recOutputName = motor.recSession.outputNames[0]!;

    for (const linha of linhasCaixas) {
      const trechos: string[] = [];
      let y0Linha = linha[0]!.y0;
      let y1Linha = linha[0]!.y1;

      for (const caixa of linha) {
        if (caixa.y0 < y0Linha) y0Linha = caixa.y0;
        if (caixa.y1 > y1Linha) y1Linha = caixa.y1;

        const sw = Math.max(1, caixa.x1 - caixa.x0);
        const sh = Math.max(1, caixa.y1 - caixa.y0);
        const recW = Math.max(
          REC_IMG_HEIGHT,
          Math.min(REC_MAX_WIDTH, Math.round(sw * (REC_IMG_HEIGHT / sh)))
        );

        const pixelsRec = extrairPixelsRedimensionados(
          canvas,
          caixa.x0,
          caixa.y0,
          sw,
          sh,
          recW,
          REC_IMG_HEIGHT,
          this.doc
        );
        const tensorRec = new motor.ort.Tensor(
          'float32',
          criarTensorRec(pixelsRec, recW, REC_IMG_HEIGHT),
          [1, 3, REC_IMG_HEIGHT, recW]
        );
        const recSaida = await motor.recSession.run({ [recInputName]: tensorRec });
        const output = recSaida[recOutputName]!;
        const seqLen = output.dims[1]!;
        const numClasses = output.dims[2]!;
        const { texto, confianca } = decodificarCtc(
          output.data,
          seqLen,
          numClasses,
          motor.dicionario
        );

        if (texto && confianca >= REC_MIN_CONFIDENCE) {
          trechos.push(texto);
        }

        processadas += 1;
        const pct = Math.round((processadas / totalCaixas) * 100);
        this.reportarProgresso(`Lendo imagem… ${pct}%`);
      }

      if (trechos.length > 0) {
        linhasReconhecidas.push({
          texto: trechos.join(' '),
          y0: y0Linha,
          y1: y1Linha
        });
      }
    }

    return montarTextoDeLinhas(linhasReconhecidas);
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
