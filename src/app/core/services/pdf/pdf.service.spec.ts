import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  PdfDocumentLike,
  PdfJsApi,
  PdfPageLike,
  PdfTextItemLike
} from '../../models/reading.model';
import { PDF_JS_LOADER_TOKEN } from '../../tokens/browser.tokens';
import { OcrService } from '../ocr/ocr.service';
import { ehArquivoPdf, extrairTextoDaPagina, PdfService } from './pdf.service';

function criarPaginaMock(itens: readonly PdfTextItemLike[]): PdfPageLike {
  return {
    getTextContent: vi.fn(async () => ({ items: itens })),
    getViewport: vi.fn(() => ({ width: 100, height: 150 })),
    render: vi.fn(() => ({ promise: Promise.resolve() })),
    cleanup: vi.fn()
  };
}

function criarArquivoPdfMock(nome = 'artigo.pdf'): File {
  const arquivo = new File(['%PDF-1.7'], nome, { type: 'application/pdf' });
  Object.defineProperty(arquivo, 'arrayBuffer', {
    value: vi.fn(async () => new Uint8Array([37, 80, 68, 70]).buffer)
  });
  return arquivo;
}

function criarSetupPdf(opcoes: {
  paginas: readonly PdfPageLike[];
  comCtx?: boolean;
  blobRender?: Blob | null;
  ocrTexto?: string;
}) {
  const destroy = vi.fn(async () => undefined);
  const documento: PdfDocumentLike = {
    numPages: opcoes.paginas.length,
    getPage: vi.fn(async (n: number) => opcoes.paginas[n - 1]!)
  };
  const pdfjs: PdfJsApi = {
    GlobalWorkerOptions: { workerSrc: '' },
    getDocument: vi.fn(() => ({ promise: Promise.resolve(documento), destroy }))
  };
  const loader = vi.fn(async () => pdfjs);
  const ocrMock = {
    extrairTexto: vi.fn(async (_blob: Blob, aoProgredir?: (msg: string) => void) => {
      aoProgredir?.('Lendo imagem… 50%');
      return opcoes.ocrTexto ?? 'Texto via OCR.';
    })
  };
  const blobPadrao =
    opcoes.blobRender === undefined ? new Blob(['png'], { type: 'image/png' }) : opcoes.blobRender;
  const canvasMock = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => (opcoes.comCtx === false ? null : ({} as CanvasRenderingContext2D))),
    toBlob: vi.fn((cb: BlobCallback) => cb(blobPadrao))
  } as unknown as HTMLCanvasElement;
  const docMock = {
    createElement: vi.fn(() => canvasMock)
  } as unknown as Document;

  TestBed.configureTestingModule({
    providers: [
      { provide: PDF_JS_LOADER_TOKEN, useValue: loader },
      { provide: OcrService, useValue: ocrMock },
      { provide: DOCUMENT, useValue: docMock }
    ]
  });

  const service = TestBed.inject(PdfService);
  return { service, loader, documento, destroy, ocrMock, canvasMock };
}

describe('PdfService', () => {
  it('deve identificar arquivos PDF pelo tipo MIME ou pela extensão', () => {
    const porTipo = { type: 'application/pdf', name: 'doc' };
    const porExtensao = { type: '', name: 'LIVRO.PDF' };
    const imagem = { type: 'image/png', name: 'foto.png' };

    expect(ehArquivoPdf(porTipo)).toBe(true);
    expect(ehArquivoPdf(porExtensao)).toBe(true);
    expect(ehArquivoPdf(imagem)).toBe(false);
  });

  it('deve montar texto de página preservando espaços e quebras de linha', () => {
    const itens: PdfTextItemLike[] = [
      { str: 'Olá' },
      { str: 'mundo ', hasEOL: false },
      { str: 'lindo', hasEOL: true },
      {},
      { str: 'Nova linha' }
    ];

    const texto = extrairTextoDaPagina(itens);

    expect(texto).toBe('Olá mundo lindo\nNova linha');
  });

  it('deve inspecionar PDF detectando texto até a terceira página e classificando escaneado quando vazio', async () => {
    const setupComCapa = criarSetupPdf({
      paginas: [criarPaginaMock([]), criarPaginaMock([{ str: 'Capítulo 1' }])]
    });
    const arquivo = criarArquivoPdfMock();

    const infoComTexto = await setupComCapa.service.inspecionar(arquivo);

    expect(infoComTexto).toEqual({ arquivo, totalPaginas: 2, escaneado: false });
    expect(setupComCapa.destroy).toHaveBeenCalledTimes(1);

    TestBed.resetTestingModule();
    const setupEscaneado = criarSetupPdf({
      paginas: [criarPaginaMock([]), criarPaginaMock([]), criarPaginaMock([]), criarPaginaMock([])]
    });

    const infoEscaneado = await setupEscaneado.service.inspecionar(arquivo);

    expect(infoEscaneado).toEqual({ arquivo, totalPaginas: 4, escaneado: true });
    expect(setupEscaneado.documento.getPage).toHaveBeenCalledTimes(3);
  });

  it('deve extrair texto nativo de intervalo de páginas com progresso e liberar recursos', async () => {
    const paginas = [
      criarPaginaMock([{ str: 'Página 1' }]),
      criarPaginaMock([{ str: 'Página 2' }]),
      criarPaginaMock([{ str: 'Página 3' }])
    ];
    const { service, destroy } = criarSetupPdf({ paginas });
    const progresso = vi.fn();
    const arquivo = criarArquivoPdfMock();

    const texto = await service.extrairTexto(arquivo, { inicio: 2, fim: 5 }, progresso);

    expect(texto).toBe('Página 2\n\nPágina 3');
    expect(progresso).toHaveBeenNthCalledWith(1, 'Lendo PDF… 1/2');
    expect(progresso).toHaveBeenNthCalledWith(2, 'Lendo PDF… 2/2');
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(service.emAndamento()).toBe(false);
  });

  it('deve usar OCR em página escaneada até 20 páginas e ignorar OCR acima do limite', async () => {
    const { service, ocrMock, canvasMock } = criarSetupPdf({
      paginas: [criarPaginaMock([])],
      ocrTexto: 'Extraído por OCR.'
    });
    const progresso = vi.fn();
    const arquivo = criarArquivoPdfMock();

    const textoOcr = await service.extrairTexto(arquivo, { inicio: 1, fim: 1 }, progresso);

    expect(textoOcr).toBe('Extraído por OCR.');
    expect(ocrMock.extrairTexto).toHaveBeenCalledTimes(1);
    expect(progresso).toHaveBeenCalledWith('PDF 1/1 · Lendo imagem… 50%');
    expect(canvasMock.width).toBe(0);
    expect(canvasMock.height).toBe(0);

    TestBed.resetTestingModule();
    const vinteUmaPaginas = Array.from({ length: 21 }, () => criarPaginaMock([]));
    const setupGrande = criarSetupPdf({ paginas: vinteUmaPaginas });

    const textoSemOcr = await setupGrande.service.extrairTexto(arquivo, { inicio: 1, fim: 21 });

    expect(textoSemOcr).toBe('');
    expect(setupGrande.ocrMock.extrairTexto).not.toHaveBeenCalled();
  });

  it('deve tratar erro de contexto 2D, erro no toBlob e bloquear leituras simultâneas', async () => {
    const arquivo = criarArquivoPdfMock();
    const setupSemCtx = criarSetupPdf({ paginas: [criarPaginaMock([])], comCtx: false });

    await expect(setupSemCtx.service.extrairTexto(arquivo, { inicio: 1, fim: 1 })).rejects.toThrow(
      'Contexto 2D indisponível para renderizar o PDF.'
    );

    TestBed.resetTestingModule();
    const setupSemBlob = criarSetupPdf({ paginas: [criarPaginaMock([])], blobRender: null });

    await expect(setupSemBlob.service.extrairTexto(arquivo, { inicio: 1, fim: 1 })).rejects.toThrow(
      'Não foi possível renderizar a página do PDF.'
    );

    TestBed.resetTestingModule();
    let resolverPagina!: (valor: { items: PdfTextItemLike[] }) => void;
    const paginaLenta: PdfPageLike = {
      getTextContent: vi.fn(
        () =>
          new Promise<{ items: PdfTextItemLike[] }>((resolve) => {
            resolverPagina = resolve;
          })
      ),
      getViewport: vi.fn(() => ({ width: 100, height: 100 })),
      render: vi.fn(() => ({ promise: Promise.resolve() }))
    };
    const setupConcorrente = criarSetupPdf({ paginas: [paginaLenta] });

    const emCurso = setupConcorrente.service.extrairTexto(arquivo, { inicio: 1, fim: 1 });
    await vi.waitFor(() => expect(setupConcorrente.service.emAndamento()).toBe(true));
    await expect(
      setupConcorrente.service.extrairTexto(arquivo, { inicio: 1, fim: 1 })
    ).rejects.toThrow('Aguarde a leitura do PDF atual terminar…');
    resolverPagina({ items: [{ str: 'Pronto' }] });
    const textoFinal = await emCurso;

    expect(textoFinal).toBe('Pronto');
  });
});
