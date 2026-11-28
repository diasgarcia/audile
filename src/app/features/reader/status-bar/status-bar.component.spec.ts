import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { StatusBarComponent } from './status-bar.component';

describe('StatusBarComponent', () => {
  it('deve exibir mensagem de status e estatísticas mantendo aria-hidden', () => {
    TestBed.configureTestingModule({
      imports: [StatusBarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(StatusBarComponent);
    fixture.componentRef.setInput('mensagemStatus', 'Lendo imagem… 80%');
    fixture.componentRef.setInput('textoEstatisticas', '10 palavras • ~4s');

    fixture.detectChanges();
    const statusEl = fixture.nativeElement.querySelector('#status') as HTMLElement;
    const statsEl = fixture.nativeElement.querySelector('#stats') as HTMLElement;

    expect(statusEl.getAttribute('aria-hidden')).toBe('true');
    expect(statsEl.getAttribute('aria-hidden')).toBe('true');
    expect(statusEl.textContent).toBe('Lendo imagem… 80%');
    expect(statsEl.textContent).toBe('10 palavras • ~4s');
  });
});
