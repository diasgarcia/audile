import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import {
  PdfInfo,
  PdfLoadingTaskLike,
  PdfPageLike,
  PdfPageRange,
  PdfTextItemLike
} from '../../models/reading.model';
import { PDF_JS_LOADER_TOKEN } from '../../tokens/browser.tokens';
import { OcrService } from '../ocr/ocr.service';

export const MAX_PAGINAS_DIRETO_PDF = 15;
export const MAX_PAGINAS_OCR_PDF = 20;
const PAGINAS_AMOSTRA_TEXTO = 3;
const ESCALA_RENDER_OCR = 2;

export function ehArquivoPdf(arquivo: Pick<File, 'type' | 'name'>): boolean {
  return arquivo.type === 'application/pdf' || arquivo.name.toLowerCase().endsWith('.pdf');
}

export function extrairTextoDaPagina(itens: readonly PdfTextItemLike[]): string {
  let texto = '';

  for (const item of itens) {
    if (typeof item.str === 'string') {
      texto += item.str;
    }
    if (item.hasEOL) {
      texto += '\n';
    } else if (item.str && !item.str.endsWith(' ')) {
      texto += ' ';
    }
  }

  return texto.trim();
}

async function renderizarPaginaParaBlob(pagina: PdfPageLike, doc: Document): Promise<Blob> {
  const viewport = pagina.getViewport({ scale: ESCALA_RENDER_OCR });
  const canvas = doc.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto 2D indisponível para renderizar o PDF.');
    }

    await pagina.render({ canvas, canvasContext: ctx, viewport }).promise;
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Não foi possível renderizar a página do PDF.'));
          }
        },
        'image/png'
      );
    });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

@Injectable({ providedIn: 'root' })
export class PdfService {
  private readonly carregarPdfJs = inject(PDF_JS_LOADER_TOKEN);
  private readonly ocr = inject(OcrService);
  private readonly doc = inject(DOCUMENT);

  private readonly _emAndamento = signal(false);
  readonly emAndamento = this._emAndamento.asReadonly();

  async inspecionar(arquivo: File): Promise<PdfInfo> {
    const tarefa = await this.abrirTarefa(arquivo);

    try {
      const documento = await tarefa.promise;
      const totalPaginas = documento.numPages;
      const limiteAmostra = Math.min(PAGINAS_AMOSTRA_TEXTO, totalPaginas);
      let temTexto = false;

      for (let numero = 1; numero <= limiteAmostra; numero += 1) {
        const pagina = await documento.getPage(numero);
        try {
          const conteudo = await pagina.getTextContent();
          if (extrairTextoDaPagina(conteudo.items).length > 0) {
            temTexto = true;
            break;
          }
        } finally {
          pagina.cleanup?.();
        }
      }

      return {
        arquivo,
        totalPaginas,
        escaneado: !temTexto
      };
    } finally {
      await tarefa.destroy();
    }
  }

  async extrairTexto(
    arquivo: File,
    intervalo: PdfPageRange,
    aoProgredir?: (mensagem: string) => void
  ): Promise<string> {
    if (this._emAndamento()) {
      throw new Error('Aguarde a leitura do PDF atual terminar…');
    }

    this._emAndamento.set(true);
    try {
      const tarefa = await this.abrirTarefa(arquivo);
      try {
        const documento = await tarefa.promise;
        const inicio = Math.max(1, Math.min(intervalo.inicio, documento.numPages));
        const fim = Math.max(inicio, Math.min(intervalo.fim, documento.numPages));
        const total = fim - inicio + 1;
        const permitirOcr = total <= MAX_PAGINAS_OCR_PDF;
        const paginasTexto: string[] = [];

        for (let numero = inicio; numero <= fim; numero += 1) {
          const atual = numero - inicio + 1;
          const texto = await this.extrairPagina(
            await documento.getPage(numero),
            atual,
            total,
            permitirOcr,
            aoProgredir
          );
          if (texto) {
            paginasTexto.push(texto);
          }
        }

        return paginasTexto.join('\n\n');
      } finally {
        await tarefa.destroy();
      }
    } finally {
      this._emAndamento.set(false);
    }
  }

  private async abrirTarefa(arquivo: File): Promise<PdfLoadingTaskLike> {
    const pdfjs = await this.carregarPdfJs();
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    return pdfjs.getDocument({ data: bytes });
  }

  private async extrairPagina(
    pagina: PdfPageLike,
    atual: number,
    total: number,
    permitirOcr: boolean,
    aoProgredir?: (mensagem: string) => void
  ): Promise<string> {
    try {
      aoProgredir?.(`Lendo PDF… ${atual}/${total}`);
      const conteudo = await pagina.getTextContent();
      const textoNativo = extrairTextoDaPagina(conteudo.items);
      if (textoNativo) {
        return textoNativo;
      }

      if (!permitirOcr) {
        return '';
      }

      const blob = await renderizarPaginaParaBlob(pagina, this.doc);
      return await this.ocr.extrairTexto(blob, (msg) =>
        aoProgredir?.(`PDF ${atual}/${total} · ${msg}`)
      );
    } finally {
      pagina.cleanup?.();
    }
  }
}
