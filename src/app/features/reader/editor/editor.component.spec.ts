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
});
