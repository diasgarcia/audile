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
});
