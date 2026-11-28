import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { ToolbarComponent } from './toolbar.component';

describe('ToolbarComponent', () => {
  it('deve renderizar todos os botões sem nós de texto no DOM e com aria-hidden na barra', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    fixture.componentRef.setInput('speechSuportado', true);
    fixture.componentRef.setInput('estadoLeitura', 'idle');
    fixture.componentRef.setInput('velocidade', 1.25);
    fixture.componentRef.setInput('mostrarCamera', false);

    fixture.detectChanges();
    const toolbar = fixture.nativeElement.querySelector('.toolbar') as HTMLElement;
    const botoes = Array.from(toolbar.querySelectorAll('button'));

    expect(toolbar.getAttribute('aria-hidden')).toBe('true');
    expect(botoes).toHaveLength(5); // stop fica oculto em idle
    for (const botao of botoes) {
      const clone = botao.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('svg').forEach((svg) => svg.remove());
      expect(clone.textContent?.trim()).toBe('');
    }
    expect(toolbar.querySelector('#btn-speed')?.getAttribute('data-label')).toBe('1.25x');
    expect(toolbar.querySelector('#btn-play')?.getAttribute('data-tooltip')).toBe('Ler agora');
  });

  it('deve alternar ícone/tooltip para playing e paused e emitir todos os eventos', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    const comp = fixture.componentInstance;

    const onPlay = vi.fn();
    const onStop = vi.fn();
    const onSpeed = vi.fn();
    const onPaste = vi.fn();
    const onClear = vi.fn();
    comp.alternarLeitura.subscribe(onPlay);
    comp.pararLeitura.subscribe(onStop);
    comp.alternarVelocidade.subscribe(onSpeed);
    comp.colar.subscribe(onPaste);
    comp.limpar.subscribe(onClear);

    fixture.componentRef.setInput('speechSuportado', true);
    fixture.componentRef.setInput('estadoLeitura', 'playing');
    fixture.componentRef.setInput('velocidade', 1);
    fixture.componentRef.setInput('mostrarCamera', false);
    fixture.detectChanges();

    const btnPlay = fixture.nativeElement.querySelector('#btn-play') as HTMLButtonElement;
    const btnStop = fixture.nativeElement.querySelector('#btn-stop') as HTMLButtonElement;
    const btnSpeed = fixture.nativeElement.querySelector('#btn-speed') as HTMLButtonElement;
    const btnPaste = fixture.nativeElement.querySelector('#btn-paste') as HTMLButtonElement;
    const btnClear = fixture.nativeElement.querySelector('#btn-clear') as HTMLButtonElement;

    btnPlay.click();
    btnStop.click();
    btnSpeed.click();
    btnPaste.click();
    btnClear.click();

    expect(btnPlay.getAttribute('data-tooltip')).toBe('Pausar');
    expect(btnPlay.classList.contains('is-active')).toBe(true);
    expect(btnStop).not.toBeNull();
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onSpeed).toHaveBeenCalledTimes(1);
    expect(onPaste).toHaveBeenCalledTimes(1);
    expect(onClear).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('estadoLeitura', 'paused');
    fixture.detectChanges();

    expect(btnPlay.getAttribute('data-tooltip')).toBe('Retomar');
  });

  it('deve ocultar controles de leitura quando speechSuportado for false', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    fixture.componentRef.setInput('speechSuportado', false);
    fixture.componentRef.setInput('estadoLeitura', 'idle');
    fixture.componentRef.setInput('velocidade', 1);
    fixture.componentRef.setInput('mostrarCamera', false);

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#btn-play')).toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-stop')).toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-speed')).toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-paste')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-image')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-clear')).not.toBeNull();
  });

  it('deve abrir seletor ao clicar no botão de imagem e emitir imagemSelecionada', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    const comp = fixture.componentInstance;
    const imagens: File[] = [];
    comp.imagemSelecionada.subscribe((arquivo) => imagens.push(arquivo));
    fixture.componentRef.setInput('speechSuportado', true);
    fixture.componentRef.setInput('estadoLeitura', 'idle');
    fixture.componentRef.setInput('velocidade', 1);
    fixture.componentRef.setInput('mostrarCamera', false);
    fixture.detectChanges();

    const btnImage = fixture.nativeElement.querySelector('#btn-image') as HTMLButtonElement;
    const inputImage = fixture.nativeElement.querySelector('#input-image') as HTMLInputElement;
    const clickSpy = vi.spyOn(inputImage, 'click');
    const arquivo = new File(['png'], 'print.png', { type: 'image/png' });

    btnImage.click();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('#btn-camera')).toBeNull();

    Object.defineProperty(inputImage, 'files', {
      configurable: true,
      value: { item: () => null }
    });
    inputImage.dispatchEvent(new Event('change'));
    expect(imagens).toEqual([]);

    Object.defineProperty(inputImage, 'files', {
      configurable: true,
      value: { item: () => arquivo }
    });
    inputImage.dispatchEvent(new Event('change'));
    expect(imagens).toEqual([arquivo]);
  });

  it('deve exibir botão de câmera quando mostrarCamera for true sem nós de texto no DOM', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    const comp = fixture.componentInstance;
    const imagens: File[] = [];
    comp.imagemSelecionada.subscribe((arquivo) => imagens.push(arquivo));
    fixture.componentRef.setInput('speechSuportado', true);
    fixture.componentRef.setInput('estadoLeitura', 'idle');
    fixture.componentRef.setInput('velocidade', 1);
    fixture.componentRef.setInput('mostrarCamera', true);
    fixture.detectChanges();

    const btnCamera = fixture.nativeElement.querySelector('#btn-camera') as HTMLButtonElement;
    const inputCamera = fixture.nativeElement.querySelector('#input-camera') as HTMLInputElement;
    const clickSpy = vi.spyOn(inputCamera, 'click');
    const foto = new File(['jpg'], 'livro.jpg', { type: 'image/jpeg' });

    const clone = btnCamera.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('svg').forEach((svg) => svg.remove());
    expect(clone.textContent?.trim()).toBe('');
    expect(inputCamera.getAttribute('capture')).toBe('environment');

    btnCamera.click();
    expect(clickSpy).toHaveBeenCalledTimes(1);

    Object.defineProperty(inputCamera, 'files', {
      configurable: true,
      value: { item: () => foto }
    });
    inputCamera.dispatchEvent(new Event('change'));
    expect(imagens).toEqual([foto]);
  });
});
