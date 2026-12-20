import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  FontSizePreset,
  ReadingLanguageCode,
  TranslationRequest
} from '../../../core/models/reading.model';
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
    const settingsDrawer = toolbar.querySelector('.settings-drawer') as HTMLElement;
    const moreToggle = toolbar.querySelector('.more-toggle') as HTMLElement;
    const botoes = Array.from(toolbar.querySelectorAll('button'));

    expect(toolbar.getAttribute('aria-hidden')).toBe('true');
    expect(drawer.classList.contains('is-open')).toBe(false);
    expect(settingsDrawer.classList.contains('is-open')).toBe(false);
    expect(moreToggle.classList.contains('is-collapsed')).toBe(false);
    expect(botoes).toHaveLength(20); // font + translate + theme + 3 controles traducao + 6 idiomas + play, speed, settings, paste, image, share, clear, more
    for (const botao of botoes) {
      const clone = botao.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('svg').forEach((svg) => svg.remove());
      expect(clone.textContent?.trim()).toBe('');
    }
    expect(toolbar.querySelector('#btn-speed')?.getAttribute('data-label')).toBe('1.25x');
    expect(toolbar.querySelector('#btn-font')?.getAttribute('data-label')).toBe('A');
    expect(toolbar.querySelector('#btn-translate')?.getAttribute('data-tooltip')).toBe('Traduzir');
    expect(toolbar.querySelector('#btn-settings')?.getAttribute('data-tooltip')).toBe('Preferências');
    expect(toolbar.querySelector('#btn-theme')?.getAttribute('data-tooltip')).toBe('Tema claro');
    expect(toolbar.querySelector('#btn-more')?.getAttribute('data-tooltip')).toBe('Mais opções');
    expect(toolbar.querySelector('#btn-more')?.getAttribute('tabindex')).toBeNull();
    expect(toolbar.querySelector('#btn-play')?.getAttribute('data-tooltip')).toBe('Ler agora');
    expect(toolbar.querySelector('#btn-paste')?.getAttribute('tabindex')).toBe('-1');
    expect(toolbar.querySelector('.lang-option')?.getAttribute('tabindex')).toBe('-1');
    expect(toolbar.querySelector('#btn-font')?.getAttribute('tabindex')).toBe('-1');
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
    const fontes: FontSizePreset[] = [];
    const onPaste = vi.fn();
    const onShare = vi.fn();
    const onClear = vi.fn();
    comp.alternarLeitura.subscribe(onPlay);
    comp.pararLeitura.subscribe(onStop);
    comp.alternarVelocidade.subscribe(onSpeed);
    comp.alternarTema.subscribe(onTheme);
    comp.tamanhoFonteAlterado.subscribe((tamanho) => fontes.push(tamanho));
    comp.colar.subscribe(onPaste);
    comp.compartilhar.subscribe(onShare);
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
    const btnSettings = fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement;
    const btnTheme = fixture.nativeElement.querySelector('#btn-theme') as HTMLButtonElement;
    const btnFont = fixture.nativeElement.querySelector('#btn-font') as HTMLButtonElement;
    const btnPaste = fixture.nativeElement.querySelector('#btn-paste') as HTMLButtonElement;
    const btnShare = fixture.nativeElement.querySelector('#btn-share') as HTMLButtonElement;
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

    btnSettings.click();
    fixture.detectChanges();
    expect(btnFont.getAttribute('data-label')).toBe('A-');
    expect(btnTheme.getAttribute('data-tooltip')).toBe('Tema escuro');
    btnFont.click();
    fixture.componentRef.setInput('tamanhoFonte', 'lg');
    fixture.detectChanges();
    expect(btnFont.getAttribute('data-label')).toBe('A+');
    btnFont.click();
    btnTheme.click();
    expect(fontes).toEqual(['md', 'sm']);
    expect(onTheme).toHaveBeenCalledTimes(1);

    btnPaste.click();
    fixture.detectChanges();
    expect(drawer.classList.contains('is-open')).toBe(false);
    expect(moreToggle.classList.contains('is-collapsed')).toBe(false);

    btnMore.click();
    fixture.detectChanges();
    btnShare.click();
    fixture.detectChanges();
    expect(drawer.classList.contains('is-open')).toBe(false);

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
    expect(onShare).toHaveBeenCalledTimes(1);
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
    expect(fixture.nativeElement.querySelector('#btn-settings')?.getAttribute('data-tooltip')).toBe(
      'Preferências'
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
      const btnSettings = fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement;
      const drawer = fixture.nativeElement.querySelector('.toolbar-drawer') as HTMLElement;
      const settingsDrawer = fixture.nativeElement.querySelector('.settings-drawer') as HTMLElement;
      const opcoes = Array.from(
        fixture.nativeElement.querySelectorAll('.lang-option')
      ) as HTMLButtonElement[];

      document.body.click();
      expect(drawer.classList.contains('is-open')).toBe(false);
      expect(settingsDrawer.classList.contains('is-open')).toBe(false);

      btnMore.click();
      fixture.detectChanges();
      btnSettings.click();
      fixture.detectChanges();

      expect(settingsDrawer.classList.contains('is-open')).toBe(true);
      expect(opcoes).toHaveLength(6);
      expect(opcoes[0]?.getAttribute('data-code')).toBe('PT');
      expect(opcoes[0]?.getAttribute('data-name')).toBe('Português');
      expect(opcoes[0]?.getAttribute('tabindex')).toBeNull();
      for (const opcao of opcoes) {
        expect(opcao.textContent?.trim()).toBe('');
      }

      btnSettings.click();
      fixture.detectChanges();
      expect(settingsDrawer.classList.contains('is-open')).toBe(false);

      btnSettings.click();
      fixture.detectChanges();
      expect(settingsDrawer.classList.contains('is-open')).toBe(true);

      document.body.click();
      fixture.detectChanges();
      expect(settingsDrawer.classList.contains('is-open')).toBe(false);
      expect(drawer.classList.contains('is-open')).toBe(false);

      btnMore.click();
      fixture.detectChanges();
      btnSettings.click();
      fixture.detectChanges();
      opcoes[1]!.click();
      fixture.detectChanges();

      expect(idiomasSelecionados).toEqual(['en-US']);
      expect(settingsDrawer.classList.contains('is-open')).toBe(true);
      expect(drawer.classList.contains('is-open')).toBe(true);

      document.body.click();
      fixture.detectChanges();
      expect(settingsDrawer.classList.contains('is-open')).toBe(false);
      expect(drawer.classList.contains('is-open')).toBe(false);
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('deve abrir seletor múltiplo ao clicar no botão de imagem e recolher sanfona emitindo arquivosSelecionados', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    const comp = fixture.componentInstance;
    const lotes: (readonly File[])[] = [];
    comp.arquivosSelecionados.subscribe((arquivos) => lotes.push(arquivos));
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
    const arquivo1 = new File(['png1'], 'print1.png', { type: 'image/png' });
    const arquivo2 = new File(['png2'], 'print2.png', { type: 'image/png' });

    btnImage.click();
    fixture.detectChanges();
    const drawerAbertoAposClique = drawer.classList.contains('is-open');

    Object.defineProperty(inputImage, 'files', { configurable: true, value: null });
    inputImage.dispatchEvent(new Event('change'));
    Object.defineProperty(inputImage, 'files', { configurable: true, value: [] });
    inputImage.dispatchEvent(new Event('change'));
    Object.defineProperty(inputImage, 'files', { configurable: true, value: [arquivo1, arquivo2] });
    inputImage.dispatchEvent(new Event('change'));

    expect(fixture.nativeElement.querySelector('#btn-camera')).toBeNull();
    expect(inputImage.multiple).toBe(true);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(drawerAbertoAposClique).toBe(false);
    expect(lotes).toEqual([[arquivo1, arquivo2]]);
  });

  it('deve exibir botão de câmera na sanfona quando mostrarCamera for true sem nós de texto no DOM', () => {
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    const comp = fixture.componentInstance;
    const lotes: (readonly File[])[] = [];
    comp.arquivosSelecionados.subscribe((arquivos) => lotes.push(arquivos));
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

    btnCamera.click();
    fixture.detectChanges();
    Object.defineProperty(inputCamera, 'files', { configurable: true, value: [foto] });
    inputCamera.dispatchEvent(new Event('change'));

    expect(clone.textContent?.trim()).toBe('');
    expect(inputCamera.getAttribute('capture')).toBe('environment');
    expect(inputCamera.multiple).toBe(false);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(drawer.classList.contains('is-open')).toBe(false);
    expect(lotes).toEqual([[foto]]);
  });

  it('deve exibir seletor discreto de voz apenas com 2 ou mais vozes, expandir lista e manter zero nós de texto', () => {
    const voz1 = {
      name: 'Microsoft Francisca Online (Natural) - Portuguese (Brazil)',
      voiceURI: 'uri-francisca'
    } as SpeechSynthesisVoice;
    const voz2 = { name: 'Antonio', voiceURI: '' } as SpeechSynthesisVoice;
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    const vozesEmitidas: string[] = [];
    fixture.componentInstance.vozAlterada.subscribe((uri) => vozesEmitidas.push(uri));
    fixture.componentRef.setInput('speechSuportado', true);
    fixture.componentRef.setInput('estadoLeitura', 'idle');
    fixture.componentRef.setInput('velocidade', 1);
    fixture.componentRef.setInput('idioma', 'pt-BR');
    fixture.componentRef.setInput('tema', 'dark');
    fixture.componentRef.setInput('tamanhoFonte', 'md');
    fixture.componentRef.setInput('mostrarCamera', false);
    fixture.componentRef.setInput('vozesDisponiveis', [voz1]);
    fixture.componentRef.setInput('vozAtiva', voz1);
    fixture.detectChanges();

    const ausenteComUmaVoz = fixture.nativeElement.querySelector('#btn-voice');

    fixture.componentRef.setInput('vozesDisponiveis', [voz1, voz2]);
    fixture.componentRef.setInput('vozAtiva', null);
    fixture.detectChanges();
    const btnVoz = fixture.nativeElement.querySelector('#btn-voice') as HTMLButtonElement;
    const voiceDrawer = fixture.nativeElement.querySelector('.voice-drawer') as HTMLElement;
    const semAtivaNome = btnVoz.getAttribute('data-name');
    const semAtivaCount = btnVoz.getAttribute('data-count');

    btnVoz.click();
    fixture.detectChanges();
    const abertaAposClique = voiceDrawer.classList.contains('is-open');
    const itensVoz = Array.from(
      fixture.nativeElement.querySelectorAll('.voice-item')
    ) as HTMLButtonElement[];
    itensVoz[0]!.click();
    itensVoz[1]!.click();

    fixture.componentRef.setInput('vozAtiva', voz2);
    fixture.detectChanges();
    const selecionadaSemUri = itensVoz[1]!.classList.contains('is-selected');

    fixture.componentRef.setInput('vozAtiva', voz1);
    fixture.detectChanges();
    const nomeComAtiva = btnVoz.getAttribute('data-name');
    const countComAtiva = btnVoz.getAttribute('data-count');
    const selecionadaComUri = itensVoz[0]!.classList.contains('is-selected');

    const clone = btnVoz.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('svg').forEach((svg) => svg.remove());

    expect(ausenteComUmaVoz).toBeNull();
    expect(semAtivaNome).toBe('');
    expect(semAtivaCount).toBe('1/2');
    expect(abertaAposClique).toBe(true);
    expect(itensVoz).toHaveLength(2);
    expect(itensVoz[0]?.textContent?.trim()).toBe('');
    expect(itensVoz[0]?.getAttribute('data-name')).toBe('Francisca');
    expect(selecionadaSemUri).toBe(true);
    expect(selecionadaComUri).toBe(true);
    expect(nomeComAtiva).toBe('Francisca');
    expect(countComAtiva).toBe('1/2');
    expect(clone.textContent?.trim()).toBe('');
    expect(vozesEmitidas).toEqual(['uri-francisca', 'Antonio']);
  });

  it('deve expandir painel de tradução com seleção de origem e destino, bloquear pares iguais e emitir traduzirTexto', () => {
    const voz1 = { name: 'Francisca', voiceURI: 'uri-francisca' } as SpeechSynthesisVoice;
    const voz2 = { name: 'Antonio', voiceURI: 'uri-antonio' } as SpeechSynthesisVoice;
    TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ToolbarComponent);
    const pedidos: TranslationRequest[] = [];
    fixture.componentInstance.traduzirTexto.subscribe((pedido) => pedidos.push(pedido));
    fixture.componentRef.setInput('speechSuportado', true);
    fixture.componentRef.setInput('estadoLeitura', 'idle');
    fixture.componentRef.setInput('velocidade', 1);
    fixture.componentRef.setInput('idioma', 'pt-BR');
    fixture.componentRef.setInput('tema', 'dark');
    fixture.componentRef.setInput('tamanhoFonte', 'md');
    fixture.componentRef.setInput('mostrarCamera', false);
    fixture.componentRef.setInput('vozesDisponiveis', [voz1, voz2]);
    fixture.componentRef.setInput('vozAtiva', voz1);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#btn-more') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement).click();
    fixture.detectChanges();

    const btnTranslate = fixture.nativeElement.querySelector('#btn-translate') as HTMLButtonElement;
    const btnVoice = fixture.nativeElement.querySelector('#btn-voice') as HTMLButtonElement;
    const btnFrom = fixture.nativeElement.querySelector('#btn-translate-from') as HTMLButtonElement;
    const btnTo = fixture.nativeElement.querySelector('#btn-translate-to') as HTMLButtonElement;
    const btnRun = fixture.nativeElement.querySelector('#btn-translate-run') as HTMLButtonElement;
    const translateDrawer = fixture.nativeElement.querySelector('.translate-drawer') as HTMLElement;

    // Abre vozes, depois tradução fecha vozes
    btnVoice.click();
    fixture.detectChanges();
    btnTranslate.click();
    fixture.detectChanges();
    const abertoAposClique = translateDrawer.classList.contains('is-open');

    // Fecha e reabre tradução
    btnTranslate.click();
    fixture.detectChanges();
    const fechadoAposSegundoClique = translateDrawer.classList.contains('is-open');
    btnTranslate.click();
    fixture.detectChanges();

    // Abre lista de origem, fecha clicando de novo, reabre e escolhe Português (igual ao destino pt-BR -> desabilita)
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
    // Chamada direta enquanto desabilitado não emite
    (fixture.componentInstance as unknown as { confirmarTraducao: () => void }).confirmarTraducao();

    // Escolhe destino Inglês e confirma
    btnTo.click();
    fixture.detectChanges();
    const destinos = Array.from(
      fixture.nativeElement.querySelectorAll('.translate-lang-item')
    ) as HTMLButtonElement[];
    destinos.find((el) => el.getAttribute('data-name') === 'English')!.click();
    fixture.detectChanges();

    // Testa fallback de nome desconhecido na origem e retorno para válido
    (fixture.componentInstance as unknown as { selecionarOrigemTraducao: (c: string) => void }).selecionarOrigemTraducao('xx');
    fixture.detectChanges();
    const nomeFallback = btnFrom.getAttribute('data-name');
    (fixture.componentInstance as unknown as { selecionarOrigemTraducao: (c: string) => void }).selecionarOrigemTraducao('ja');
    fixture.detectChanges();

    btnRun.click();
    fixture.detectChanges();

    // Ao clicar em vozes novamente com tradução aberta, fecha tradução
    (fixture.nativeElement.querySelector('#btn-more') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#btn-settings') as HTMLButtonElement).click();
    fixture.detectChanges();
    btnTranslate.click();
    fixture.detectChanges();
    btnVoice.click();
    fixture.detectChanges();
    btnVoice.click();
    fixture.detectChanges();

    expect(abertoAposClique).toBe(true);
    expect(fechadoAposSegundoClique).toBe(false);
    expect(origens.length).toBeGreaterThan(40);
    expect(destinos).toHaveLength(6);
    expect(desabilitadoQuandoIgual).toBe(true);
    expect(nomeFallback).toBe('xx');
    expect(pedidos).toEqual([{ origem: 'ja', destino: 'en-US' }]);
    expect(translateDrawer.classList.contains('is-open')).toBe(false);
  });
});
