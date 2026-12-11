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

  it('registra edições nativas, emite uma vez e não modifica o DOM no desfazer', () => {
    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const editor = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const editorComponent = fixture.componentInstance;
    const alteracoes: string[] = [];
    editorComponent.textoAlterado.subscribe((texto) => alteracoes.push(texto));
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const anterior = Object.getOwnPropertyDescriptor(document, 'execCommand');
    const comando = vi.fn((nome: string, _mostrar: boolean, conteudo?: string) => {
      expect(window.getSelection()!.getRangeAt(0).commonAncestorContainer === editor).toBe(true);
      editor.innerHTML = '<br>';
      if (nome === 'insertHTML') editor.innerHTML = conteudo!;
      editor.dispatchEvent(new Event('input'));
      return true;
    });
    Object.defineProperty(document, 'execCommand', { configurable: true, value: comando });
    try {
      editorComponent.definirTexto('Antes');
      editorComponent.limpar();
      fixture.detectChanges();
      expect(editor.classList.contains('vazio')).toBe(true);
      expect(editor.innerHTML).toBe('<br>');
      expect(comando).toHaveBeenLastCalledWith('delete', false, undefined);
      expect(alteracoes).toEqual(['']);

      editorComponent.inserirTexto('Novo <b>literal</b>');
      expect(comando).toHaveBeenLastCalledWith(
        'insertHTML', false, '<span>Novo &lt;b&gt;literal&lt;/b&gt;</span>'
      );
      expect(editor.querySelector('b')).toBeNull();
      expect(alteracoes).toEqual(['', 'Novo <b>literal</b>']);
      editor.innerHTML = '<br>';
      editor.dispatchEvent(new InputEvent('input', { inputType: 'historyUndo' }));
      expect(editor.innerHTML).toBe('<br>');
      expect(alteracoes).toEqual(['', 'Novo <b>literal</b>', '']);

      comando.mockReturnValueOnce(false);
      editorComponent.inserirTexto('Fallback');
      expect(editorComponent.obterTexto()).toBe('Fallback');
      expect(alteracoes.at(-1)).toBe('Fallback');
    } finally {
      if (anterior) Object.defineProperty(document, 'execCommand', anterior);
      else Reflect.deleteProperty(document, 'execCommand');
      fixture.nativeElement.remove();
    }
  });

  it('deve aceitar dragover de arquivos e emitir imagemSolta no drop', () => {
    TestBed.configureTestingModule({
      imports: [EditorComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(EditorComponent);
    const component = fixture.componentInstance;
    const editorEl = fixture.nativeElement.querySelector('#editor') as HTMLDivElement;
    const imagens: File[] = [];
    component.imagemSolta.subscribe((f) => imagens.push(f));
    fixture.detectChanges();

    const arquivoImagem = new File(['png'], 'print.png', { type: 'image/png' });
    const arquivoTexto = new File(['txt'], 'nota.txt', { type: 'text/plain' });

    const dragFiles = new Event('dragover', { cancelable: true }) as DragEvent;
    Object.defineProperty(dragFiles, 'dataTransfer', { value: { types: ['Files'] } });

    const dragSemData = new Event('dragover', { cancelable: true }) as DragEvent;

    const dropImagem = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(dropImagem, 'dataTransfer', {
      value: { files: [arquivoTexto, arquivoImagem] }
    });

    const dropSemData = new Event('drop', { cancelable: true }) as DragEvent;

    editorEl.dispatchEvent(dragFiles);
    editorEl.dispatchEvent(dragSemData);
    editorEl.dispatchEvent(dropImagem);
    editorEl.dispatchEvent(dropSemData);

    expect(dragFiles.defaultPrevented).toBe(true);
    expect(dragSemData.defaultPrevented).toBe(false);
    expect(dropImagem.defaultPrevented).toBe(true);
    expect(dropSemData.defaultPrevented).toBe(false);
    expect(imagens).toEqual([arquivoImagem]);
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

      // Destaque atravessando os dois nós de texto
      fixture.componentRef.setInput('destaque', { texto: 'lá mundo', inicio: 1, fim: 9 });
      fixture.detectChanges();
      const hl = highlights.get('audile-leitura') as HighlightMock | undefined;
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
});
