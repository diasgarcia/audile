import { computed, inject, Injectable, signal } from '@angular/core';
import { PdfInfo, PdfPageRange } from '../../models/reading.model';
import { WINDOW_TOKEN } from '../../tokens/browser.tokens';
import {
  ehArquivoMarkdown,
  ehArquivoTexto,
  lerTextoArquivo,
  limparMarkdown,
  tratarTexto
} from '../../utils/text/text.util';
import { OcrService } from '../ocr/ocr.service';
import { ehArquivoPdf, MAX_PAGINAS_DIRETO_PDF, PdfService } from '../pdf/pdf.service';
import { StatusService } from '../status/status.service';

export type CallbackInserirTexto = (texto: string) => void;

@Injectable({ providedIn: 'root' })
export class ImportService {
  private readonly win = inject(WINDOW_TOKEN);
  private readonly ocr = inject(OcrService);
  private readonly pdf = inject(PdfService);
  private readonly status = inject(StatusService);

  private readonly _imagensPendentes = signal<readonly Blob[]>([]);
  private readonly _pdfPendente = signal<PdfInfo | null>(null);

  readonly imagensPendentes = this._imagensPendentes.asReadonly();
  readonly pdfPendente = this._pdfPendente.asReadonly();
  readonly modalAberto = computed(
    () => this._imagensPendentes().length > 0 || this._pdfPendente() !== null
  );

  private readonly filaOcr: Blob[] = [];
  private processandoFilaOcr = false;
  private totalLoteOcr = 0;
  private processadasLoteOcr = 0;

  receberArquivos(arquivos: readonly File[], aoInserirTexto: CallbackInserirTexto): void {
    const imagens = arquivos.filter((item) => item.type.startsWith('image/'));
    if (imagens.length > 0) {
      this.abrirRecorteImagens(imagens);
      return;
    }

    const arquivosTexto = arquivos.filter((item) => ehArquivoTexto(item));
    if (arquivosTexto.length > 0) {
      void this.importarArquivosTexto(arquivosTexto, aoInserirTexto);
      return;
    }

    const arquivoPdf = arquivos.find((item) => ehArquivoPdf(item));
    if (arquivoPdf) {
      void this.abrirPdf(arquivoPdf, aoInserirTexto);
    }
  }

  abrirRecorteImagens(blobs: readonly Blob[]): void {
    if (this.pdf.emAndamento()) {
      this.status.mostrar('Aguarde a leitura atual terminar…', 2500);
      return;
    }
    this._imagensPendentes.set(blobs);
  }

  confirmarRecorte(blobs: readonly Blob[], aoInserirTexto: CallbackInserirTexto): void {
    this._imagensPendentes.set([]);
    this.enfileirarImagensOcr(blobs, aoInserirTexto);
  }

  cancelarRecorte(): void {
    this._imagensPendentes.set([]);
  }

  confirmarPdf(
    arquivo: File,
    intervalo: PdfPageRange,
    aoInserirTexto: CallbackInserirTexto
  ): void {
    this._pdfPendente.set(null);
    void this.processarPdf(arquivo, intervalo, aoInserirTexto);
  }

  cancelarPdf(): void {
    this._pdfPendente.set(null);
  }

  colarEvento(event: ClipboardEvent, aoInserirTexto: CallbackInserirTexto): void {
    const clipboard = event.clipboardData;
    if (!clipboard) return;

    const textoBruto = clipboard.getData('text/plain');
    if (textoBruto.trim()) {
      event.preventDefault();
      const limpo = tratarTexto(textoBruto);
      if (limpo) {
        aoInserirTexto(limpo);
      }
      return;
    }

    const items = Array.from(clipboard.items);
    const itemImagem = items.find((item) => item.type.startsWith('image/'));
    const arquivos = Array.from(clipboard.files);
    const arquivoImagem =
      itemImagem?.getAsFile() ??
      arquivos.find((arquivo) => arquivo.type.startsWith('image/')) ??
      null;

    if (arquivoImagem) {
      event.preventDefault();
      this.abrirRecorteImagens([arquivoImagem]);
    }
  }

  async colarViaBotao(
    aoInserirTexto: CallbackInserirTexto,
    aoFocar: () => void
  ): Promise<void> {
    const clipboard = this.win.navigator.clipboard;

    if (clipboard && typeof clipboard.read === 'function') {
      try {
        const items = await clipboard.read();
        for (const item of items) {
          if (item.types.includes('text/plain')) {
            const blob = await item.getType('text/plain');
            const bruto = await blob.text();
            const limpo = tratarTexto(bruto);
            if (limpo) {
              aoInserirTexto(limpo);
              return;
            }
          }
          const tipoImagem = item.types.find((tipo) => tipo.startsWith('image/'));
          if (tipoImagem) {
            const blob = await item.getType(tipoImagem);
            this.abrirRecorteImagens([blob]);
            return;
          }
        }
      } catch {
        // Fallback para readText abaixo ou aviso de atalho.
      }
    }

    if (clipboard && typeof clipboard.readText === 'function') {
      try {
        const bruto = await clipboard.readText();
        const limpo = tratarTexto(bruto);
        if (limpo) {
          aoInserirTexto(limpo);
          return;
        }
      } catch {
        // Permissão negada ou indisponível.
      }
    }

    aoFocar();
    const ehTouch =
      typeof this.win.matchMedia === 'function' &&
      this.win.matchMedia('(pointer: coarse)').matches;
    this.status.mostrar(
      ehTouch ? 'Use o ícone de imagem para ler um print' : 'Use Ctrl + V para colar',
      3000
    );
  }

  private async importarArquivosTexto(
    arquivos: readonly File[],
    aoInserirTexto: CallbackInserirTexto
  ): Promise<void> {
    try {
      const trechos: string[] = [];
      for (const arquivo of arquivos) {
        const bruto = await lerTextoArquivo(arquivo);
        const preparado = ehArquivoMarkdown(arquivo) ? limparMarkdown(bruto) : bruto;
        const limpo = tratarTexto(preparado);
        if (limpo) {
          trechos.push(limpo);
        }
      }

      if (trechos.length === 0) {
        this.status.mostrar('O arquivo está vazio', 2500);
        return;
      }

      aoInserirTexto(trechos.join('\n\n'));
      const mensagem =
        trechos.length === 1
          ? 'Texto importado do arquivo'
          : `Texto importado de ${trechos.length} arquivos`;
      this.status.mostrar(mensagem, 2000);
    } catch {
      this.status.mostrar('Erro ao ler o arquivo.', 3500);
    }
  }

  private async abrirPdf(arquivo: File, aoInserirTexto: CallbackInserirTexto): Promise<void> {
    if (this.processandoFilaOcr || this.ocr.emAndamento() || this.pdf.emAndamento()) {
      this.status.mostrar('Aguarde a leitura atual terminar…', 2500);
      return;
    }

    this.status.mostrar('Analisando PDF…');
    try {
      const info = await this.pdf.inspecionar(arquivo);
      if (
        info.totalPaginas <= 1 ||
        (!info.escaneado && info.totalPaginas <= MAX_PAGINAS_DIRETO_PDF)
      ) {
        await this.processarPdf(arquivo, { inicio: 1, fim: info.totalPaginas }, aoInserirTexto);
        return;
      }
      this.status.limpar();
      this._pdfPendente.set(info);
    } catch (erro: unknown) {
      const msg = erro instanceof Error && erro.message ? erro.message : 'Erro ao ler o PDF.';
      this.status.mostrar(msg, 3500);
    }
  }

  private async processarPdf(
    arquivo: File,
    intervalo: PdfPageRange,
    aoInserirTexto: CallbackInserirTexto
  ): Promise<void> {
    try {
      const bruto = await this.pdf.extrairTexto(arquivo, intervalo, (msg) =>
        this.status.mostrar(msg)
      );
      const limpo = tratarTexto(bruto);
      if (limpo) {
        aoInserirTexto(limpo);
        this.status.mostrar('Texto extraído do PDF', 2000);
      } else {
        this.status.mostrar('Nenhum texto encontrado no PDF', 2500);
      }
    } catch (erro: unknown) {
      const msg = erro instanceof Error && erro.message ? erro.message : 'Erro ao ler o PDF.';
      this.status.mostrar(msg, 3500);
    }
  }

  private enfileirarImagensOcr(
    blobs: readonly Blob[],
    aoInserirTexto: CallbackInserirTexto
  ): void {
    if (blobs.length === 0) return;

    this.filaOcr.push(...blobs);
    this.totalLoteOcr += blobs.length;
    if (!this.processandoFilaOcr) {
      void this.drenarFilaOcr(aoInserirTexto);
    }
  }

  private async drenarFilaOcr(aoInserirTexto: CallbackInserirTexto): Promise<void> {
    this.processandoFilaOcr = true;
    let extraidas = 0;
    let falhas = 0;
    let ultimoErro = '';

    try {
      while (this.filaOcr.length > 0) {
        const blob = this.filaOcr.shift()!;
        this.processadasLoteOcr += 1;
        const indiceAtual = this.processadasLoteOcr;

        try {
          const bruto = await this.ocr.extrairTexto(blob, (msg) => {
            const textoStatus =
              this.totalLoteOcr > 1 ? `Imagem ${indiceAtual}/${this.totalLoteOcr} • ${msg}` : msg;
            this.status.mostrar(textoStatus);
          });
          const limpo = tratarTexto(bruto);
          if (limpo) {
            aoInserirTexto(limpo);
            extraidas += 1;
          }
        } catch (erro: unknown) {
          falhas += 1;
          ultimoErro =
            erro instanceof Error && erro.message ? erro.message : 'Erro ao ler a imagem.';
        }
      }

      this.exibirResumoLoteOcr(this.totalLoteOcr, extraidas, falhas, ultimoErro);
    } finally {
      this.processandoFilaOcr = false;
      this.totalLoteOcr = 0;
      this.processadasLoteOcr = 0;
    }
  }

  private exibirResumoLoteOcr(
    total: number,
    extraidas: number,
    falhas: number,
    ultimoErro: string
  ): void {
    if (total === 1) {
      if (falhas > 0) {
        this.status.mostrar(ultimoErro, 3500);
      } else if (extraidas > 0) {
        this.status.mostrar('Texto extraído da imagem', 2000);
      } else {
        this.status.mostrar('Nenhum texto encontrado na imagem', 2500);
      }
      return;
    }

    if (extraidas === total) {
      this.status.mostrar(`Texto extraído de ${total} imagens`, 2500);
    } else if (extraidas > 0 && falhas > 0) {
      this.status.mostrar(
        `Texto extraído de ${extraidas}/${total} imagens (${falhas} com erro)`,
        3500
      );
    } else if (extraidas > 0) {
      this.status.mostrar(`Texto extraído de ${extraidas}/${total} imagens`, 2500);
    } else if (falhas > 0) {
      this.status.mostrar('Não foi possível ler as imagens', 3500);
    } else {
      this.status.mostrar('Nenhum texto encontrado nas imagens', 2500);
    }
  }
}
