import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { ReadingLanguageCode } from '../../../core/models/reading.model';
import { ToolbarComponent } from './toolbar.component';

describe('ToolbarComponent', () => {
  it('deve renderizar controles principais e drawers recolhidos sem nós de texto no DOM', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    fixture.componentRef.setInput('speechSuportado', true);
    fixture.componentRef.setInput('estadoLeitura', 'idle');
    fixture.componentRef.setInput('velocidade', 1.25);
    fixture.componentRef.setInput('idioma', 'pt-BR');
    fixture.componentRef.setInput('tema', 'dark');
    fixture.componentRef.setInput('tamanhoFonte', 'md');
    fixture.componentRef.setInput('mostrarCamera', false);

    fixture.detectChanges();
    const toolbar = fixture.nativeElement.querySelector('.toolbar') as HTMLElement;
    const drawer = toolbar.querySelector('.toolbar-drawer') as HTMLElement;
    const langDrawer = toolbar.querySelector('.lang-drawer') as HTMLElement;
    const moreToggle = toolbar.querySelector('.more-toggle') as HTMLElement;
    const botoes = Array.from(toolbar.querySelectorAll('button'));

    expect(toolbar.getAttribute('aria-hidden')).toBe('true');
    expect(drawer.classList.contains('is-open')).toBe(false);
    expect(langDrawer.classList.contains('is-open')).toBe(false);
    expect(moreToggle.classList.contains('is-collapsed')).toBe(false);
    expect(botoes).toHaveLength(15); // 6 idiomas + play, speed, lang, font, theme, paste, image, clear, more
    for (const botao of botoes) {
      const clone = botao.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('svg').forEach((svg) => svg.remove());
      expect(clone.textContent?.trim()).toBe('');
    }
    expect(toolbar.querySelector('#btn-speed')?.getAttribute('data-label')).toBe('1.25x');
    expect(toolbar.querySelector('#btn-font')?.getAttribute('data-label')).toBe('A');
    expect(toolbar.querySelector('#btn-font')?.getAttribute('data-tooltip')).toBe('Fonte média');
    expect(toolbar.querySelector('#btn-theme')?.getAttribute('data-tooltip')).toBe('Tema claro');
    expect(toolbar.querySelector('#btn-lang')?.getAttribute('data-tooltip')).toBe('Idioma (PT)');
    expect(toolbar.querySelector('#btn-more')?.getAttribute('data-tooltip')).toBe('Mais opções');
    expect(toolbar.querySelector('#btn-more')?.getAttribute('tabindex')).toBeNull();
    expect(toolbar.querySelector('#btn-play')?.getAttribute('data-tooltip')).toBe('Ler agora');
    expect(toolbar.querySelector('#btn-paste')?.getAttribute('tabindex')).toBe('-1');
    expect(toolbar.querySelector('.lang-option')?.getAttribute('tabindex')).toBe('-1');
  });

  it('deve expandir sanfona ocultando botão de menu e recolher ao acionar botões', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    const comp = fixture.componentInstance;

    const onPlay = vi.fn();
    const onStop = vi.fn();
    const onSpeed = vi.fn();
    const onTheme = vi.fn();
    const onFont = vi.fn();
    const onPaste = vi.fn();
    const onClear = vi.fn();
    comp.alternarLeitura.subscribe(onPlay);
    comp.pararLeitura.subscribe(onStop);
    comp.alternarVelocidade.subscribe(onSpeed);
    comp.alternarTema.subscribe(onTheme);
    comp.alternarTamanhoFonte.subscribe(onFont);
    comp.colar.subscribe(onPaste);
    comp.limpar.subscribe(onClear);

    fixture.componentRef.setInput('speechSuportado', true);
    fixture.componentRef.setInput('estadoLeitura', 'playing');
    fixture.componentRef.setInput('velocidade', 1);
    fixture.componentRef.setInput('idioma', 'pt-BR');
    fixture.componentRef.setInput('tema', 'light');
    fixture.componentRef.setInput('tamanhoFonte', 'sm');
    fixture.componentRef.setInput('mostrarCamera', false);
    fixture.detectChanges();

    const btnPlay = fixture.nativeElement.querySelector('#btn-play') as HTMLButtonElement;
    const btnStop = fixture.nativeElement.querySelector('#btn-stop') as HTMLButtonElement;
    const btnSpeed = fixture.nativeElement.querySelector('#btn-speed') as HTMLButtonElement;
    const btnMore = fixture.nativeElement.querySelector('#btn-more') as HTMLButtonElement;
    const btnFont = fixture.nativeElement.querySelector('#btn-font') as HTMLButtonElement;
    const btnTheme = fixture.nativeElement.querySelector('#btn-theme') as HTMLButtonElement;
    const btnPaste = fixture.nativeElement.querySelector('#btn-paste') as HTMLButtonElement;
    const btnClear = fixture.nativeElement.querySelector('#btn-clear') as HTMLButtonElement;
    const drawer = fixture.nativeElement.querySelector('.toolbar-drawer') as HTMLElement;
    const moreToggle = fixture.nativeElement.querySelector('.more-toggle') as HTMLElement;

    btnPlay.click();
    btnStop.click();
    btnSpeed.click();

    btnMore.click();
    fixture.detectChanges();
    expect(drawer.classList.contains('is-open')).toBe(true);
    expect(moreToggle.classList.contains('is-collapsed')).toBe(true);
    expect(btnMore.getAttribute('tabindex')).toBe('-1');
    expect(btnPaste.getAttribute('tabindex')).toBeNull();
    expect(btnFont.getAttribute('data-label')).toBe('A-');
    expect(btnFont.getAttribute('data-tooltip')).toBe('Fonte pequena');
    expect(btnTheme.getAttribute('data-tooltip')).toBe('Tema escuro');

    btnFont.click();
    btnTheme.click();
    expect(onFont).toHaveBeenCalledTimes(1);
    expect(onTheme).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('tamanhoFonte', 'lg');
    fixture.detectChanges();
    expect(btnFont.getAttribute('data-label')).toBe('A+');
    expect(btnFont.getAttribute('data-tooltip')).toBe('Fonte grande');

    btnPaste.click();
    fixture.detectChanges();
    expect(drawer.classList.contains('is-open')).toBe(false);
    expect(moreToggle.classList.contains('is-collapsed')).toBe(false);

    btnMore.click();
    fixture.detectChanges();
    btnClear.click();
    fixture.detectChanges();

    expect(btnPlay.getAttribute('data-tooltip')).toBe('Pausar');
    expect(btnPlay.classList.contains('is-active')).toBe(true);
    expect(btnStop).not.toBeNull();
    expect(drawer.classList.contains('is-open')).toBe(false);
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onSpeed).toHaveBeenCalledTimes(1);
    expect(onPaste).toHaveBeenCalledTimes(1);
    expect(onClear).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('estadoLeitura', 'paused');
    fixture.detectChanges();

    expect(btnPlay.getAttribute('data-tooltip')).toBe('Retomar');
  });

  it('deve ocultar controles de leitura quando speechSuportado for false e manter sanfona acessível', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    fixture.componentRef.setInput('speechSuportado', false);
    fixture.componentRef.setInput('estadoLeitura', 'idle');
    fixture.componentRef.setInput('velocidade', 1);
    fixture.componentRef.setInput('idioma', 'en-US');
    fixture.componentRef.setInput('tema', 'dark');
    fixture.componentRef.setInput('tamanhoFonte', 'md');
    fixture.componentRef.setInput('mostrarCamera', false);

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#btn-play')).toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-stop')).toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-speed')).toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-more')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-lang')?.getAttribute('data-tooltip')).toBe(
      'Idioma (EN)'
    );
    expect(fixture.nativeElement.querySelector('#btn-paste')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-image')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#btn-clear')).not.toBeNull();
  });

  it('deve expandir idiomas na própria barra em sanfona vertical, fechar ao clicar fora e emitir idiomaAlterado', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    const comp = fixture.componentInstance;
    const idiomasSelecionados: ReadingLanguageCode[] = [];
    comp.idiomaAlterado.subscribe((codigo) => idiomasSelecionados.push(codigo));
    fixture.componentRef.setInput('speechSuportado', true);
    fixture.componentRef.setInput('estadoLeitura', 'idle');
    fixture.componentRef.setInput('velocidade', 1);
    fixture.componentRef.setInput('idioma', 'pt-BR');
    fixture.componentRef.setInput('tema', 'dark');
    fixture.componentRef.setInput('tamanhoFonte', 'md');
    fixture.componentRef.setInput('mostrarCamera', false);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    try {
      const btnMore = fixture.nativeElement.querySelector('#btn-more') as HTMLButtonElement;
      const btnLang = fixture.nativeElement.querySelector('#btn-lang') as HTMLButtonElement;
      const drawer = fixture.nativeElement.querySelector('.toolbar-drawer') as HTMLElement;
      const langDrawer = fixture.nativeElement.querySelector('.lang-drawer') as HTMLElement;
      const opcoes = Array.from(
        fixture.nativeElement.querySelectorAll('.lang-option')
      ) as HTMLButtonElement[];

      document.body.click();
      expect(drawer.classList.contains('is-open')).toBe(false);
      expect(langDrawer.classList.contains('is-open')).toBe(false);

      btnMore.click();
      fixture.detectChanges();
      btnLang.click();
      fixture.detectChanges();

      expect(langDrawer.classList.contains('is-open')).toBe(true);
      expect(opcoes).toHaveLength(6);
      expect(opcoes[0]?.getAttribute('data-code')).toBe('PT');
      expect(opcoes[0]?.getAttribute('data-name')).toBe('Português');
      expect(opcoes[0]?.getAttribute('tabindex')).toBeNull();
      for (const opcao of opcoes) {
        expect(opcao.textContent?.trim()).toBe('');
      }

      btnLang.click();
      fixture.detectChanges();
      expect(langDrawer.classList.contains('is-open')).toBe(false);

      btnLang.click();
      fixture.detectChanges();
      expect(langDrawer.classList.contains('is-open')).toBe(true);

      document.body.click();
      fixture.detectChanges();
      expect(langDrawer.classList.contains('is-open')).toBe(false);
      expect(drawer.classList.contains('is-open')).toBe(false);

      btnMore.click();
      fixture.detectChanges();
      btnLang.click();
      fixture.detectChanges();
      opcoes[1]!.click();
      fixture.detectChanges();

      expect(idiomasSelecionados).toEqual(['en-US']);
      expect(langDrawer.classList.contains('is-open')).toBe(false);
      expect(drawer.classList.contains('is-open')).toBe(false);
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('deve abrir seletor ao clicar no botão de imagem e recolher sanfona emitindo imagemSelecionada', () => {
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
    fixture.componentRef.setInput('idioma', 'pt-BR');
    fixture.componentRef.setInput('tema', 'dark');
    fixture.componentRef.setInput('tamanhoFonte', 'md');
    fixture.componentRef.setInput('mostrarCamera', false);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#btn-more') as HTMLButtonElement).click();
    fixture.detectChanges();
    const btnImage = fixture.nativeElement.querySelector('#btn-image') as HTMLButtonElement;
    const inputImage = fixture.nativeElement.querySelector('#input-image') as HTMLInputElement;
    const drawer = fixture.nativeElement.querySelector('.toolbar-drawer') as HTMLElement;
    const clickSpy = vi.spyOn(inputImage, 'click');
    const arquivo = new File(['png'], 'print.png', { type: 'image/png' });

    expect(fixture.nativeElement.querySelector('#btn-camera')).toBeNull();

    btnImage.click();
    fixture.detectChanges();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(drawer.classList.contains('is-open')).toBe(false);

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

  it('deve exibir botão de câmera na sanfona quando mostrarCamera for true sem nós de texto no DOM', () => {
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
    fixture.componentRef.setInput('idioma', 'pt-BR');
    fixture.componentRef.setInput('tema', 'dark');
    fixture.componentRef.setInput('tamanhoFonte', 'md');
    fixture.componentRef.setInput('mostrarCamera', true);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#btn-more') as HTMLButtonElement).click();
    fixture.detectChanges();
    const btnCamera = fixture.nativeElement.querySelector('#btn-camera') as HTMLButtonElement;
    const inputCamera = fixture.nativeElement.querySelector('#input-camera') as HTMLInputElement;
    const drawer = fixture.nativeElement.querySelector('.toolbar-drawer') as HTMLElement;
    const clickSpy = vi.spyOn(inputCamera, 'click');
    const foto = new File(['jpg'], 'livro.jpg', { type: 'image/jpeg' });

    const clone = btnCamera.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('svg').forEach((svg) => svg.remove());
    expect(clone.textContent?.trim()).toBe('');
    expect(inputCamera.getAttribute('capture')).toBe('environment');

    btnCamera.click();
    fixture.detectChanges();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(drawer.classList.contains('is-open')).toBe(false);

    Object.defineProperty(inputCamera, 'files', {
      configurable: true,
      value: { item: () => foto }
    });
    inputCamera.dispatchEvent(new Event('change'));
    expect(imagens).toEqual([foto]);
  });
});
