import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { ToolbarActionsComponent } from './toolbar-actions.component';

describe('ToolbarActionsComponent', () => {
  it('deve emitir ações do menu, abrir seletores de imagem/câmera e repassar arquivos selecionados', () => {
    // Arrange
    TestBed.configureTestingModule({
      imports: [ToolbarActionsComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarActionsComponent);
    const comp = fixture.componentInstance;

    const onAbrir = vi.fn();
    const onFechar = vi.fn();
    const onVelocidade = vi.fn();
    const onPreferencias = vi.fn();
    const onColar = vi.fn();
    const onCompartilhar = vi.fn();
    const onLimpar = vi.fn();
    const lotes: (readonly File[])[] = [];

    comp.abrirMenu.subscribe(onAbrir);
    comp.fecharMenu.subscribe(onFechar);
    comp.alternarVelocidade.subscribe(onVelocidade);
    comp.alternarPreferencias.subscribe(onPreferencias);
    comp.colar.subscribe(onColar);
    comp.compartilhar.subscribe(onCompartilhar);
    comp.limpar.subscribe(onLimpar);
    comp.arquivosSelecionados.subscribe((arquivos) => lotes.push(arquivos));

    fixture.componentRef.setInput('speechSuportado', true);
    fixture.componentRef.setInput('velocidade', 1.25);
    fixture.componentRef.setInput('menuAberto', false);
    fixture.componentRef.setInput('menuPreferenciasAberto', false);
    fixture.componentRef.setInput('mostrarCamera', false);
    fixture.detectChanges();

    // Act — fechado -> abre menu e aciona botões
    const btnSpeed = fixture.nativeElement.querySelector('#btn-speed') as HTMLButtonElement;
    expect(btnSpeed.getAttribute('tabindex')).toBe('-1');
    expect(btnSpeed.getAttribute('data-label')).toBe('1.25x');
    (fixture.nativeElement.querySelector('#btn-more') as HTMLButtonElement).click();

    fixture.componentRef.setInput('menuAberto', true);
    fixture.componentRef.setInput('menuPreferenciasAberto', true);
    fixture.componentRef.setInput('mostrarCamera', true);
    fixture.detectChanges();

    const inputImagem = fixture.nativeElement.querySelector('#input-image') as HTMLInputElement;
    const inputCamera = fixture.nativeElement.querySelector('#input-camera') as HTMLInputElement;
    const clickImagem = vi.spyOn(inputImagem, 'click');
    const clickCamera = vi.spyOn(inputCamera, 'click');

    btnSpeed.click();
    (fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement).click();
    (fixture.nativeElement.querySelector('#btn-paste') as HTMLButtonElement).click();
    (fixture.nativeElement.querySelector('#btn-image') as HTMLButtonElement).click();
    (fixture.nativeElement.querySelector('#btn-camera') as HTMLButtonElement).click();
    (fixture.nativeElement.querySelector('#btn-share') as HTMLButtonElement).click();
    (fixture.nativeElement.querySelector('#btn-clear') as HTMLButtonElement).click();

    const arquivo = new File(['png'], 'print.png', { type: 'image/png' });
    Object.defineProperty(inputImagem, 'files', { configurable: true, value: null });
    inputImagem.dispatchEvent(new Event('change'));
    Object.defineProperty(inputImagem, 'files', { configurable: true, value: [] });
    inputImagem.dispatchEvent(new Event('change'));
    Object.defineProperty(inputImagem, 'files', { configurable: true, value: [arquivo] });
    inputImagem.dispatchEvent(new Event('change'));

    // Assert
    expect(onAbrir).toHaveBeenCalledTimes(1);
    expect(onFechar).toHaveBeenCalledTimes(2);
    expect(onVelocidade).toHaveBeenCalledTimes(1);
    expect(onPreferencias).toHaveBeenCalledTimes(1);
    expect(onColar).toHaveBeenCalledTimes(1);
    expect(onCompartilhar).toHaveBeenCalledTimes(1);
    expect(onLimpar).toHaveBeenCalledTimes(1);
    expect(clickImagem).toHaveBeenCalledTimes(1);
    expect(clickCamera).toHaveBeenCalledTimes(1);
    expect(lotes).toEqual([[arquivo]]);
  });
});
