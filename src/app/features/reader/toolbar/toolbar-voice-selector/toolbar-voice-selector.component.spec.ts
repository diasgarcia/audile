import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { ToolbarVoiceSelectorComponent } from './toolbar-voice-selector.component';

describe('ToolbarVoiceSelectorComponent', () => {
  it('deve exibir voz ativa, contador, alternar lista e emitir URI ou nome da voz selecionada', () => {
    // Arrange
    const voz1 = {
      name: 'Microsoft Francisca Online (Natural) - Portuguese (Brazil)',
      voiceURI: 'uri-francisca'
    } as SpeechSynthesisVoice;
    const voz2 = { name: 'Antonio', voiceURI: '' } as SpeechSynthesisVoice;
    TestBed.configureTestingModule({
      imports: [ToolbarVoiceSelectorComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarVoiceSelectorComponent);
    const onAlternar = vi.fn();
    const selecionadas: string[] = [];
    fixture.componentInstance.alternar.subscribe(onAlternar);
    fixture.componentInstance.vozSelecionada.subscribe((uri) => selecionadas.push(uri));

    fixture.componentRef.setInput('aberto', false);
    fixture.componentRef.setInput('menuPreferenciasAberto', false);
    fixture.componentRef.setInput('vozesDisponiveis', [voz1, voz2]);
    fixture.componentRef.setInput('vozAtiva', null);
    fixture.detectChanges();

    const btnVoice = fixture.nativeElement.querySelector('#btn-voice') as HTMLButtonElement;
    const drawer = fixture.nativeElement.querySelector('.voice-drawer') as HTMLElement;

    // Act
    const nomeVazio = btnVoice.getAttribute('data-name');
    const countInicial = btnVoice.getAttribute('data-count');
    expect(btnVoice.getAttribute('tabindex')).toBe('-1');
    expect(drawer.classList.contains('is-open')).toBe(false);

    fixture.componentRef.setInput('menuPreferenciasAberto', true);
    fixture.componentRef.setInput('aberto', true);
    fixture.detectChanges();
    btnVoice.click();

    const itens = Array.from(
      fixture.nativeElement.querySelectorAll('.voice-item')
    ) as HTMLButtonElement[];
    itens[0]!.click();
    itens[1]!.click();

    fixture.componentRef.setInput('vozAtiva', voz2);
    fixture.detectChanges();
    const selecionadaSemUri = itens[1]!.classList.contains('is-selected');

    fixture.componentRef.setInput('vozAtiva', voz1);
    fixture.detectChanges();

    // Assert
    expect(nomeVazio).toBe('');
    expect(countInicial).toBe('1/2');
    expect(btnVoice.getAttribute('tabindex')).toBeNull();
    expect(btnVoice.getAttribute('data-name')).toBe('Francisca');
    expect(btnVoice.getAttribute('data-count')).toBe('1/2');
    expect(drawer.classList.contains('is-open')).toBe(true);
    expect(itens[0]?.getAttribute('tabindex')).toBeNull();
    expect(selecionadaSemUri).toBe(true);
    expect(itens[0]?.classList.contains('is-selected')).toBe(true);
    expect(onAlternar).toHaveBeenCalledTimes(1);
    expect(selecionadas).toEqual(['uri-francisca', 'Antonio']);
  });
});
