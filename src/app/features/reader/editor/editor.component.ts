import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { SpeechSegment } from '../../../core/models/reading.model';
import { ehArquivoPdf } from '../../../core/services/pdf.service';
import { WINDOW_TOKEN } from '../../../core/tokens/browser.tokens';

const NOME_HIGHLIGHT_LEITURA = 'audile-leitura';
const MARGEM_SUPERIOR_SCROLL = 64;
const MARGEM_INFERIOR_SCROLL = 112;
const FATOR_POSICAO_LEITURA = 0.38;

type WindowComHighlight = Window & {
  readonly CSS?: {
    readonly highlights?: Map<string, unknown>;
  };
  readonly Highlight?: new (...ranges: Range[]) => unknown;
};

type DocumentComCaret = Document & {
  readonly caretPositionFromPoint?: (
    x: number,
    y: number
  ) => { readonly offsetNode: Node; readonly offset: number } | null;
  readonly caretRangeFromPoint?: (x: number, y: number) => Range | null;
};

type ComandoEdicaoNativa = 'delete' | 'insertText';

interface ExecutorEdicaoNativa {
  execCommand?(commandId: ComandoEdicaoNativa, showUI?: boolean, value?: string): boolean;
}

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
  private readonly win = inject(WINDOW_TOKEN) as WindowComHighlight;
  private readonly editorEl = viewChild.required<ElementRef<HTMLDivElement>>('editorEl');

  readonly destaque = input<SpeechSegment | null>(null);
  readonly modoLeitura = input(false);
  readonly textoAlterado = output<string>();
  readonly imagemSolta = output<File>();
  readonly pularLeitura = output<number>();

  protected readonly vazio = signal(true);
  private emEdicaoNativa = false;

  private readonly sincronizarDestaque = effect((onCleanup) => {
    this.aplicarDestaque(this.destaque());
    onCleanup(() => this.limparDestaque());
  });

  obterTexto(): string {
    return lerTextoElemento(this.editorEl().nativeElement);
  }

  obterOffsetCursor(): number {
    const el = this.editorEl().nativeElement;
    const sel = this.win.getSelection();
    if (!sel || sel.rangeCount === 0) return 0;

    const range = sel.getRangeAt(0);
    if (!el.contains(range.startContainer)) return 0;

    return this.calcularOffsetNoElemento(el, range.startContainer, range.startOffset);
  }

  definirTexto(texto: string): void {
    this.editorEl().nativeElement.textContent = texto;
    this.vazio.set(!texto.trim());
  }

  focar(): void {
    this.editorEl().nativeElement.focus();
  }

  limpar(): void {
    const el = this.editorEl().nativeElement;
    el.focus();
    const sel = this.win.getSelection();
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(el);

    if (!this.executarComandoEdicao(el, sel, range, 'delete')) {
      el.textContent = '';
    }

    this.emitirTexto(el);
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

    el.focus();
    if (this.executarComandoEdicao(el, sel, range, 'insertText', conteudo)) {
      this.emitirTexto(el);
      return;
    }

    range.deleteContents();
    const textNode = el.ownerDocument.createTextNode(conteudo);
    range.insertNode(textNode);

    const novoRange = el.ownerDocument.createRange();
    novoRange.setStartAfter(textNode);
    novoRange.collapse(true);
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(novoRange);
    }

    el.normalize();
    this.emitirTexto(el);
  }

  protected aoDigitar(): void {
    if (this.emEdicaoNativa) return;
    this.emitirTexto(this.editorEl().nativeElement);
  }

  protected aoClicar(event: MouseEvent): void {
    if (!this.modoLeitura()) return;
    this.pularLeitura.emit(this.obterOffsetPorPonto(event.clientX, event.clientY));
  }

  protected aoArrastarSobre(event: DragEvent): void {
    const types = event.dataTransfer ? Array.from(event.dataTransfer.types) : [];
    if (types.includes('Files')) {
      event.preventDefault();
    }
  }

  protected aoSoltar(event: DragEvent): void {
    const arquivos = event.dataTransfer ? Array.from(event.dataTransfer.files) : [];
    const arquivo = arquivos.find(
      (item) => item.type.startsWith('image/') || ehArquivoPdf(item)
    );
    if (arquivo) {
      event.preventDefault();
      this.imagemSolta.emit(arquivo);
    }
  }

  private aplicarDestaque(segmento: SpeechSegment | null): void {
    const highlights = this.win.CSS?.highlights;
    const HighlightCtor = this.win.Highlight;

    if (!segmento) {
      highlights?.delete(NOME_HIGHLIGHT_LEITURA);
      return;
    }

    const range = this.criarRangePorOffsets(
      this.editorEl().nativeElement,
      segmento.inicio,
      segmento.fim
    );
    if (!range) {
      highlights?.delete(NOME_HIGHLIGHT_LEITURA);
      return;
    }

    if (highlights && typeof HighlightCtor === 'function') {
      highlights.set(NOME_HIGHLIGHT_LEITURA, new HighlightCtor(range));
    }

    this.rolarParaTrechoSeNecessario(range);
  }

  private rolarParaTrechoSeNecessario(range: Range): void {
    if (
      typeof this.win.scrollTo !== 'function' ||
      typeof range.getBoundingClientRect !== 'function' ||
      this.win.innerHeight <= 0
    ) {
      return;
    }

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    const foraDaAreaVisivel =
      rect.top < MARGEM_SUPERIOR_SCROLL ||
      rect.bottom > this.win.innerHeight - MARGEM_INFERIOR_SCROLL;
    if (!foraDaAreaVisivel) return;

    const destino = Math.max(
      0,
      this.win.scrollY + rect.top - this.win.innerHeight * FATOR_POSICAO_LEITURA
    );
    this.win.scrollTo({ top: destino, behavior: 'smooth' });
  }

  private limparDestaque(): void {
    this.win.CSS?.highlights?.delete(NOME_HIGHLIGHT_LEITURA);
  }

  private criarRangePorOffsets(el: HTMLElement, inicio: number, fim: number): Range | null {
    const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let acumulado = 0;
    let startNode: Node | null = null;
    let startOffset = 0;
    let endNode: Node | null = null;
    let endOffset = 0;

    let node = walker.nextNode();
    while (node) {
      const len = node.textContent!.length;
      if (!startNode && acumulado + len >= inicio) {
        startNode = node;
        startOffset = inicio - acumulado;
      }
      if (acumulado + len >= fim) {
        endNode = node;
        endOffset = fim - acumulado;
        break;
      }
      acumulado += len;
      node = walker.nextNode();
    }

    if (!startNode || !endNode) return null;

    const range = el.ownerDocument.createRange();
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);
    return range;
  }

  private obterOffsetPorPonto(x: number, y: number): number {
    const el = this.editorEl().nativeElement;
    const doc = el.ownerDocument as DocumentComCaret;

    if (typeof doc.caretPositionFromPoint === 'function') {
      const pos = doc.caretPositionFromPoint(x, y);
      if (pos && el.contains(pos.offsetNode)) {
        return this.calcularOffsetNoElemento(el, pos.offsetNode, pos.offset);
      }
    }

    if (typeof doc.caretRangeFromPoint === 'function') {
      const range = doc.caretRangeFromPoint(x, y);
      if (range && el.contains(range.startContainer)) {
        return this.calcularOffsetNoElemento(el, range.startContainer, range.startOffset);
      }
    }

    return this.obterOffsetCursor();
  }

  private calcularOffsetNoElemento(el: HTMLElement, node: Node, offset: number): number {
    const antes = el.ownerDocument.createRange();
    antes.selectNodeContents(el);
    antes.setEnd(node, offset);
    return antes.toString().length;
  }

  private executarComandoEdicao(
    el: HTMLElement,
    sel: Selection | null,
    range: Range,
    comando: ComandoEdicaoNativa,
    conteudo?: string
  ): boolean {
    const executor = el.ownerDocument as unknown as ExecutorEdicaoNativa;
    if (!sel || typeof executor.execCommand !== 'function') {
      return false;
    }

    sel.removeAllRanges();
    sel.addRange(range);
    this.emEdicaoNativa = true;
    try {
      return executor.execCommand(comando, false, conteudo);
    } finally {
      this.emEdicaoNativa = false;
    }
  }

  private emitirTexto(el: HTMLElement): void {
    const texto = lerTextoElemento(el);
    this.vazio.set(!texto.trim());
    this.textoAlterado.emit(texto);
  }

  private estaNoFinal(el: HTMLElement, range: Range): boolean {
    const pos = range.cloneRange();
    pos.selectNodeContents(el);
    pos.setStart(range.endContainer, range.endOffset);
    return pos.toString().trim() === '';
  }
}
