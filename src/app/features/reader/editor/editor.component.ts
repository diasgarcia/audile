import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild
} from '@angular/core';
import {
  FontSizePreset,
  LAYOUT_PADRAO,
  PageProgress,
  ReadingLayout,
  SpeechSegment,
  TAMANHO_FONTE_PADRAO
} from '../../../core/models/reading.model';
import { WINDOW_TOKEN } from '../../../core/tokens/browser.tokens';
import { PageScrubberComponent } from './page-scrubber/page-scrubber.component';

const NOME_HIGHLIGHT_LEITURA = 'audile-leitura';
const NOME_HIGHLIGHT_FRASE = 'audile-frase';
const NOME_HIGHLIGHT_MARCADOR = 'audile-marcador';
const MARGEM_SUPERIOR_SCROLL = 64;
const MARGEM_INFERIOR_SCROLL = 112;
const FATOR_POSICAO_LEITURA = 0.38;
const COOLDOWN_RODA_MS = 260;
const DURACAO_SCROLL_PROGRAMATICO_MS = 450;
const TOLERANCIA_CHEGADA_SCROLL_PX = 2;
const MAX_PAGINAS_VISIVEIS = 3;
const LARGURA_MIN_DUAS_PAGINAS = 1280;
const LARGURA_MIN_TRES_PAGINAS = 1980;
const TAGS_BLOCO = new Set(['DIV', 'P', 'LI', 'BLOCKQUOTE']);

interface ParteTextoDom {
  readonly node: Text;
  readonly inicio: number;
  readonly fim: number;
}

interface StopPaginacao {
  readonly offsetPassos: number;
  readonly inicio: number;
  readonly fim: number;
  readonly colunasFoco: number;
}

interface MetricasPaginacao {
  readonly colWidth: number;
  readonly colGap: number;
  readonly passo: number;
  readonly viewportWidth: number;
  readonly scrollWidth: number;
  readonly capacidade: number;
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

function calcularCapacidadeTela(viewportWidth: number): number {
  if (viewportWidth >= LARGURA_MIN_TRES_PAGINAS) return MAX_PAGINAS_VISIVEIS;
  if (viewportWidth >= LARGURA_MIN_DUAS_PAGINAS) return 2;
  return 1;
}

function gerarStopsPaginacao(total: number, capacidade: number): readonly StopPaginacao[] {
  if (total <= 1) {
    return [{ offsetPassos: 0, inicio: 1, fim: 1, colunasFoco: 1 }];
  }

  if (capacidade === 2) {
    const stops: StopPaginacao[] = [{ offsetPassos: 0, inicio: 1, fim: 1, colunasFoco: 1 }];
    for (let k = 1; k < total; k += 1) {
      stops.push({ offsetPassos: k - 0.5, inicio: k, fim: k + 1, colunasFoco: 2 });
    }
    stops.push({ offsetPassos: total - 1, inicio: total, fim: total, colunasFoco: 1 });
    return stops;
  }

  if (capacidade === 3) {
    return Array.from({ length: total }, (_, i) => ({
      offsetPassos: i,
      inicio: i + 1,
      fim: i + 1,
      colunasFoco: 3
    }));
  }

  return Array.from({ length: total }, (_, i) => ({
    offsetPassos: i,
    inicio: i + 1,
    fim: i + 1,
    colunasFoco: 1
  }));
}

function encontrarStopMaisProximo(
  scrollLeft: number,
  stops: readonly StopPaginacao[],
  passo: number
): number {
  let melhorIndice = 0;
  let menorDistancia = Number.POSITIVE_INFINITY;
  for (let i = 0; i < stops.length; i += 1) {
    const distancia = Math.abs(scrollLeft - stops[i]!.offsetPassos * passo);
    if (distancia < menorDistancia) {
      menorDistancia = distancia;
      melhorIndice = i;
    }
  }
  return melhorIndice;
}

function encontrarStopParaPagina(
  paginaAlvo: number,
  posicaoAtual: number,
  stops: readonly StopPaginacao[]
): number {
  const atual = stops[posicaoAtual]!;
  if (paginaAlvo >= atual.inicio && paginaAlvo <= atual.fim) {
    return posicaoAtual;
  }

  if (paginaAlvo > atual.fim) {
    let i = posicaoAtual + 1;
    while (i < stops.length - 1 && stops[i]!.fim < paginaAlvo) {
      i += 1;
    }
    return i;
  }

  let i = posicaoAtual - 1;
  while (i > 0 && stops[i]!.inicio > paginaAlvo) {
    i -= 1;
  }
  return i;
}

function obterRectVisivelRange(range: Range, editorEl: HTMLElement): DOMRect | null {
  if (typeof range.getBoundingClientRect === 'function') {
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return rect;
    }
  }

  if (range.collapsed && range.startContainer.nodeType === Node.TEXT_NODE && range.startOffset > 0) {
    const sonda = editorEl.ownerDocument.createRange();
    sonda.setStart(range.startContainer, range.startOffset - 1);
    sonda.setEnd(range.startContainer, range.startOffset);
    if (typeof sonda.getBoundingClientRect === 'function') {
      const rect = sonda.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return rect;
      }
    }
  }

  if (range.collapsed && range.startContainer.nodeType === Node.ELEMENT_NODE) {
    const container = range.startContainer as HTMLElement;
    const candidatos: (Node | undefined)[] = [
      container.childNodes[range.startOffset],
      container.childNodes[range.startOffset - 1]
    ];
    for (const no of candidatos) {
      if (no && no.nodeType === Node.ELEMENT_NODE) {
        const rect = (no as HTMLElement).getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
          return rect;
        }
      }
    }
    if (container !== editorEl) {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return rect;
      }
    }
  }

  return null;
}

@Component({
  selector: 'app-editor',
  imports: [PageScrubberComponent],
  templateUrl: './editor.component.html',
  styleUrl: './editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EditorComponent {
  private readonly win = inject(WINDOW_TOKEN) as WindowComHighlight;
  private readonly editorEl = viewChild.required<ElementRef<HTMLDivElement>>('editorEl');
  private readonly viewportEl = viewChild.required<ElementRef<HTMLDivElement>>('viewportEl');
  private readonly trackEl = viewChild.required<ElementRef<HTMLDivElement>>('trackEl');

  readonly destaque = input<SpeechSegment | null>(null);
  readonly fraseAtiva = input<SpeechSegment | null>(null);
  readonly marcador = input<SpeechSegment | null>(null);
  readonly modoLeitura = input(false);
  readonly travarPaginacao = input(false);
  readonly layout = input<ReadingLayout>(LAYOUT_PADRAO);
  readonly tamanhoFonte = input<FontSizePreset>(TAMANHO_FONTE_PADRAO);

  readonly textoAlterado = output<string>();
  readonly pularLeitura = output<number>();
  readonly paginacaoAlterada = output<PageProgress | null>();

  protected readonly vazio = signal(true);
  protected readonly ocultarPlaceholder = signal(false);
  protected readonly paginado = computed(() => this.layout() === 'paged');
  protected readonly larguraTrilha = signal<number | null>(null);
  protected readonly recuoEsquerdo = signal<number | null>(null);
  protected readonly posicaoAtual = signal(0);
  protected readonly totalPaginas = signal(1);
  protected readonly stopsPaginacao = signal<readonly StopPaginacao[]>([
    { offsetPassos: 0, inicio: 1, fim: 1, colunasFoco: 1 }
  ]);
  protected readonly offsetsAncoras = signal<readonly number[]>([0]);

  protected readonly maxPosicao = computed(() => Math.max(0, this.stopsPaginacao().length - 1));
  protected readonly colunasFocoAtivas = computed(
    () => this.stopsPaginacao()[this.posicaoAtual()]!.colunasFoco
  );
  protected readonly arrastandoScrubber = signal(false);
  protected readonly rotuloScrubber = computed(() => {
    const stop = this.stopsPaginacao()[this.posicaoAtual()]!;
    const total = this.totalPaginas();
    return stop.inicio === stop.fim
      ? `${stop.inicio}/${total}`
      : `${stop.inicio}–${stop.fim}/${total}`;
  });

  private emEdicaoNativa = false;
  private ultimaRodaMs = 0;
  private frameMedicao: number | null = null;
  private alvoScrollProgramatico: number | null = null;
  private timerScrollProgramatico: ReturnType<typeof setTimeout> | null = null;

  private readonly sincronizarDestaque = effect((onCleanup) => {
    const palavra = this.destaque();
    const frase = this.fraseAtiva();
    untracked(() => {
      this.aplicarHighlight(NOME_HIGHLIGHT_FRASE, frase, !palavra);
      this.aplicarHighlight(NOME_HIGHLIGHT_LEITURA, palavra, true);
    });
    onCleanup(() => this.limparDestaque());
  });

  private readonly sincronizarMarcador = effect((onCleanup) => {
    const marcador = this.marcador();
    untracked(() => {
      this.aplicarHighlight(NOME_HIGHLIGHT_MARCADOR, marcador, false);
    });
    onCleanup(() => this.win.CSS?.highlights?.delete(NOME_HIGHLIGHT_MARCADOR));
  });

  private readonly sincronizarPaginacao = effect((onCleanup) => {
    const emPaginas = this.paginado();
    this.tamanhoFonte();

    if (!emPaginas) {
      this.cancelarTimersPaginacao();
      this.larguraTrilha.set(null);
      this.recuoEsquerdo.set(null);
      this.posicaoAtual.set(0);
      this.totalPaginas.set(1);
      this.stopsPaginacao.set([{ offsetPassos: 0, inicio: 1, fim: 1, colunasFoco: 1 }]);
      this.offsetsAncoras.set([0]);
      this.arrastandoScrubber.set(false);
      this.paginacaoAlterada.emit(null);
      return;
    }

    untracked(() => this.agendarMedicaoPaginas(false));

    const aoRedimensionar = (): void => {
      this.medirPaginas(false);
      const metrics = this.obterMetricasPaginacao();
      if (metrics) {
        this.ajustarScrollInstantaneo(this.posicaoAtual(), metrics.passo);
      }
    };

    const temResizeEvent = typeof this.win.addEventListener === 'function';
    if (temResizeEvent) {
      this.win.addEventListener('resize', aoRedimensionar);
    }

    onCleanup(() => {
      this.cancelarTimersPaginacao();
      if (temResizeEvent) {
        this.win.removeEventListener('resize', aoRedimensionar);
      }
    });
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

  obterOffsetSelecao(): number | null {
    const el = this.editorEl().nativeElement;
    const sel = this.win.getSelection();
    if (!sel || sel.rangeCount === 0) return null;

    const range = sel.getRangeAt(0);
    if (range.collapsed || !el.contains(range.startContainer)) return null;

    return this.calcularOffsetNoElemento(el, range.startContainer, range.startOffset);
  }

  rolarParaTrecho(segmento: SpeechSegment): void {
    const executar = (): void => {
      if (this.paginado()) {
        this.medirPaginas(false);
      }
      const range = this.criarRangePorOffsets(
        this.editorEl().nativeElement,
        segmento.inicio,
        segmento.fim
      );
      if (range) {
        this.rolarParaTrechoSeNecessario(range);
      }
    };

    if (typeof this.win.requestAnimationFrame === 'function') {
      this.win.requestAnimationFrame(executar);
    } else {
      executar();
    }
  }

  voltarAoInicio(): void {
    if (this.paginado()) {
      const metrics = this.obterMetricasPaginacao();
      if (metrics) {
        this.irParaPosicao(0, metrics.passo);
      }
      return;
    }

    if (typeof this.win.scrollTo === 'function') {
      this.win.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  definirTexto(texto: string): void {
    this.editorEl().nativeElement.textContent = texto;
    this.vazio.set(!texto.trim());
    this.ocultarPlaceholder.set(false);
    this.agendarMedicaoPaginas(false);
  }

  focar(): void {
    this.editorEl().nativeElement.focus();
  }

  navegarPagina(delta: -1 | 1): boolean {
    if (!this.paginado() || this.travarPaginacao()) return false;
    const metrics = this.obterMetricasPaginacao();
    if (!metrics) return false;

    const destino = Math.max(0, Math.min(this.maxPosicao(), this.posicaoAtual() + delta));
    if (destino === this.posicaoAtual()) return false;

    this.irParaPosicao(destino, metrics.passo);
    return true;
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

    this.ocultarPlaceholder.set(false);
    this.emitirTexto(el, false);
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

    this.emitirTexto(el, false);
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
      this.emitirTexto(el, true);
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
    this.emitirTexto(el, true);
  }

  protected aoPressionarEditor(): void {
    if (this.vazio() && !this.modoLeitura()) {
      this.ocultarPlaceholder.set(true);
    }
  }

  protected aoDesfocarEditor(): void {
    this.ocultarPlaceholder.set(false);
  }

  protected aoDigitar(): void {
    if (this.emEdicaoNativa) return;
    this.emitirTexto(this.editorEl().nativeElement, true);
  }

  protected aoSoltarTecla(): void {
    if (!this.paginado() || this.modoLeitura()) return;
    this.agendarMedicaoPaginas(true);
  }

  protected aoClicar(event: MouseEvent): void {
    if (!this.modoLeitura()) return;
    this.pularLeitura.emit(this.obterOffsetPorPonto(event.clientX, event.clientY));
  }

  protected aoUsarRoda(event: WheelEvent): void {
    if (!this.paginado() || this.travarPaginacao()) return;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.deltaY === 0) return;

    event.preventDefault();
    const agora = Date.now();
    if (agora - this.ultimaRodaMs < COOLDOWN_RODA_MS) return;

    this.ultimaRodaMs = agora;
    this.navegarPagina(event.deltaY > 0 ? 1 : -1);
  }

  protected aoRolarPaginas(): void {
    if (!this.paginado() || this.travarPaginacao() || this.arrastandoScrubber()) return;
    const viewport = this.viewportEl().nativeElement;
    if (this.alvoScrollProgramatico !== null) {
      if (Math.abs(viewport.scrollLeft - this.alvoScrollProgramatico) <= TOLERANCIA_CHEGADA_SCROLL_PX) {
        this.limparScrollProgramatico();
      }
      return;
    }

    const metrics = this.obterMetricasPaginacao();
    if (!metrics) return;

    const posicao = encontrarStopMaisProximo(
      viewport.scrollLeft,
      this.stopsPaginacao(),
      metrics.passo
    );
    this.atualizarPosicaoAtual(posicao, this.totalPaginas());
  }

  protected aoSelecionarScrubber(posicao: number): void {
    if (!this.paginado() || this.travarPaginacao()) return;
    const metrics = this.obterMetricasPaginacao();
    if (!metrics) return;

    this.limparScrollProgramatico();
    const destino = Math.max(0, Math.min(this.maxPosicao(), posicao));
    this.atualizarPosicaoAtual(destino, this.totalPaginas());
    this.ajustarScrollInstantaneo(destino, metrics.passo);
  }

  protected aoAlterarArrasteScrubber(arrastando: boolean): void {
    this.arrastandoScrubber.set(arrastando);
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
    if (this.paginado()) {
      const metrics = this.obterMetricasPaginacao();
      if (metrics) {
        this.acompanharRangePaginado(range, metrics, this.totalPaginas());
      }
      return;
    }

    if (
      typeof range.getBoundingClientRect !== 'function' ||
      typeof this.win.scrollTo !== 'function' ||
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

  private acompanharRangePaginado(
    range: Range,
    metrics: MetricasPaginacao,
    total: number
  ): void {
    const editor = this.editorEl().nativeElement;
    const rect = obterRectVisivelRange(range, editor);
    if (!rect) return;

    const editorRect = editor.getBoundingClientRect();
    const relLeft = Math.max(0, rect.left - editorRect.left);
    const paginaAlvo = Math.max(1, Math.min(total, Math.floor(relLeft / metrics.passo) + 1));

    const stops = this.stopsPaginacao();
    const novoPos = encontrarStopParaPagina(paginaAlvo, this.posicaoAtual(), stops);
    const alvoLeft = stops[novoPos]!.offsetPassos * metrics.passo;
    const viewport = this.viewportEl().nativeElement;

    if (novoPos !== this.posicaoAtual() || Math.abs(viewport.scrollLeft - alvoLeft) > 4) {
      this.irParaPosicao(novoPos, metrics.passo);
    }
  }

  private acompanharCursorPaginado(metrics: MetricasPaginacao, total: number): void {
    const el = this.editorEl().nativeElement;
    const sel = this.win.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    if (!el.contains(range.startContainer)) return;

    this.acompanharRangePaginado(range, metrics, total);
  }

  private agendarMedicaoPaginas(acompanharCursor: boolean): void {
    if (!this.paginado()) return;

    this.medirPaginas(acompanharCursor);
    if (typeof this.win.requestAnimationFrame !== 'function') return;

    if (this.frameMedicao !== null && typeof this.win.cancelAnimationFrame === 'function') {
      this.win.cancelAnimationFrame(this.frameMedicao);
    }
    this.frameMedicao = this.win.requestAnimationFrame(() => {
      this.frameMedicao = null;
      this.medirPaginas(acompanharCursor);
    });
  }

  private medirPaginas(acompanharCursor: boolean): void {
    const metrics = this.obterMetricasPaginacao();
    if (!metrics) return;

    const { colWidth, colGap, passo, viewportWidth, scrollWidth, capacidade } = metrics;
    const total = Math.max(1, Math.round((scrollWidth + colGap) / passo));
    const stops = gerarStopsPaginacao(total, capacidade);
    const padEsquerdo = Math.max(0, Math.round((viewportWidth - colWidth) / 2));
    const largura = Math.ceil(viewportWidth + (total - 1) * passo);

    // Atualiza a largura da trilha no DOM de forma síncrona para evitar clamping em scrollTo imediato.
    const track = this.trackEl().nativeElement;
    track.style.width = `${largura}px`;
    track.style.paddingLeft = `${padEsquerdo}px`;

    this.recuoEsquerdo.set(padEsquerdo);
    this.larguraTrilha.set(largura);
    this.totalPaginas.set(total);
    this.stopsPaginacao.set(stops);
    this.offsetsAncoras.set(stops.map((s) => Math.round(s.offsetPassos * passo)));

    const posicao = Math.min(this.posicaoAtual(), stops.length - 1);
    this.atualizarPosicaoAtual(posicao, total);

    if (acompanharCursor && !this.modoLeitura()) {
      this.acompanharCursorPaginado(metrics, total);
    }
  }

  private obterMetricasPaginacao(): MetricasPaginacao | null {
    const viewport = this.viewportEl().nativeElement;
    const editor = this.editorEl().nativeElement;
    const colWidth = editor.clientWidth;
    const viewportWidth = viewport.clientWidth;
    if (colWidth <= 0 || viewportWidth <= 0) return null;

    const estilo =
      typeof this.win.getComputedStyle === 'function' ? this.win.getComputedStyle(editor) : null;
    const colGap = Number.parseFloat(estilo?.columnGap ?? '0') || 0;
    const passo = colWidth + colGap;

    return {
      colWidth,
      colGap,
      passo,
      viewportWidth,
      scrollWidth: Math.max(colWidth, editor.scrollWidth),
      capacidade: calcularCapacidadeTela(viewportWidth)
    };
  }

  private irParaPosicao(posicao: number, passo: number): void {
    this.atualizarPosicaoAtual(posicao, this.totalPaginas());
    const stop = this.stopsPaginacao()[posicao]!;
    const viewport = this.viewportEl().nativeElement;
    const left = Math.round(stop.offsetPassos * passo);
    if (typeof viewport.scrollTo === 'function') {
      this.marcarScrollProgramatico(left);
      viewport.scrollTo({ left, behavior: 'smooth' });
    } else {
      viewport.scrollLeft = left;
    }
  }

  private marcarScrollProgramatico(alvoLeft: number): void {
    this.limparScrollProgramatico();
    this.alvoScrollProgramatico = alvoLeft;
    this.timerScrollProgramatico = setTimeout(() => {
      this.alvoScrollProgramatico = null;
      this.timerScrollProgramatico = null;
    }, DURACAO_SCROLL_PROGRAMATICO_MS);
  }

  private limparScrollProgramatico(): void {
    this.alvoScrollProgramatico = null;
    if (this.timerScrollProgramatico !== null) {
      clearTimeout(this.timerScrollProgramatico);
      this.timerScrollProgramatico = null;
    }
  }

  private ajustarScrollInstantaneo(posicao: number, passo: number): void {
    const stop = this.stopsPaginacao()[posicao]!;
    this.viewportEl().nativeElement.scrollLeft = Math.round(stop.offsetPassos * passo);
  }

  private atualizarPosicaoAtual(posicao: number, total: number): void {
    this.posicaoAtual.set(posicao);
    const stop = this.stopsPaginacao()[posicao]!;
    this.paginacaoAlterada.emit({ inicio: stop.inicio, fim: stop.fim, total });
  }

  private cancelarTimersPaginacao(): void {
    this.limparScrollProgramatico();
    if (this.frameMedicao !== null && typeof this.win.cancelAnimationFrame === 'function') {
      this.win.cancelAnimationFrame(this.frameMedicao);
      this.frameMedicao = null;
    }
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

  private emitirTexto(el: HTMLElement, acompanharCursor: boolean): void {
    const texto = lerTextoElemento(el);
    this.vazio.set(!texto.trim());
    this.textoAlterado.emit(texto);
    this.agendarMedicaoPaginas(acompanharCursor);
  }

  private estaNoFinal(el: HTMLElement, range: Range): boolean {
    const pos = range.cloneRange();
    pos.selectNodeContents(el);
    pos.setStart(range.endContainer, range.endOffset);
    return pos.toString().trim() === '';
  }
}
