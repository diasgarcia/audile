import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { PageScrubberComponent } from './page-scrubber.component';

function criarPointerEvent(tipo: string, pointerId: number, clientX: number): PointerEvent {
  const evento = new Event(tipo, { bubbles: true, cancelable: true }) as PointerEvent;
  Object.defineProperty(evento, 'pointerId', { value: pointerId });
  Object.defineProperty(evento, 'clientX', { value: clientX });
  return evento;
}

describe('PageScrubberComponent', () => {
  it('deve renderizar progresso sem nós de texto, suportar clique/arraste e respeitar trava', () => {
    // Arrange
    TestBed.configureTestingModule({
      imports: [PageScrubberComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(PageScrubberComponent);
    const selecoes: number[] = [];
    const estadosArraste: boolean[] = [];
    fixture.componentInstance.selecionar.subscribe((pos) => selecoes.push(pos));
    fixture.componentInstance.arrastandoAlterado.subscribe((v) => estadosArraste.push(v));

    fixture.componentRef.setInput('posicao', 0);
    fixture.componentRef.setInput('maxPosicao', 0);
    fixture.componentRef.setInput('rotulo', '1/1');
    fixture.componentRef.setInput('travado', false);
    fixture.detectChanges();

    const scrubber = fixture.nativeElement.querySelector('#page-scrubber') as HTMLDivElement;
    const track = fixture.nativeElement.querySelector('.scrubber-track') as HTMLDivElement;
    const badge = fixture.nativeElement.querySelector('.scrubber-badge') as HTMLSpanElement;

    expect(scrubber.getAttribute('aria-hidden')).toBe('true');
    expect(scrubber.textContent?.trim()).toBe('');
    expect(badge.getAttribute('data-label')).toBe('1/1');
    expect(badge.style.left).toBe('0%');

    // Atualiza para 5 stops (0..4) e testa rect zerado
    fixture.componentRef.setInput('posicao', 2);
    fixture.componentRef.setInput('maxPosicao', 4);
    fixture.componentRef.setInput('rotulo', '3/5');
    fixture.detectChanges();
    expect(badge.style.left).toBe('50%');

    track.getBoundingClientRect = () =>
      ({ left: 100, top: 0, right: 100, bottom: 6, width: 0, height: 6 }) as DOMRect;
    scrubber.dispatchEvent(criarPointerEvent('pointerdown', 1, 150));
    scrubber.dispatchEvent(criarPointerEvent('pointerup', 1, 150));
    expect(selecoes).toEqual([]);

    // Rect real (width=200): clique em 50% -> pos 2; move sem mudar pos é deduplicado; move para 100% -> pos 4
    track.getBoundingClientRect = () =>
      ({ left: 100, top: 0, right: 300, bottom: 6, width: 200, height: 6 }) as DOMRect;
    const captureSpy = vi.fn();
    scrubber.setPointerCapture = captureSpy;

    // Move/up com pointerId desconhecido são ignorados
    scrubber.dispatchEvent(criarPointerEvent('pointermove', 99, 200));
    scrubber.dispatchEvent(criarPointerEvent('pointerup', 99, 200));

    // Act — clique + arraste + soltar
    scrubber.dispatchEvent(criarPointerEvent('pointerdown', 2, 200));
    fixture.detectChanges();
    expect(scrubber.classList.contains('is-dragging')).toBe(true);

    scrubber.dispatchEvent(criarPointerEvent('pointermove', 2, 205)); // mesma pos 2 (deduplicado)
    scrubber.dispatchEvent(criarPointerEvent('pointermove', 2, 350)); // clamped 100% -> pos 4
    scrubber.dispatchEvent(criarPointerEvent('pointerup', 2, 350));
    fixture.detectChanges();

    // Sem setPointerCapture funciona igual; quando travado, ignora pointerdown
    scrubber.setPointerCapture = undefined as unknown as typeof scrubber.setPointerCapture;
    scrubber.dispatchEvent(criarPointerEvent('pointerdown', 3, 50)); // clamped 0% -> pos 0
    scrubber.dispatchEvent(criarPointerEvent('pointercancel', 3, 50));

    fixture.componentRef.setInput('travado', true);
    fixture.detectChanges();
    scrubber.dispatchEvent(criarPointerEvent('pointerdown', 4, 250));

    // Assert
    expect(captureSpy).toHaveBeenCalledWith(2);
    expect(scrubber.classList.contains('is-dragging')).toBe(false);
    expect(scrubber.classList.contains('is-locked')).toBe(true);
    expect(estadosArraste).toEqual([true, false, true, false, true, false]);
    expect(selecoes).toEqual([2, 4, 0]);
  });
});
