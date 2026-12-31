import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TranslationRequest } from '../../../../core/models/reading.model';
import { ToolbarTranslateComponent } from './toolbar-translate.component';

describe('ToolbarTranslateComponent', () => {
  it('deve sincronizar destino ao abrir, bloquear pares iguais, aplicar fallback de origem e emitir tradução', () => {
    // Arrange
    TestBed.configureTestingModule({
      imports: [ToolbarTranslateComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarTranslateComponent);
    const pedidos: TranslationRequest[] = [];
    fixture.componentInstance.traduzir.subscribe((pedido) => pedidos.push(pedido));
    fixture.componentRef.setInput('aberto', false);
    fixture.componentRef.setInput('idiomaAtual', 'pt-BR');
    fixture.componentRef.setInput('traduzindo', false);
    fixture.detectChanges();

    const drawer = fixture.nativeElement.querySelector('.translate-drawer') as HTMLElement;
    const btnFrom = fixture.nativeElement.querySelector('#btn-translate-from') as HTMLButtonElement;
    const btnTo = fixture.nativeElement.querySelector('#btn-translate-to') as HTMLButtonElement;
    const btnRun = fixture.nativeElement.querySelector('#btn-translate-run') as HTMLButtonElement;

    // Act — abre painel e testa toggles de origem e destino
    expect(drawer.classList.contains('is-open')).toBe(false);
    expect(btnFrom.getAttribute('tabindex')).toBe('-1');

    fixture.componentRef.setInput('aberto', true);
    fixture.detectChanges();
    expect(drawer.classList.contains('is-open')).toBe(true);
    expect(btnFrom.getAttribute('tabindex')).toBeNull();

    btnFrom.click();
    fixture.detectChanges();
    btnFrom.click();
    fixture.detectChanges();
    btnFrom.click();
    fixture.detectChanges();

    const origens = Array.from(
      fixture.nativeElement.querySelectorAll('.translate-lang-item')
    ) as HTMLButtonElement[];
    origens.find((el) => el.getAttribute('data-name') === 'Português')!.click();
    fixture.detectChanges();
    const desabilitadoQuandoIgual = btnRun.disabled;
    (fixture.componentInstance as unknown as { confirmar: () => void }).confirmar();

    btnTo.click();
    fixture.detectChanges();
    const destinos = Array.from(
      fixture.nativeElement.querySelectorAll('.translate-lang-item')
    ) as HTMLButtonElement[];
    destinos.find((el) => el.getAttribute('data-name') === 'English')!.click();
    fixture.detectChanges();

    (
      fixture.componentInstance as unknown as { selecionarOrigem: (codigo: string) => void }
    ).selecionarOrigem('xx');
    fixture.detectChanges();
    const nomeFallback = btnFrom.getAttribute('data-name');

    (
      fixture.componentInstance as unknown as { selecionarOrigem: (codigo: string) => void }
    ).selecionarOrigem('ja');
    fixture.detectChanges();

    fixture.componentRef.setInput('traduzindo', true);
    fixture.detectChanges();
    const desabilitadoTraduzindo = btnRun.disabled;

    fixture.componentRef.setInput('traduzindo', false);
    fixture.detectChanges();
    btnRun.click();

    // Fecha painel limpa lista aberta
    btnFrom.click();
    fixture.detectChanges();
    fixture.componentRef.setInput('aberto', false);
    fixture.detectChanges();

    // Assert
    expect(desabilitadoQuandoIgual).toBe(true);
    expect(desabilitadoTraduzindo).toBe(true);
    expect(nomeFallback).toBe('xx');
    expect(pedidos).toEqual([{ origem: 'ja', destino: 'en-US' }]);
    expect(
      fixture.nativeElement.querySelector('.translate-list-drawer')?.classList.contains('is-open')
    ).toBe(false);
  });
});
