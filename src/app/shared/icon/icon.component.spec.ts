import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ICON_NAMES, IconComponent } from './icon.component';

describe('IconComponent', () => {
  it('deve renderizar todos os ícones cadastrados com tamanho, traço e aria-hidden', () => {
    // Arrange
    TestBed.configureTestingModule({
      imports: [IconComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(IconComponent);

    // Act & Assert
    for (const nome of ICON_NAMES) {
      fixture.componentRef.setInput('name', nome);
      fixture.componentRef.setInput('size', 20);
      fixture.componentRef.setInput('strokeWidth', 2);
      fixture.detectChanges();

      const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
      expect(svg).not.toBeNull();
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.getAttribute('width')).toBe('20');
      expect(svg.getAttribute('height')).toBe('20');
      expect(svg.getAttribute('stroke-width')).toBe('2');
      expect(svg.children.length).toBeGreaterThan(0);
    }

    // Fallback de nome fora da lista não renderiza paths
    fixture.componentRef.setInput('name', 'inexistente' as unknown as (typeof ICON_NAMES)[number]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('svg')?.children.length).toBe(0);
  });
});
