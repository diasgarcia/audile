import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import {
  PreprocessedImage,
  TesseractLoggerInfo,
  TesseractWorker
} from '../models/reading.model';
import {
  IMAGE_PREPROCESSOR_TOKEN,
  OCR_IDLE_TIMEOUT_MS,
  TESSERACT_LOADER_TOKEN
} from '../tokens/browser.tokens';

export const TESSDATA_BEST_LANG_PATH = 'https://tessdata.projectnaptha.com/4.0.0_best';
export const TESSDATA_BEST_CACHE_PATH = 'tessdata-best';

@Injectable({ providedIn: 'root' })
export class OcrService implements OnDestroy {
  private readonly carregarTesseract = inject(TESSERACT_LOADER_TOKEN);
  private readonly preprocessarImagem = inject(IMAGE_PREPROCESSOR_TOKEN);
  private readonly idleTimeoutMs = inject(OCR_IDLE_TIMEOUT_MS);

  private readonly _emAndamento = signal(false);
  readonly emAndamento = this._emAndamento.asReadonly();

  private promessaWorker: Promise<TesseractWorker> | null = null;
  private workerAtivo: TesseractWorker | null = null;
  private idiomaWorkerAtivo: string | null = null;
  private callbackProgresso: ((mensagem: string) => void) | null = null;
  private timerLimpador: ReturnType<typeof setTimeout> | null = null;

  async extrairTexto(
    arquivoOuBlob: Blob,
    aoProgredir?: (mensagem: string) => void,
    ocrLang = 'por'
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
      try {
        imagemPreparada = await this.preprocessarImagem(arquivoOuBlob);
      } catch {
        imagemPreparada = null;
      }

      const worker = await this.obterWorker(ocrLang);
      this.reportarProgresso('Lendo imagem…');

      const entrada: Blob | HTMLCanvasElement = imagemPreparada
        ? imagemPreparada.canvas
        : arquivoOuBlob;
      const resultado = await worker.recognize(entrada);
      return resultado.data?.text ?? '';
    } finally {
      imagemPreparada?.liberar();
      this.callbackProgresso = null;
      this._emAndamento.set(false);
      if (this.workerAtivo || this.promessaWorker) {
        this.agendarLimpador();
      }
    }
  }

  async encerrarWorker(): Promise<void> {
    this.cancelarLimpador();
    const worker = this.workerAtivo;
    this.workerAtivo = null;
    this.promessaWorker = null;
    this.idiomaWorkerAtivo = null;

    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Ignora falha ao encerrar worker já finalizado.
      }
    }
  }

  ngOnDestroy(): void {
    void this.encerrarWorker();
  }

  private async obterWorker(ocrLang: string): Promise<TesseractWorker> {
    if (this.promessaWorker && this.idiomaWorkerAtivo === ocrLang) {
      return this.promessaWorker;
    }

    if (this.promessaWorker) {
      await this.encerrarWorker();
    }

    this.idiomaWorkerAtivo = ocrLang;
    this.promessaWorker = this.carregarTesseract()
      .then(async (tesseract) => {
        const worker = await tesseract.createWorker(ocrLang, 1, {
          langPath: TESSDATA_BEST_LANG_PATH,
          cachePath: TESSDATA_BEST_CACHE_PATH,
          logger: (info) => this.aoReceberLog(info)
        });
        await worker.setParameters({
          preserve_interword_spaces: '1',
          user_defined_dpi: '300'
        });
        this.workerAtivo = worker;
        return worker;
      })
      .catch((erro: unknown) => {
        this.promessaWorker = null;
        this.workerAtivo = null;
        this.idiomaWorkerAtivo = null;
        throw erro;
      });

    return this.promessaWorker;
  }

  private aoReceberLog(info: TesseractLoggerInfo): void {
    if (info.status === 'recognizing text' && typeof info.progress === 'number') {
      const pct = Math.round(info.progress * 100);
      this.reportarProgresso(`Lendo imagem… ${pct}%`);
    } else if (
      info.status === 'loading tesseract core' ||
      info.status === 'loading language traineddata' ||
      info.status === 'initializing api'
    ) {
      this.reportarProgresso('Carregando OCR…');
    }
  }

  private reportarProgresso(mensagem: string): void {
    this.callbackProgresso?.(mensagem);
  }

  private agendarLimpador(): void {
    this.cancelarLimpador();
    this.timerLimpador = setTimeout(() => {
      void this.encerrarWorker();
    }, this.idleTimeoutMs);
  }

  private cancelarLimpador(): void {
    if (this.timerLimpador !== null) {
      clearTimeout(this.timerLimpador);
      this.timerLimpador = null;
    }
  }
}
