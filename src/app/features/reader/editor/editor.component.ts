import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  viewChild
} from '@angular/core';
import { WINDOW_TOKEN } from '../../../core/tokens/browser.tokens';

function lerTextoElemento(el: HTMLElement): string {
  const bruto = typeof el.innerText === 'string' ? el.innerText : el.textContent!;
  return bruto.replace(/\r\n?/g, '\n');
}

@Component({
  selector: 'app-editor',
  standalone: true,
  templateUrl: './editor.component.html',
  styleUrl: './editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EditorComponent {
  private readonly win = inject(WINDOW_TOKEN);
  private readonly editorEl = viewChild.required<ElementRef<HTMLDivElement>>('editorEl');

  readonly textoAlterado = output<string>();
  readonly imagemSolta = output<File>();

  obterTexto(): string {
    return lerTextoElemento(this.editorEl().nativeElement);
  }

  definirTexto(texto: string): void {
    this.editorEl().nativeElement.textContent = texto;
  }

  focar(): void {
    this.editorEl().nativeElement.focus();
  }

  limpar(): void {
    const el = this.editorEl().nativeElement;
    el.textContent = '';
    this.textoAlterado.emit('');
    el.focus();
  }

  inserirTexto(textoLimpo: string): void {
    if (!textoLimpo) return;

    const el = this.editorEl().nativeElement;
    const sel = this.win.getSelection();
    let range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;

    if (!range || !el.contains(range.commonAncestorContainer)) {
      range = el.ownerDocument.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
    }

    const textoAtual = lerTextoElemento(el);
    let conteudo = textoLimpo;

    if (range.collapsed && textoAtual.trim() && this.estaNoFinal(el, range)) {
      const sufixoAtual = textoAtual.endsWith('\n\n')
        ? ''
        : textoAtual.endsWith('\n')
          ? '\n'
          : '\n\n';
      conteudo = sufixoAtual + textoLimpo;
    }

    range.deleteContents();
    const textNode = el.ownerDocument.createTextNode(conteudo);
    range.insertNode(textNode);

    const novoRange = el.ownerDocument.createRange();
    novoRange.setStartAfter(textNode);
    novoRange.collapse(true);
    el.focus();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(novoRange);
    }

    el.normalize();
    this.textoAlterado.emit(lerTextoElemento(el));
  }

  protected aoDigitar(): void {
    const el = this.editorEl().nativeElement;
    const texto = lerTextoElemento(el);
    if (!texto.trim() && el.innerHTML !== '') {
      el.textContent = '';
    }
    this.textoAlterado.emit(texto);
  }

  protected aoArrastarSobre(event: DragEvent): void {
    const types = event.dataTransfer ? Array.from(event.dataTransfer.types) : [];
    if (types.includes('Files')) {
      event.preventDefault();
    }
  }

  protected aoSoltar(event: DragEvent): void {
    const arquivos = event.dataTransfer ? Array.from(event.dataTransfer.files) : [];
    const imagem = arquivos.find((arquivo) => arquivo.type.startsWith('image/'));
    if (imagem) {
      event.preventDefault();
      this.imagemSolta.emit(imagem);
    }
  }

  private estaNoFinal(el: HTMLElement, range: Range): boolean {
    const pos = range.cloneRange();
    pos.selectNodeContents(el);
    pos.setStart(range.endContainer, range.endOffset);
    return pos.toString().trim() === '';
  }
}
