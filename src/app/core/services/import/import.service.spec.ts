import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { PdfInfo, PdfPageRange } from '../../models/reading.model';
import { WINDOW_TOKEN } from '../../tokens/browser.tokens';
import { OcrService } from '../ocr/ocr.service';
import { PdfService } from '../pdf/pdf.service';
import { StatusService } from '../status/status.service';
import { ImportService } from './import.service';

function criarSetupImport(opcoes?: {
  clipboard?: Partial<Clipboard>;
  ehTouch?: boolean;
}) {
  const ocrEmAndamento = signal(false);
  const ocrMock = {
    emAndamento: ocrEmAndamento.asReadonly(),
    extrairTexto: vi.fn(async (_blob: Blob, aoProgredir?: (msg: string) => void) => {
      aoProgredir?.('Lendo imagem…');
      return 'Texto OCR.';
    })
  };

  const pdfEmAndamento = signal(false);
  const pdfMock = {
    emAndamento: pdfEmAndamento.asReadonly(),
    inspecionar: vi.fn(
      async (arquivo: File): Promise<PdfInfo> => ({
        arquivo,
        totalPaginas: 2,
        escaneado: false
      })
    ),
    extrairTexto: vi.fn(
      async (_arquivo: File, _intervalo: PdfPageRange, aoProgredir?: (msg: string) => void) => {
        aoProgredir?.('Lendo PDF…');
        return 'Texto PDF.';
      }
    )
  };

  const statusMock = {
    mensagem: signal('').asReadonly(),
    mostrar: vi.fn(),
    limpar: vi.fn()
  };

  const winMock = {
    matchMedia:
      opcoes?.ehTouch === undefined
        ? undefined
        : vi.fn(() => ({ matches: Boolean(opcoes?.ehTouch) })),
    navigator: {
      clipboard: opcoes?.clipboard
    }
  } as unknown as Window;

  TestBed.configureTestingModule({
    providers: [
      ImportService,
      { provide: OcrService, useValue: ocrMock },
      { provide: PdfService, useValue: pdfMock },
      { provide: StatusService, useValue: statusMock },
      { provide: WINDOW_TOKEN, useValue: winMock }
    ]
  });

  return {
    service: TestBed.inject(ImportService),
    ocrMock,
    ocrEmAndamento,
    pdfMock,
    pdfEmAndamento,
    statusMock
  };
}

describe('ImportService', () => {
  it('deve rotear imagens para o recorte, cancelar e processar fila OCR em lote', async () => {
    // Arrange
    const { service, ocrMock, statusMock } = criarSetupImport();
    const inseridos: string[] = [];
    const img1 = new File(['a'], 'a.png', { type: 'image/png' });
    const img2 = new File(['b'], 'b.png', { type: 'image/png' });

    // Act
    service.receberArquivos([img1, img2], (t) => inseridos.push(t));
    expect(service.imagensPendentes()).toEqual([img1, img2]);
    expect(service.modalAberto()).toBe(true);

    service.cancelarRecorte();
    expect(service.imagensPendentes()).toEqual([]);
    expect(service.modalAberto()).toBe(false);

    service.confirmarRecorte([], (t) => inseridos.push(t));
    service.confirmarRecorte([img1, img2], (t) => inseridos.push(t));

    await vi.waitFor(() => {
      if (!statusMock.mostrar.mock.calls.some(([m]) => m === 'Texto extraído de 2 imagens')) {
        throw new Error('Aguardando fila OCR');
      }
    });

    // Assert
    expect(ocrMock.extrairTexto).toHaveBeenCalledTimes(2);
    expect(inseridos).toEqual(['Texto OCR.', 'Texto OCR.']);
  });

  it('deve importar arquivos txt/md e abrir seletor para PDF longo', async () => {
    // Arrange
    const { service, pdfMock, statusMock } = criarSetupImport();
    const inseridos: string[] = [];
    const md = new File(['# Titulo\n\nTexto **forte**.'], 'nota.md', { type: 'text/markdown' });
    const pdf = new File(['%PDF'], 'livro.pdf', { type: 'application/pdf' });
    pdfMock.inspecionar.mockResolvedValueOnce({
      arquivo: pdf,
      totalPaginas: 40,
      escaneado: false
    });

    // Act
    service.receberArquivos([md], (t) => inseridos.push(t));
    await vi.waitFor(() => {
      if (inseridos.length === 0) throw new Error('Aguardando md');
    });

    service.receberArquivos([pdf], (t) => inseridos.push(t));
    await vi.waitFor(() => {
      if (!service.pdfPendente()) throw new Error('Aguardando pdfPendente');
    });

    service.confirmarPdf(pdf, { inicio: 1, fim: 5 }, (t) => inseridos.push(t));
    await vi.waitFor(() => {
      if (!statusMock.mostrar.mock.calls.some(([m]) => m === 'Texto extraído do PDF')) {
        throw new Error('Aguardando PDF');
      }
    });

    // Assert
    expect(inseridos[0]).toBe('Titulo\n\nTexto forte.');
    expect(inseridos[1]).toBe('Texto PDF.');
    expect(service.pdfPendente()).toBeNull();
  });

  it('deve tratar fallback de colar via botão em ambiente touch', async () => {
    // Arrange
    const { service, statusMock } = criarSetupImport({ ehTouch: true });
    const focar = vi.fn();

    // Act
    await service.colarViaBotao(vi.fn(), focar);

    // Assert
    expect(focar).toHaveBeenCalledTimes(1);
    expect(statusMock.mostrar).toHaveBeenCalledWith(
      'Use o ícone de imagem para ler um print',
      3000
    );
  });
});
