import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { WINDOW_TOKEN } from '../../../core/tokens/browser.tokens';
import { EditorComponent } from './editor.component';

describe('EditorComponent', () => {
  it('deve inserir textos em sequência separando por parágrafo e emitir textoAlterado', () => {
    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const alteracoes: string[] = [];
    component.textoAlterado.subscribe((texto) => alteracoes.push(texto));
    fixture.detectChanges();

    component.inserirTexto('');
    component.inserirTexto('Primeiro trecho.');
    component.inserirTexto('Segundo trecho.');
    component.definirTexto('Linha com uma quebra\n');
    window.getSelection()?.removeAllRanges();
    component.inserirTexto('Terceiro trecho.');
    component.definirTexto('Linha com duas quebras\n\n');
    window.getSelection()?.removeAllRanges();
    component.inserirTexto('Quarto trecho.');

    expect(alteracoes[0]).toBe('Primeiro trecho.');
    expect(alteracoes[1]).toBe('Primeiro trecho.\n\nSegundo trecho.');
    expect(alteracoes[2]).toBe('Linha com uma quebra\n\nTerceiro trecho.');
    expect(alteracoes[3]).toBe('Linha com duas quebras\n\nQuarto trecho.');
    expect(component.obterTexto()).toBe('Linha com duas quebras\n\nQuarto trecho.');
  });

  it('deve substituir seleção no meio do texto e limpar corretamente', () => {
    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const alteracoes: string[] = [];
    component.textoAlterado.subscribe((t) => alteracoes.push(t));
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    try {
      component.definirTexto('Olá mundo antigo');
      const textNode = editorEl.firstChild!;
      const range = document.createRange();
      range.setStart(textNode, 4);
      range.setEnd(textNode, 9);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);

      component.inserirTexto('planeta');
      const aposSubstituir = component.obterTexto();
      component.limpar();

      expect(aposSubstituir).toBe('Olá planeta antigo');
      expect(component.obterTexto()).toBe('');
      expect(alteracoes.at(-1)).toBe('');
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('deve inserir texto mesmo se Selection API retornar null e tratar input/innerText', () => {
    const fakeWin = {
      getSelection: vi.fn(() => null)
    } as unknown as Window;

    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: WINDOW_TOKEN, useValue: fakeWin }
      ]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const alteracoes: string[] = [];
    component.textoAlterado.subscribe((t) => alteracoes.push(t));
    fixture.detectChanges();

    component.inserirTexto('Texto sem selection');
    Object.defineProperty(editorEl, 'innerText', {
      configurable: true,
      get: () => '   \r\n'
    });
    editorEl.innerHTML = '<br>';
    editorEl.dispatchEvent(new Event('input'));
    editorEl.dispatchEvent(new Event('input'));

    expect(alteracoes[0]).toBe('Texto sem selection');
    expect(editorEl.textContent).toBe('');
  });

  it('deve aplicar destaque via CSS Custom Highlight API, calcular offset do cursor e emitir pularLeitura no dblclick', () => {
    const highlights = new Map<string, unknown>();
    class HighlightMock {
      constructor(public readonly range: Range) {}
    }

    const fakeWin = {
      getSelection: () => window.getSelection(),
      CSS: { highlights },
      Highlight: HighlightMock
    } as unknown as Window;

    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: WINDOW_TOKEN, useValue: fakeWin }
      ]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const pulos: number[] = [];
    component.pularLeitura.subscribe((offset) => pulos.push(offset));
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    try {
      // Sem seleção -> offset 0
      window.getSelection()?.removeAllRanges();
      expect(component.obterOffsetCursor()).toBe(0);

      // Seleção fora do editor -> offset 0
      const externo = document.createElement('span');
      externo.textContent = 'fora';
      document.body.appendChild(externo);
      const rangeFora = document.createRange();
      rangeFora.setStart(externo.firstChild!, 2);
      rangeFora.collapse(true);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(rangeFora);
      expect(component.obterOffsetCursor()).toBe(0);
      externo.remove();

      // Múltiplos nós de texto dentro do editor
      editorEl.textContent = '';
      editorEl.appendChild(document.createTextNode('Olá '));
      editorEl.appendChild(document.createTextNode('mundo bonito.'));

      // Destaque de frase + palavra atravessando os dois nós de texto
      fixture.componentRef.setInput('fraseAtiva', { texto: 'Olá mundo bonito.', inicio: 0, fim: 17 });
      fixture.componentRef.setInput('destaque', { texto: 'lá mundo', inicio: 1, fim: 9 });
      fixture.detectChanges();
      const hlFrase = highlights.get('audile-frase') as HighlightMock | undefined;
      const hl = highlights.get('audile-leitura') as HighlightMock | undefined;
      expect(hlFrase?.range.toString()).toBe('Olá mundo bonito.');
      expect(hl?.range.toString()).toBe('lá mundo');

      // Offset fora do tamanho do texto -> limpa destaque
      fixture.componentRef.setInput('destaque', { texto: 'inexistente', inicio: 50, fim: 60 });
      fixture.detectChanges();
      expect(highlights.has('audile-leitura')).toBe(false);

      // Reaplica destaque e depois limpa com null
      fixture.componentRef.setInput('destaque', { texto: 'Olá', inicio: 0, fim: 3 });
      fixture.detectChanges();
      expect(highlights.has('audile-leitura')).toBe(true);
      fixture.componentRef.setInput('destaque', null);
      fixture.detectChanges();
      expect(highlights.has('audile-leitura')).toBe(false);

      // Cursor no meio do segundo nó
      const segundoNo = editorEl.childNodes[1]!;
      const rangeCursor = document.createRange();
      rangeCursor.setStart(segundoNo, 6);
      rangeCursor.collapse(true);
      sel.removeAllRanges();
      sel.addRange(rangeCursor);

      expect(component.obterOffsetCursor()).toBe(10);

      // Clique fora do modo leitura não emite pularLeitura
      editorEl.dispatchEvent(new MouseEvent('click', { clientX: 10, clientY: 10 }));
      expect(pulos).toEqual([]);

      // Ativa modo leitura: fallback de seleção quando APIs de caret não existem
      fixture.componentRef.setInput('modoLeitura', true);
      fixture.detectChanges();
      expect(editorEl.getAttribute('contenteditable')).toBe('false');
      editorEl.dispatchEvent(new MouseEvent('click', { clientX: 10, clientY: 10 }));
      expect(pulos).toEqual([10]);

      // Com caretPositionFromPoint (retornando nó válido e retornando null)
      const doc = editorEl.ownerDocument as unknown as Record<string, unknown>;
      doc['caretPositionFromPoint'] = vi.fn(() => ({ offsetNode: segundoNo, offset: 2 }));
      editorEl.dispatchEvent(new MouseEvent('click', { clientX: 12, clientY: 14 }));
      expect(pulos.at(-1)).toBe(6);

      doc['caretPositionFromPoint'] = vi.fn(() => null);
      editorEl.dispatchEvent(new MouseEvent('click', { clientX: 12, clientY: 14 }));
      expect(pulos.at(-1)).toBe(10);
      delete doc['caretPositionFromPoint'];

      // Com caretRangeFromPoint (fallback Safari/Chrome antigo: range válido e null)
      const rangePonto = document.createRange();
      rangePonto.setStart(segundoNo, 4);
      rangePonto.collapse(true);
      doc['caretRangeFromPoint'] = vi.fn(() => rangePonto);
      editorEl.dispatchEvent(new MouseEvent('click', { clientX: 15, clientY: 16 }));
      expect(pulos.at(-1)).toBe(8);

      doc['caretRangeFromPoint'] = vi.fn(() => null);
      editorEl.dispatchEvent(new MouseEvent('click', { clientX: 15, clientY: 16 }));
      expect(pulos.at(-1)).toBe(10);
      delete doc['caretRangeFromPoint'];

      // Limpeza no destroy
      fixture.componentRef.setInput('destaque', { texto: 'Olá', inicio: 0, fim: 3 });
      fixture.detectChanges();
      fixture.destroy();
      expect(highlights.has('audile-leitura')).toBe(false);
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('deve rolar suavemente apenas quando o trecho destacado sair da área visível', () => {
    const scrollTo = vi.fn();
    let innerHeight = 800;
    const fakeWin = {
      getSelection: () => window.getSelection(),
      scrollTo,
      get innerHeight(): number {
        return innerHeight;
      },
      scrollY: 200
    } as unknown as Window;

    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: WINDOW_TOKEN, useValue: fakeWin }
      ]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    component.definirTexto('Primeira frase longa para acompanhar rolagem.');
    fixture.detectChanges();

    let rectAtual = { top: 300, bottom: 330, width: 120, height: 30 } as DOMRect;
    const protoRange = Range.prototype as unknown as Record<string, unknown>;
    const originalRect = protoRange['getBoundingClientRect'];
    protoRange['getBoundingClientRect'] = vi.fn(() => rectAtual);

    try {
      // Dentro da área visível -> não rola
      fixture.componentRef.setInput('destaque', { texto: 'Primeira', inicio: 0, fim: 8 });
      fixture.detectChanges();
      expect(scrollTo).not.toHaveBeenCalled();

      // Abaixo do limite inferior (atrás do dock) -> rola suavemente
      rectAtual = { top: 720, bottom: 750, width: 120, height: 30 } as DOMRect;
      fixture.componentRef.setInput('destaque', { texto: 'frase', inicio: 9, fim: 14 });
      fixture.detectChanges();
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 616, behavior: 'smooth' });

      // Acima da margem superior -> rola suavemente respeitando mínimo 0
      rectAtual = { top: 20, bottom: 50, width: 120, height: 30 } as DOMRect;
      fixture.componentRef.setInput('destaque', { texto: 'longa', inicio: 15, fim: 20 });
      fixture.detectChanges();
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' });

      // Retângulo zerado ou viewport sem altura -> não rola
      rectAtual = { top: 0, bottom: 0, width: 0, height: 0 } as DOMRect;
      fixture.componentRef.setInput('destaque', { texto: 'para', inicio: 21, fim: 25 });
      fixture.detectChanges();
      innerHeight = 0;
      fixture.componentRef.setInput('destaque', { texto: 'acompanhar', inicio: 26, fim: 36 });
      fixture.detectChanges();
      expect(scrollTo).toHaveBeenCalledTimes(2);
    } finally {
      if (originalRect === undefined) {
        delete protoRange['getBoundingClientRect'];
      } else {
        protoRange['getBoundingClientRect'] = originalRect;
      }
    }
  });

  it('deve usar comandos nativos de edição para preservar desfazer sem duplicar eventos', () => {
    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const alteracoes: string[] = [];
    component.textoAlterado.subscribe((texto) => alteracoes.push(texto));
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    const docRecord = document as unknown as Record<string, unknown>;
    const execCommandOriginal = docRecord['execCommand'];
    const execCommandSpy = vi.fn((comando: string, _ui: boolean, valor?: string) => {
      if (comando === 'delete') {
        editorEl.innerHTML = '<br>';
      } else {
        editorEl.textContent = valor ?? '';
      }
      editorEl.dispatchEvent(new Event('input'));
      return true;
    });
    docRecord['execCommand'] = execCommandSpy;

    try {
      component.definirTexto('Texto anterior');
      fixture.detectChanges();
      const vazioComTexto = editorEl.classList.contains('vazio');

      component.limpar();
      fixture.detectChanges();
      const vazioAposLimpar = editorEl.classList.contains('vazio');

      component.inserirTexto('Texto inserido');
      fixture.detectChanges();
      const vazioAposInserir = editorEl.classList.contains('vazio');

      editorEl.textContent = 'Texto anterior';
      editorEl.dispatchEvent(new Event('input'));

      expect(vazioComTexto).toBe(false);
      expect(vazioAposLimpar).toBe(true);
      expect(vazioAposInserir).toBe(false);
      expect(execCommandSpy).toHaveBeenNthCalledWith(1, 'delete', false, undefined);
      expect(execCommandSpy).toHaveBeenNthCalledWith(2, 'insertText', false, 'Texto inserido');
      expect(alteracoes).toEqual(['', 'Texto inserido', 'Texto anterior']);
    } finally {
      if (execCommandOriginal === undefined) {
        delete docRecord['execCommand'];
      } else {
        docRecord['execCommand'] = execCommandOriginal;
      }
      fixture.nativeElement.remove();
    }
  });

  it('deve recorrer ao fallback no DOM quando execCommand retornar false', () => {
    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const docRecord = document as unknown as Record<string, unknown>;
    const execCommandOriginal = docRecord['execCommand'];
    docRecord['execCommand'] = vi.fn(() => false);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    try {
      component.definirTexto('Original');
      component.limpar();
      const aposLimpar = component.obterTexto();
      component.inserirTexto('Via fallback');
      const aposInserir = component.obterTexto();

      expect(aposLimpar).toBe('');
      expect(aposInserir).toBe('Via fallback');
    } finally {
      if (execCommandOriginal === undefined) {
        delete docRecord['execCommand'];
      } else {
        docRecord['execCommand'] = execCommandOriginal;
      }
      fixture.nativeElement.remove();
    }
  });

  it('deve alinhar texto, destaque de frase/palavra e cursor mesmo com divs e brs no contenteditable', () => {
    const highlights = new Map<string, unknown>();
    class HighlightMock {
      constructor(public readonly range: Range) {}
    }
    const fakeWin = {
      getSelection: () => window.getSelection(),
      CSS: { highlights },
      Highlight: HighlightMock
    } as unknown as Window;
    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: WINDOW_TOKEN, useValue: fakeWin }
      ]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    try {
      editorEl.innerHTML =
        'Primeira frase.<!-- comentario --><div><br></div><div>Segunda frase.<br>Terceira frase.</div>';
      editorEl.appendChild(document.createTextNode(''));
      const textoLido = component.obterTexto();
      const inicioSegunda = textoLido.indexOf('Segunda frase.');
      const fimSegunda = inicioSegunda + 'Segunda frase.'.length;
      const inicioTerceira = textoLido.indexOf('Terceira');

      fixture.componentRef.setInput('fraseAtiva', {
        texto: 'Segunda frase.',
        inicio: inicioSegunda,
        fim: fimSegunda
      });
      fixture.componentRef.setInput('destaque', {
        texto: 'Terceira',
        inicio: inicioTerceira,
        fim: inicioTerceira + 'Terceira'.length
      });
      fixture.detectChanges();

      const sel = window.getSelection()!;
      const rangeElem = document.createRange();
      rangeElem.setStart(editorEl, 0);
      rangeElem.collapse(true);
      sel.removeAllRanges();
      sel.addRange(rangeElem);
      const offsetElemento = component.obterOffsetCursor();

      const hlFrase = highlights.get('audile-frase') as HighlightMock | undefined;
      const hlPalavra = highlights.get('audile-leitura') as HighlightMock | undefined;

      expect(textoLido).toBe('Primeira frase.\n\nSegunda frase.\nTerceira frase.');
      expect(hlFrase?.range.toString()).toBe('Segunda frase.');
      expect(hlPalavra?.range.toString()).toBe('Terceira');
      expect(offsetElemento).toBe(0);
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('deve substituir o conteúdo inteiro via edição nativa ou fallback preservando eventos', () => {
    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const emitidos: string[] = [];
    component.textoAlterado.subscribe((valor) => emitidos.push(valor));
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    const docComExec = document as Document & {
      execCommand?: (cmd: string, ui?: boolean, val?: string) => boolean;
    };
    const originalExec = docComExec.execCommand;

    try {
      component.definirTexto('Original');
      docComExec.execCommand = vi.fn((_cmd, _ui, val) => {
        editorEl.textContent = val ?? '';
        return true;
      });
      component.substituirTexto('Traduzido nativo');

      docComExec.execCommand = vi.fn(() => false);
      component.substituirTexto('Traduzido fallback');

      expect(emitidos).toEqual(['Traduzido nativo', 'Traduzido fallback']);
      expect(editorEl.textContent).toBe('Traduzido fallback');
    } finally {
      docComExec.execCommand = originalExec;
      fixture.nativeElement.remove();
    }
  });

  it('deve paginar horizontalmente para 1, 2 e 3 páginas responsivas, respeitar foco no TTS e virar página ao dar Enter', () => {
    // Arrange
    vi.useFakeTimers();
    const resizeListeners: (() => void)[] = [];
    const rafQueue: FrameRequestCallback[] = [];
    let rafId = 0;
    const cancelRaf = vi.fn();

    const fakeWin = {
      getSelection: () => window.getSelection(),
      getComputedStyle: vi.fn(() => ({ columnGap: '72px' })),
      addEventListener: vi.fn((evento: string, cb: () => void) => {
        if (evento === 'resize') resizeListeners.push(cb);
      }),
      removeEventListener: vi.fn(),
      requestAnimationFrame: vi.fn((cb: FrameRequestCallback) => {
        rafQueue.push(cb);
        rafId += 1;
        return rafId;
      }),
      cancelAnimationFrame: cancelRaf
    } as unknown as Window;

    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: WINDOW_TOKEN, useValue: fakeWin }
      ]
    });

    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const viewportEl = fixture.nativeElement.querySelector('.page-viewport') as HTMLDivElement;
    const paginacoes: ({ readonly inicio: number; readonly fim: number; readonly total: number } | null)[] = [];
    component.paginacaoAlterada.subscribe((p) => paginacoes.push(p));
    document.body.appendChild(fixture.nativeElement);
    let createRangeSpy: ReturnType<typeof vi.spyOn> | null = null;

    try {
      // Fora do modo paginado, navegarPagina retorna false e eventos são ignorados
      fixture.detectChanges();
      expect(component.navegarPagina(1)).toBe(false);
      viewportEl.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, cancelable: true }));
      viewportEl.dispatchEvent(new Event('scroll'));
      editorEl.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));

      // Dimensões zeradas ignoram medição/navegação
      fixture.componentRef.setInput('layout', 'paged');
      fixture.detectChanges();
      expect(component.navegarPagina(1)).toBe(false);
      viewportEl.dispatchEvent(new Event('scroll'));

      // Tela de 1 página em foco (< 1280px): 3 páginas (colWidth=600, gap=72 -> passo=672, scrollWidth=1944)
      Object.defineProperty(editorEl, 'clientWidth', { configurable: true, value: 600 });
      Object.defineProperty(editorEl, 'scrollWidth', { configurable: true, value: 1944 });
      Object.defineProperty(viewportEl, 'clientWidth', { configurable: true, value: 1000 });
      editorEl.getBoundingClientRect = () =>
        ({ left: 200, top: 0, right: 2144, bottom: 800, width: 1944, height: 800 }) as DOMRect;

      const scrollToSpy = vi.fn((opts: ScrollToOptions) => {
        viewportEl.scrollLeft = opts.left ?? 0;
      });
      viewportEl.scrollTo = scrollToSpy as unknown as typeof viewportEl.scrollTo;

      component.definirTexto('Primeira pagina texto longo Segunda pagina Terceira pagina');
      fixture.detectChanges();
      component.definirTexto('Primeira pagina texto longo Segunda pagina Terceira pagina!');
      fixture.detectChanges();
      expect(cancelRaf).toHaveBeenCalled();
      while (rafQueue.length > 0) {
        rafQueue.shift()!(0);
      }
      fixture.detectChanges();

      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 1, total: 3 });

      // Roda horizontal ou deltaY=0 é ignorada
      viewportEl.dispatchEvent(new WheelEvent('wheel', { deltaX: 50, deltaY: 10, cancelable: true }));
      viewportEl.dispatchEvent(new WheelEvent('wheel', { deltaX: 0, deltaY: 0, cancelable: true }));

      // Roda vertical avança 1 página; segunda imediata entra no cooldown
      vi.setSystemTime(new Date(1000));
      viewportEl.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, cancelable: true }));
      viewportEl.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, cancelable: true }));
      expect(paginacoes.at(-1)).toEqual({ inicio: 2, fim: 2, total: 3 });
      expect(scrollToSpy).toHaveBeenCalledWith({ left: 672, behavior: 'smooth' });

      vi.setSystemTime(new Date(1400));
      viewportEl.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, cancelable: true }));
      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 1, total: 3 });
      expect(component.navegarPagina(-1)).toBe(false);

      // Botões laterais de fade avançam e voltam; frames intermediários de scroll animado não fazem a barra voltar
      (fixture.nativeElement.querySelector('#btn-page-next') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 2, fim: 2, total: 3 });

      viewportEl.scrollLeft = 40; // frame intermediário do scrollTo(672)
      viewportEl.dispatchEvent(new Event('scroll'));
      expect(paginacoes.at(-1)).toEqual({ inicio: 2, fim: 2, total: 3 });

      viewportEl.scrollLeft = 672; // chegada no destino limpa o alvo programático
      viewportEl.dispatchEvent(new Event('scroll'));

      (fixture.nativeElement.querySelector('#btn-page-prev') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 1, total: 3 });
      vi.advanceTimersByTime(500); // expiração de segurança do timer programático

      // Scroll manual atualiza posição sem disparar novo scrollTo concorrente
      const chamadasAntesScroll = scrollToSpy.mock.calls.length;
      viewportEl.scrollLeft = 710;
      viewportEl.dispatchEvent(new Event('scroll'));
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 2, fim: 2, total: 3 });
      expect(scrollToSpy.mock.calls.length).toBe(chamadasAntesScroll);
      expect(fixture.nativeElement.querySelectorAll('.page-snap-anchor')).toHaveLength(3);

      // Resize com dimensões zeradas e depois reais realinha scroll
      Object.defineProperty(editorEl, 'clientWidth', { configurable: true, value: 0 });
      resizeListeners.forEach((cb) => cb());
      Object.defineProperty(editorEl, 'clientWidth', { configurable: true, value: 600 });
      resizeListeners.forEach((cb) => cb());
      expect(viewportEl.scrollLeft).toBe(672);

      // TTS na página 3 vira automaticamente; trava manual ativa bloqueia navegação
      const originalCreateRange = document.createRange.bind(document);
      let rectRetornado = { left: 1600, top: 100, right: 1680, bottom: 120, width: 80, height: 20 } as DOMRect;
      createRangeSpy = vi.spyOn(document, 'createRange').mockImplementation(() => {
        const range = originalCreateRange();
        range.getBoundingClientRect = () => rectRetornado;
        return range;
      });

      fixture.componentRef.setInput('modoLeitura', true);
      fixture.componentRef.setInput('travarPaginacao', true);
      fixture.componentRef.setInput('destaque', { texto: 'Terceira', inicio: 43, fim: 51 });
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 3, fim: 3, total: 3 });
      expect(viewportEl.classList.contains('is-locked')).toBe(true);
      expect(component.navegarPagina(-1)).toBe(false);
      viewportEl.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, cancelable: true }));
      viewportEl.dispatchEvent(new Event('scroll'));
      editorEl.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight' }));

      // Scrubber interativo aparece com >1 stop e respeita trava durante fala
      const scrubber = fixture.nativeElement.querySelector('#page-scrubber') as HTMLDivElement;
      expect(scrubber).not.toBeNull();
      expect(scrubber.classList.contains('is-locked')).toBe(true);

      // Chamada direta ao handler de scrubber enquanto travado ou sem métricas é ignorada
      const compInterno = component as unknown as {
        aoSelecionarScrubber: (pos: number) => void;
        aoAlterarArrasteScrubber: (v: boolean) => void;
      };
      compInterno.aoSelecionarScrubber(0);
      expect(paginacoes.at(-1)).toEqual({ inicio: 3, fim: 3, total: 3 });

      // Libera trava e testa seleção instantânea pelo scrubber
      fixture.componentRef.setInput('travarPaginacao', false);
      fixture.detectChanges();
      compInterno.aoAlterarArrasteScrubber(true);
      fixture.detectChanges();
      expect(viewportEl.classList.contains('is-scrubbing')).toBe(true);
      viewportEl.dispatchEvent(new Event('scroll')); // ignorado enquanto arrasta scrubber
      compInterno.aoSelecionarScrubber(0);
      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 1, total: 3 });
      compInterno.aoAlterarArrasteScrubber(false);
      compInterno.aoSelecionarScrubber(2);
      expect(paginacoes.at(-1)).toEqual({ inicio: 3, fim: 3, total: 3 });

      // Métricas zeradas no scrubber são ignoradas
      Object.defineProperty(editorEl, 'clientWidth', { configurable: true, value: 0 });
      compInterno.aoSelecionarScrubber(0);
      Object.defineProperty(editorEl, 'clientWidth', { configurable: true, value: 600 });

      // Tela 1080p (2 páginas em foco): [1] -> [1|2] -> [2|3] -> [3|4] -> [4]
      Object.defineProperty(viewportEl, 'clientWidth', { configurable: true, value: 1920 });
      Object.defineProperty(editorEl, 'scrollWidth', { configurable: true, value: 2616 }); // 4 páginas
      fixture.componentRef.setInput('travarPaginacao', false);
      fixture.componentRef.setInput('destaque', null);
      resizeListeners.forEach((cb) => cb());
      // Volta até o início: página 1 sozinha no centro
      component.navegarPagina(-1);
      component.navegarPagina(-1);
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 1, total: 4 });

      // Avança 1 passo: [1 | 2]
      component.navegarPagina(1);
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 2, total: 4 });

      // TTS na pág 2 não move; na pág 3 desliza 1 para [2 | 3]
      const callsAntesFoco = scrollToSpy.mock.calls.length;
      rectRetornado = { left: 900, top: 100, right: 980, bottom: 120, width: 80, height: 20 } as DOMRect; // pág 2
      fixture.componentRef.setInput('destaque', { texto: 'Segunda', inicio: 28, fim: 35 });
      fixture.detectChanges();
      expect(scrollToSpy.mock.calls.length).toBe(callsAntesFoco);

      rectRetornado = { left: 1600, top: 100, right: 1680, bottom: 120, width: 80, height: 20 } as DOMRect; // pág 3
      fixture.componentRef.setInput('destaque', { texto: 'Terceira', inicio: 43, fim: 51 });
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 2, fim: 3, total: 4 });

      // Avança até a última página sozinha no centro [ 4 ] e volta via TTS para pág 1
      component.navegarPagina(1); // [3 | 4]
      component.navegarPagina(1); // [4]
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 4, fim: 4, total: 4 });

      rectRetornado = { left: 220, top: 100, right: 300, bottom: 120, width: 80, height: 20 } as DOMRect; // pág 1
      fixture.componentRef.setInput('destaque', { texto: 'Primeira', inicio: 0, fim: 8 });
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 2, total: 4 });

      // Salto direto de [1 | 2] para pág 4 percorre múltiplos stops à frente -> [3 | 4]
      rectRetornado = { left: 2300, top: 100, right: 2380, bottom: 120, width: 80, height: 20 } as DOMRect; // pág 4
      fixture.componentRef.setInput('destaque', { texto: 'Terceira', inicio: 43, fim: 51 });
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 3, fim: 4, total: 4 });

      // Tela 2560px (3 páginas visíveis com foco de leitura sempre na página do meio)
      Object.defineProperty(viewportEl, 'clientWidth', { configurable: true, value: 2560 });
      resizeListeners.forEach((cb) => cb());
      while (component.navegarPagina(-1)) {
        // volta ao início
      }
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 1, total: 4 });

      rectRetornado = { left: 900, top: 100, right: 980, bottom: 120, width: 80, height: 20 } as DOMRect; // pág 2 vai pro meio
      fixture.componentRef.setInput('destaque', { texto: 'Segunda', inicio: 28, fim: 35 });
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 2, fim: 2, total: 4 });

      rectRetornado = { left: 1600, top: 100, right: 1680, bottom: 120, width: 80, height: 20 } as DOMRect; // pág 3 vai pro meio
      fixture.componentRef.setInput('destaque', { texto: 'pagina', inicio: 52, fim: 58 });
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 3, fim: 3, total: 4 });

      // Documento de 1 página única centraliza com 1 stop
      Object.defineProperty(editorEl, 'scrollWidth', { configurable: true, value: 600 });
      component.definirTexto('Primeira pagina texto longo Segunda pagina Terceira pagina!');
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 1, total: 1 });
      Object.defineProperty(editorEl, 'scrollWidth', { configurable: true, value: 2616 });
      resizeListeners.forEach((cb) => cb());

      // Rect 0x0 é ignorado sem mover
      const callsAntesZero = scrollToSpy.mock.calls.length;
      rectRetornado = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 } as DOMRect;
      fixture.componentRef.setInput('destaque', { texto: 'Primeira', inicio: 0, fim: 8 });
      fixture.detectChanges();
      expect(scrollToSpy.mock.calls.length).toBe(callsAntesZero);

      // Volta para tela de 1 página e modo edição: testar Enter e sonda em TEXT_NODE
      createRangeSpy.mockRestore();
      createRangeSpy = null;
      Object.defineProperty(viewportEl, 'clientWidth', { configurable: true, value: 1000 });
      Object.defineProperty(editorEl, 'scrollWidth', { configurable: true, value: 1944 });
      fixture.componentRef.setInput('modoLeitura', false);
      fixture.componentRef.setInput('destaque', null);
      resizeListeners.forEach((cb) => cb());
      fixture.detectChanges();

      const sel = window.getSelection()!;
      sel.removeAllRanges();
      editorEl.dispatchEvent(new Event('input'));

      // Seleção fora do editor é ignorada
      const noFora = document.createElement('span');
      noFora.textContent = 'fora';
      document.body.appendChild(noFora);
      const rangeFora = document.createRange();
      rangeFora.setStart(noFora.firstChild!, 0);
      rangeFora.collapse(true);
      sel.removeAllRanges();
      sel.addRange(rangeFora);
      editorEl.dispatchEvent(new Event('input'));
      noFora.remove();

      // Sonda de TEXT_NODE quando range colapsado retorna 0x0 ao digitar no fim da página
      let sondaRect: DOMRect | null = {
        left: 900,
        top: 60,
        right: 910,
        bottom: 80,
        width: 10,
        height: 20
      } as DOMRect;
      createRangeSpy = vi.spyOn(document, 'createRange').mockImplementation(() => {
        const r = originalCreateRange();
        (r as unknown as { getBoundingClientRect?: unknown }).getBoundingClientRect = sondaRect
          ? () => sondaRect!
          : undefined;
        return r;
      });
      const rangeTextoColapsado = originalCreateRange();
      rangeTextoColapsado.setStart(editorEl.firstChild!, 5);
      rangeTextoColapsado.collapse(true);
      rangeTextoColapsado.getBoundingClientRect = () =>
        ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) as DOMRect;
      sel.removeAllRanges();
      sel.addRange(rangeTextoColapsado);
      editorEl.dispatchEvent(new Event('input'));
      expect(paginacoes.at(-1)).toEqual({ inicio: 2, fim: 2, total: 3 });

      // Sonda retornando 0x0 e depois sem getBoundingClientRect não gera erro
      sondaRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 } as DOMRect;
      editorEl.dispatchEvent(new Event('input'));
      sondaRect = null;
      editorEl.dispatchEvent(new Event('input'));
      createRangeSpy.mockRestore();
      createRangeSpy = null;

      // Simula Enter criando <br> na página 3 com range.getBoundingClientRect() zerado (bug de Enter no fim da folha)
      const brNovaPagina = document.createElement('br');
      brNovaPagina.getBoundingClientRect = () =>
        ({ left: 1620, top: 40, right: 1620, bottom: 60, width: 0, height: 20 }) as DOMRect;
      editorEl.appendChild(brNovaPagina);
      const rangeEnterBr = document.createRange();
      rangeEnterBr.setStart(editorEl, editorEl.childNodes.length);
      rangeEnterBr.collapse(true);
      rangeEnterBr.getBoundingClientRect = () =>
        ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) as DOMRect;
      sel.removeAllRanges();
      sel.addRange(rangeEnterBr);
      editorEl.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
      expect(paginacoes.at(-1)).toEqual({ inicio: 3, fim: 3, total: 3 });

      // Simula Enter dentro de <div> vazio na página 1 (fallback para rect do container !== editorEl)
      const divLinha = document.createElement('div');
      const brZerado = document.createElement('br');
      brZerado.getBoundingClientRect = () =>
        ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) as DOMRect;
      divLinha.appendChild(brZerado);
      divLinha.getBoundingClientRect = () =>
        ({ left: 210, top: 40, right: 810, bottom: 60, width: 600, height: 20 }) as DOMRect;
      editorEl.appendChild(divLinha);
      const rangeDiv = document.createRange();
      rangeDiv.setStart(divLinha, 0);
      rangeDiv.collapse(true);
      (rangeDiv as unknown as { getBoundingClientRect?: unknown }).getBoundingClientRect = undefined;
      sel.removeAllRanges();
      sel.addRange(rangeDiv);
      editorEl.dispatchEvent(new Event('input'));
      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 1, total: 3 });

      // Container com rect zerado e editorEl sem filhos visíveis retornam null sem mover página
      divLinha.getBoundingClientRect = () =>
        ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) as DOMRect;
      editorEl.dispatchEvent(new Event('input'));

      const rangeEditorVazio = document.createRange();
      rangeEditorVazio.setStart(editorEl, 0);
      rangeEditorVazio.collapse(true);
      rangeEditorVazio.getBoundingClientRect = () =>
        ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) as DOMRect;
      sel.removeAllRanges();
      sel.addRange(rangeEditorVazio);
      editorEl.dispatchEvent(new Event('input'));
      expect(paginacoes.at(-1)).toEqual({ inicio: 1, fim: 1, total: 3 });

      // Fallback quando scrollTo e getComputedStyle não existem
      viewportEl.scrollTo = undefined as unknown as typeof viewportEl.scrollTo;
      (fakeWin as unknown as { getComputedStyle?: unknown }).getComputedStyle = undefined;
      Object.defineProperty(editorEl, 'scrollWidth', { configurable: true, value: 1800 });
      component.definirTexto('Texto recalculado sem computedStyle');
      fixture.detectChanges();
      expect(component.navegarPagina(1)).toBe(true);
      expect(viewportEl.scrollLeft).toBe(600);

      // Alternar de volta para scroll limpa estado e timers
      fixture.componentRef.setInput('layout', 'scroll');
      fixture.detectChanges();
      expect(paginacoes.at(-1)).toBeNull();
    } finally {
      createRangeSpy?.mockRestore();
      vi.useRealTimers();
      fixture.nativeElement.remove();
    }
  });

  it('deve lidar com ambiente sem requestAnimationFrame, addEventListener e métricas no destaque paginado', () => {
    // Arrange
    const fakeWin = {
      getSelection: () => null
    } as unknown as Window;

    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: WINDOW_TOKEN, useValue: fakeWin }
      ]
    });

    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('layout', 'paged');
    fixture.detectChanges();

    // Act — texto + destaque paginado com métricas zeradas (com e sem getBoundingClientRect)
    component.definirTexto('Texto curto');
    const originalCreateRange = document.createRange.bind(document);
    let incluirRect = true;
    const spyRange = vi.spyOn(document, 'createRange').mockImplementation(() => {
      const range = originalCreateRange();
      (range as unknown as { getBoundingClientRect?: unknown }).getBoundingClientRect = incluirRect
        ? () => ({ left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 }) as DOMRect
        : undefined;
      return range;
    });
    try {
      fixture.componentRef.setInput('destaque', { texto: 'Texto', inicio: 0, fim: 5 });
      fixture.detectChanges();

      incluirRect = false;
      fixture.componentRef.setInput('destaque', { texto: 'curto', inicio: 6, fim: 11 });
      fixture.detectChanges();
    } finally {
      spyRange.mockRestore();
    }
    fixture.destroy();

    // Assert
    expect(component.obterTexto()).toBe('Texto curto');
  });

  it('deve ocultar o placeholder ao clicar no editor vazio e restaurá-lo ao perder foco ou limpar', () => {
    // Arrange
    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    fixture.detectChanges();

    // Assert inicial
    expect(editorEl.classList.contains('vazio')).toBe(true);

    // Act — clicar no editor vazio oculta o placeholder imediatamente
    editorEl.dispatchEvent(new Event('pointerdown'));
    fixture.detectChanges();
    expect(editorEl.classList.contains('vazio')).toBe(false);

    // Act — sair do editor sem digitar restaura o placeholder
    editorEl.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(editorEl.classList.contains('vazio')).toBe(true);

    // Act — modo leitura ou texto preenchido não altera placeholder no pointerdown
    fixture.componentRef.setInput('modoLeitura', true);
    fixture.detectChanges();
    editorEl.dispatchEvent(new Event('pointerdown'));
    fixture.detectChanges();
    expect(editorEl.classList.contains('vazio')).toBe(true);

    fixture.componentRef.setInput('modoLeitura', false);
    component.definirTexto('Algum texto');
    fixture.detectChanges();
    editorEl.dispatchEvent(new Event('pointerdown'));
    fixture.detectChanges();
    expect(editorEl.classList.contains('vazio')).toBe(false);

    // Act — limpar restaura placeholder
    component.limpar();
    fixture.detectChanges();
    expect(editorEl.classList.contains('vazio')).toBe(true);
  });

  it('deve obter offset apenas quando houver seleção real, aplicar marcador salvo e rolar para trecho', () => {
    // Arrange
    const highlights = new Map<string, unknown>();
    class HighlightMock {
      constructor(public readonly range: Range) {}
    }
    const scrollTo = vi.fn();
    let rafCb: FrameRequestCallback | null = null;
    const fakeWin = {
      getSelection: () => window.getSelection(),
      CSS: { highlights },
      Highlight: HighlightMock,
      innerHeight: 600,
      scrollY: 0,
      scrollTo,
      requestAnimationFrame: vi.fn((cb: FrameRequestCallback) => {
        rafCb = cb;
        return 1;
      }),
      cancelAnimationFrame: vi.fn()
    } as unknown as Window;

    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: WINDOW_TOKEN, useValue: fakeWin }
      ]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    try {
      // Sem seleção -> null
      window.getSelection()?.removeAllRanges();
      expect(component.obterOffsetSelecao()).toBeNull();

      component.definirTexto('Primeira frase. Segunda frase.');
      const textNode = editorEl.firstChild!;

      // Cursor colapsado (clique simples) -> null
      const colapsado = document.createRange();
      colapsado.setStart(textNode, 10);
      colapsado.collapse(true);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(colapsado);
      expect(component.obterOffsetSelecao()).toBeNull();

      // Seleção real -> retorna offset inicial
      const selecionado = document.createRange();
      selecionado.setStart(textNode, 16);
      selecionado.setEnd(textNode, 23);
      sel.removeAllRanges();
      sel.addRange(selecionado);
      expect(component.obterOffsetSelecao()).toBe(16);

      // Marcador aplica highlight audile-marcador e limpa ao destruir
      const seg = { texto: 'Segunda frase.', inicio: 16, fim: 30 };
      fixture.componentRef.setInput('marcador', seg);
      fixture.detectChanges();
      expect(highlights.has('audile-marcador')).toBe(true);

      // Rolar para trecho via rAF (modo rolagem e modo paginado)
      const originalCreateRange = document.createRange.bind(document);
      const spyRange = vi.spyOn(document, 'createRange').mockImplementation(() => {
        const range = originalCreateRange();
        range.getBoundingClientRect = () =>
          ({ left: 0, top: 800, right: 100, bottom: 820, width: 100, height: 20 }) as DOMRect;
        return range;
      });
      try {
        component.rolarParaTrecho(seg);
        (rafCb as FrameRequestCallback | null)?.(0);
        expect(scrollTo).toHaveBeenCalled();

        fixture.componentRef.setInput('layout', 'paged');
        fixture.detectChanges();
        component.rolarParaTrecho(seg);
        (rafCb as FrameRequestCallback | null)?.(0);
      } finally {
        spyRange.mockRestore();
      }

      // Sem requestAnimationFrame e range inexistente (editor vazio)
      (fakeWin as unknown as { requestAnimationFrame?: unknown }).requestAnimationFrame = undefined;
      component.definirTexto('');
      component.rolarParaTrecho(seg);

      // Voltar ao início em modo paginado (sem e com métricas) e em modo rolagem (com e sem scrollTo)
      component.voltarAoInicio();
      const viewportEl = fixture.nativeElement.querySelector('.page-viewport') as HTMLDivElement;
      viewportEl.scrollTo = vi.fn();
      Object.defineProperty(editorEl, 'clientWidth', { configurable: true, value: 600 });
      Object.defineProperty(editorEl, 'scrollWidth', { configurable: true, value: 1800 });
      Object.defineProperty(viewportEl, 'clientWidth', { configurable: true, value: 1000 });
      component.voltarAoInicio();
      expect(viewportEl.scrollTo).toHaveBeenCalled();

      fixture.componentRef.setInput('layout', 'scroll');
      fixture.detectChanges();
      scrollTo.mockClear();
      component.voltarAoInicio();
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

      (fakeWin as unknown as { scrollTo?: unknown }).scrollTo = undefined;
      component.voltarAoInicio();

      fixture.destroy();
      expect(highlights.has('audile-marcador')).toBe(false);
    } finally {
      fixture.nativeElement.remove();
    }
  });
});
