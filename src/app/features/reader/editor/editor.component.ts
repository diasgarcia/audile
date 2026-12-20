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
import { WINDOW_TOKEN } from '../../../core/tokens/browser.tokens';

const NOME_HIGHLIGHT_LEITURA = 'audile-leitura';
const NOME_HIGHLIGHT_FRASE = 'audile-frase';
const MARGEM_SUPERIOR_SCROLL = 64;
const MARGEM_INFERIOR_SCROLL = 112;
const FATOR_POSICAO_LEITURA = 0.38;
const TAGS_BLOCO = new Set(['DIV', 'P', 'LI', 'BLOCKQUOTE']);

interface ParteTextoDom {
  readonly node: Text;
  readonly inicio: number;
  readonly fim: number;
}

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

function percorrerDomTexto(el: HTMLElement): {
  readonly texto: string;
  readonly partes: readonly ParteTextoDom[];
} {
  let texto = '';
  const partes: ParteTextoDom[] = [];

  const visitar = (no: Node): void => {
    if (no.nodeType === Node.TEXT_NODE) {
      const valor = no.textContent!.replace(/\r\n?/g, '\n');
      if (valor.length > 0) {
        const inicio = texto.length;
        texto += valor;
        partes.push({ node: no as Text, inicio, fim: texto.length });
      }
      return;
    }

    if (no.nodeType !== Node.ELEMENT_NODE) return;

    const elemento = no as HTMLElement;
    if (elemento.tagName === 'BR') {
      if (elemento.nextSibling !== null) {
        texto += '\n';
      }
      return;
    }

    const ehBloco = elemento !== el && TAGS_BLOCO.has(elemento.tagName);
    if (ehBloco && texto.length > 0) {
      texto += '\n';
    }

    for (let filho = elemento.firstChild; filho; filho = filho.nextSibling) {
      visitar(filho);
    }
  };

  visitar(el);
  return { texto, partes };
}

function lerTextoElemento(el: HTMLElement): string {
  return percorrerDomTexto(el).texto;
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
  readonly fraseAtiva = input<SpeechSegment | null>(null);
  readonly modoLeitura = input(false);
  readonly textoAlterado = output<string>();
  readonly pularLeitura = output<number>();

  protected readonly vazio = signal(true);
  private emEdicaoNativa = false;

  private readonly sincronizarDestaque = effect((onCleanup) => {
    const palavra = this.destaque();
    this.aplicarHighlight(NOME_HIGHLIGHT_FRASE, this.fraseAtiva(), !palavra);
    this.aplicarHighlight(NOME_HIGHLIGHT_LEITURA, palavra, true);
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

  substituirTexto(texto: string): void {
    const el = this.editorEl().nativeElement;
    el.focus();
    const sel = this.win.getSelection();
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(el);

    if (!this.executarComandoEdicao(el, sel, range, 'insertText', texto)) {
      el.textContent = texto;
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

  private aplicarHighlight(
    nome: string,
    segmento: SpeechSegment | null,
    rolar: boolean
  ): void {
    const highlights = this.win.CSS?.highlights;
    const HighlightCtor = this.win.Highlight;

    if (!segmento) {
      highlights?.delete(nome);
      return;
    }

    const range = this.criarRangePorOffsets(
      this.editorEl().nativeElement,
      segmento.inicio,
      segmento.fim
    );
    if (!range) {
      highlights?.delete(nome);
      return;
    }

    if (highlights && typeof HighlightCtor === 'function') {
      highlights.set(nome, new HighlightCtor(range));
    }

    if (rolar) {
      this.rolarParaTrechoSeNecessario(range);
    }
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
    this.win.CSS?.highlights?.delete(NOME_HIGHLIGHT_FRASE);
    this.win.CSS?.highlights?.delete(NOME_HIGHLIGHT_LEITURA);
  }

  private criarRangePorOffsets(el: HTMLElement, inicio: number, fim: number): Range | null {
    const { partes } = percorrerDomTexto(el);
    let startNode: Text | null = null;
    let startOffset = 0;
    let endNode: Text | null = null;
    let endOffset = 0;

    for (const parte of partes) {
      if (!startNode && parte.fim >= inicio) {
        startNode = parte.node;
        startOffset = Math.max(0, inicio - parte.inicio);
      }
      if (parte.fim >= fim) {
        endNode = parte.node;
        endOffset = Math.max(0, fim - parte.inicio);
        break;
      }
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
    const { partes } = percorrerDomTexto(el);
    const parteExata = partes.find((parte) => parte.node === node);
    if (parteExata) {
      return parteExata.inicio + Math.min(offset, parteExata.fim - parteExata.inicio);
    }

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
