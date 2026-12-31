import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  FontSizePreset,
  ReadingLanguageCode,
  TranslationRequest
} from '../../../../core/models/reading.model';
import { ToolbarSettingsComponent } from './toolbar-settings.component';

describe('ToolbarSettingsComponent', () => {
  it('deve coordenar subpainéis, fonte, tema, idiomas, vozes e tradução', () => {
    // Arrange
    const voz1 = { name: 'Francisca', voiceURI: 'uri-francisca' } as SpeechSynthesisVoice;
    const voz2 = { name: 'Antonio', voiceURI: 'uri-antonio' } as SpeechSynthesisVoice;
    TestBed.configureTestingModule({
      imports: [ToolbarSettingsComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarSettingsComponent);
    const fontes: FontSizePreset[] = [];
    const idiomas: ReadingLanguageCode[] = [];
    const vozes: string[] = [];
    const pedidos: TranslationRequest[] = [];
    const onTema = vi.fn();
    const onLayout = vi.fn();

    fixture.componentInstance.tamanhoFonteAlterado.subscribe((t) => fontes.push(t));
    fixture.componentInstance.alternarTema.subscribe(onTema);
    fixture.componentInstance.alternarLayout.subscribe(onLayout);
    fixture.componentInstance.idiomaAlterado.subscribe((i) => idiomas.push(i));
    fixture.componentInstance.vozAlterada.subscribe((v) => vozes.push(v));
    fixture.componentInstance.traduzirTexto.subscribe((p) => pedidos.push(p));

    fixture.componentRef.setInput('aberto', true);
    fixture.componentRef.setInput('idioma', 'pt-BR');
    fixture.componentRef.setInput('tema', 'dark');
    fixture.componentRef.setInput('tamanhoFonte', 'md');
    fixture.componentRef.setInput('vozesDisponiveis', [voz1, voz2]);
    fixture.componentRef.setInput('vozAtiva', voz1);
    fixture.detectChanges();

    const btnFont = fixture.nativeElement.querySelector('#btn-font') as HTMLButtonElement;
    const btnLayout = fixture.nativeElement.querySelector('#btn-layout') as HTMLButtonElement;
    const btnTheme = fixture.nativeElement.querySelector('#btn-theme') as HTMLButtonElement;
    const btnTranslate = fixture.nativeElement.querySelector('#btn-translate') as HTMLButtonElement;
    const btnVoice = fixture.nativeElement.querySelector('#btn-voice') as HTMLButtonElement;
    const opcoesIdioma = Array.from(
      fixture.nativeElement.querySelectorAll('.lang-option')
    ) as HTMLButtonElement[];

    // Act
    btnFont.click();
    btnLayout.click();
    btnTheme.click();

    btnVoice.click();
    fixture.detectChanges();
    btnTranslate.click();
    fixture.detectChanges();
    const vozFechouAoAbrirTraducao = !fixture.nativeElement
      .querySelector('.voice-drawer')
      ?.classList.contains('is-open');

    btnVoice.click();
    fixture.detectChanges();
    const traducaoFechouAoAbrirVoz = !fixture.nativeElement
      .querySelector('.translate-drawer')
      ?.classList.contains('is-open');

    (fixture.nativeElement.querySelector('.voice-item') as HTMLButtonElement).click();
    opcoesIdioma[1]!.click();
    fixture.detectChanges();

    btnTranslate.click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-translate-run') as HTMLButtonElement).click();

    fixture.componentRef.setInput('tema', 'light');
    fixture.componentRef.setInput('layout', 'paged');
    fixture.componentRef.setInput('aberto', false);
    fixture.detectChanges();

    // Assert
    expect(fontes).toEqual(['lg']);
    expect(onTema).toHaveBeenCalledTimes(1);
    expect(onLayout).toHaveBeenCalledTimes(1);
    expect(btnLayout.getAttribute('data-tooltip')).toBe('Modo rolagem');
    expect(vozFechouAoAbrirTraducao).toBe(true);
    expect(traducaoFechouAoAbrirVoz).toBe(true);
    expect(vozes).toEqual(['uri-francisca']);
    expect(idiomas).toEqual(['en-US']);
    expect(pedidos).toEqual([{ origem: 'en', destino: 'pt-BR' }]);
    expect(btnTheme.getAttribute('data-tooltip')).toBe('Tema escuro');
  });
});
