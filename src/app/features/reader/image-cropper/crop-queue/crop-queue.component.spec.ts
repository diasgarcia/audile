import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { CropQueueComponent } from './crop-queue.component';

describe('CropQueueComponent', () => {
  it('deve renderizar miniaturas com estado ativo, editado, rotação e emitir seleção', () => {
    // Arrange
    TestBed.configureTestingModule({
      imports: [CropQueueComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(CropQueueComponent);
    const selecionados: number[] = [];
    fixture.componentInstance.selecionar.subscribe((indice) => selecionados.push(indice));
    fixture.componentRef.setInput('itens', [
      { url: 'blob:1', rotacao: 0, editado: false },
      { url: 'blob:2', rotacao: 90, editado: true }
    ]);
    fixture.componentRef.setInput('indiceAtivo', 0);
    fixture.componentRef.setInput('desabilitado', false);
    fixture.detectChanges();

    const botoes = Array.from(
      fixture.nativeElement.querySelectorAll('.queue-thumb')
    ) as HTMLButtonElement[];

    // Act
    botoes[1]!.click();
    fixture.componentRef.setInput('desabilitado', true);
    fixture.detectChanges();

    // Assert
    expect(botoes).toHaveLength(2);
    expect(botoes[0]?.classList.contains('is-active')).toBe(true);
    expect(botoes[0]?.getAttribute('aria-current')).toBe('true');
    expect(botoes[1]?.classList.contains('is-edited')).toBe(true);
    expect(botoes[1]?.getAttribute('aria-current')).toBeNull();
    expect(botoes[1]?.querySelector('img')?.getAttribute('style')).toContain('rotate(90deg)');
    expect(botoes[1]?.disabled).toBe(true);
    expect(selecionados).toEqual([1]);
  });
});
