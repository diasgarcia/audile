import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { PdfInfo } from '../../../core/models/reading.model';
import { PdfRangeComponent } from './pdf-range.component';

function criarPdfRange(info: PdfInfo) {
  TestBed.configureTestingModule({
    imports: [PdfRangeComponent],
    providers: [provideZonelessChangeDetection()]
  });
  const fixture = TestBed.createComponent(PdfRangeComponent);
  fixture.componentRef.setInput('info', info);
  fixture.detectChanges();
  return fixture;
}

describe('PdfRangeComponent', () => {
  it('deve preencher intervalo completo para PDF pesquisável e confirmar intervalo editado', () => {
    const info: PdfInfo = {
      arquivo: new File(['pdf'], 'livro.pdf', { type: 'application/pdf' }),
      totalPaginas: 40,
      escaneado: false
    };
    const fixture = criarPdfRange(info);
    const confirmados: { inicio: number; fim: number }[] = [];
    fixture.componentInstance.confirmado.subscribe((valor) => confirmados.push(valor));
    const inputInicio = fixture.nativeElement.querySelector('#pdf-page-start') as HTMLInputElement;
    const inputFim = fixture.nativeElement.querySelector('#pdf-page-end') as HTMLInputElement;

    expect(fixture.nativeElement.querySelector('.pdf-title')?.textContent).toBe('PDF · 40 páginas');
    expect(fixture.nativeElement.querySelector('.pdf-hint')).toBeNull();
    expect(inputInicio.value).toBe('1');
    expect(inputFim.value).toBe('40');

    inputInicio.value = '5';
    inputInicio.dispatchEvent(new Event('input'));
    inputFim.value = '12';
    inputFim.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));

    expect(confirmados).toEqual([{ inicio: 5, fim: 12 }]);
  });

  it('deve limitar PDF escaneado a 20 páginas, bloquear envio inválido e cancelar com Escape', () => {
    const info: PdfInfo = {
      arquivo: new File(['pdf'], 'scan.pdf', { type: 'application/pdf' }),
      totalPaginas: 50,
      escaneado: true
    };
    const fixture = criarPdfRange(info);
    const confirmados: { inicio: number; fim: number }[] = [];
    const cancelou = vi.fn();
    fixture.componentInstance.confirmado.subscribe((valor) => confirmados.push(valor));
    fixture.componentInstance.cancelado.subscribe(cancelou);
    const inputFim = fixture.nativeElement.querySelector('#pdf-page-end') as HTMLInputElement;
    const btnLer = fixture.nativeElement.querySelector('.dock-btn-primary') as HTMLButtonElement;

    expect(fixture.nativeElement.querySelector('.pdf-title')?.textContent).toBe(
      'PDF escaneado · 50 páginas'
    );
    expect(inputFim.value).toBe('20');

    inputFim.value = '25';
    inputFim.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));

    expect(btnLer.disabled).toBe(true);
    expect(confirmados).toEqual([]);
    expect(cancelou).toHaveBeenCalledTimes(1);
  });
});
