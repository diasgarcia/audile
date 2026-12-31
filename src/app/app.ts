import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild
} from '@angular/core';
import {
  AppTheme,
  FONT_SIZE_PX,
  FontSizePreset,
  LAYOUT_PADRAO,
  PageProgress,
  PdfPageRange,
  ReadingLanguageCode,
  ReadingLayout,
  SpeechSegment,
  TAMANHO_FONTE_PADRAO,
  TEXTO_BOAS_VINDAS,
  TranslationRequest,
  VELOCIDADES_LEITURA
} from './core/models/reading.model';
import { ImportService } from './core/services/import/import.service';
import { SpeechService } from './core/services/speech/speech.service';
import { StatusService } from './core/services/status/status.service';
import { StorageService } from './core/services/storage/storage.service';
import { TranslationService } from './core/services/translation/translation.service';
import { SHARE_TARGET_CONSUMER_TOKEN, WINDOW_TOKEN } from './core/tokens/browser.tokens';
import {
  compartilharConteudo,
  decodificarPayloadCompartilhado,
  extrairPayloadHashCompartilhado,
  ResultadoCompartilhamento
} from './core/utils/share-link/share-link.util';
import { limparParametroCompartilhamento } from './core/utils/share-target/share-target.util';
import {
  calcularEstatisticas,
  dividirEmSegmentos,
  formatarNomeVoz,
  formatarTituloAba,
  obterConfigIdioma,
  tratarTexto
} from './core/utils/text/text.util';
import { EditorComponent } from './features/reader/editor/editor.component';
import { ImageCropperComponent } from './features/reader/image-cropper/image-cropper.component';
import { PdfRangeComponent } from './features/reader/pdf-range/pdf-range.component';
import { StatusBarComponent } from './features/reader/status-bar/status-bar.component';
import { ToolbarComponent } from './features/reader/toolbar/toolbar.component';
import { RepoLinkComponent } from './shared/repo-link/repo-link.component';

@Component({
  selector: 'app-root',
  imports: [
    EditorComponent,
    ImageCropperComponent,
    PdfRangeComponent,
    RepoLinkComponent,
    StatusBarComponent,
    ToolbarComponent
  ],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:paste)': 'aoColarDocumento($event)',
    '(document:keydown)': 'aoPressionarTecla($event)',
    '(document:dragover)': 'aoArrastarSobreDocumento($event)',
    '(document:drop)': 'aoSoltarNoDocumento($event)',
    '(window:hashchange)': 'aoAlterarHash()',
    '(window:popstate)': 'aoAlterarHash()'
  }
})
export class AppComponent implements AfterViewInit {
  private readonly win = inject(WINDOW_TOKEN);
  private readonly storage = inject(StorageService);
  protected readonly importacao = inject(ImportService);
  protected readonly status = inject(StatusService);
  protected readonly speech = inject(SpeechService);
  protected readonly translation = inject(TranslationService);
  private readonly consumirCompartilhamento = inject(SHARE_TARGET_CONSUMER_TOKEN);

  private readonly editor = viewChild.required<EditorComponent>('editor');
  protected readonly ehAndroid = /android/i.test(this.win.navigator.userAgent);
  protected readonly texto = signal('');
  protected readonly tema = signal<AppTheme>('dark');
  protected readonly tamanhoFonte = signal<FontSizePreset>(TAMANHO_FONTE_PADRAO);
  protected readonly layout = signal<ReadingLayout>(LAYOUT_PADRAO);
  protected readonly paginacao = signal<PageProgress | null>(null);
  private readonly posicaoSalva = signal(0);
  protected readonly marcadorSalvo = computed<SpeechSegment | null>(() => {
    const pos = this.posicaoSalva();
    if (this.speech.estado() !== 'idle' || pos <= 0) return null;
    return dividirEmSegmentos(this.texto()).find((seg) => seg.fim > pos) ?? null;
  });
  protected readonly estatisticas = computed(() => {
    const base = calcularEstatisticas(this.texto(), this.speech.velocidade()).textoFormatado;
    const pag = this.paginacao();
    if (!base || !pag) return base;
    const rotulo =
      pag.inicio === pag.fim
        ? `Pág. ${pag.inicio}/${pag.total}`
        : `Págs. ${pag.inicio}–${pag.fim}/${pag.total}`;
    return `${rotulo} • ${base}`;
  });

  private readonly inserirNoEditor = (texto: string): void => {
    this.editor().inserirTexto(texto);
  };

  private readonly sincronizarPosicaoLeitura = effect(() => {
    const frase = this.speech.fraseAtual();
    if (frase) {
      this.atualizarPosicaoSalva(frase.inicio);
    }
  });

  private readonly sincronizarConclusaoLeitura = effect(() => {
    if (this.speech.leiturasConcluidas() > 0) {
      this.atualizarPosicaoSalva(0);
    }
  });

  private readonly sincronizarTituloAba = effect(() => {
    this.win.document.title = formatarTituloAba(this.texto());
  });

  ngAfterViewInit(): void {
    const velocidadeSalva = this.storage.carregarVelocidade();
    this.speech.definirVelocidade(velocidadeSalva);

    const idiomaSalvo = this.storage.carregarIdioma();
    this.speech.definirIdioma(idiomaSalvo, this.storage.carregarVoz(idiomaSalvo));
    this.win.document.documentElement.lang = idiomaSalvo;

    const temaPadrao: AppTheme =
      typeof this.win.matchMedia === 'function' &&
      this.win.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark';
    this.aplicarTema(this.storage.carregarTema(temaPadrao));
    this.aplicarTamanhoFonte(this.storage.carregarTamanhoFonte());
    this.layout.set(this.storage.carregarLayout());

    const temCompartilhamento = limparParametroCompartilhamento(this.win);
    const payloadHash = extrairPayloadHashCompartilhado(this.win);
    const textoSalvo = this.storage.carregarTexto();
    const textoInicial =
      textoSalvo ||
      (!temCompartilhamento && !payloadHash && this.storage.ehPrimeiraVisita()
        ? TEXTO_BOAS_VINDAS
        : '');
    if (textoInicial) {
      this.texto.set(textoInicial);
      this.editor().definirTexto(textoInicial);
    }
    if (textoSalvo && !payloadHash) {
      const posicao = this.storage.carregarPosicao();
      if (posicao > 0 && posicao < textoSalvo.length) {
        this.posicaoSalva.set(posicao);
      } else if (posicao > 0) {
        this.storage.salvarPosicao(0);
      }
    }

    this.editor().focar();
    const marcadorInicial = this.marcadorSalvo();
    if (marcadorInicial) {
      this.editor().rolarParaTrecho(marcadorInicial);
    }
    if (temCompartilhamento) {
      void this.receberCompartilhamento();
    } else if (payloadHash) {
      void this.receberLinkCompartilhado(payloadHash);
    }
  }

  protected aoAlterarTexto(novoTexto: string): void {
    this.texto.set(novoTexto);
    this.storage.salvarTexto(novoTexto);
    const limite = novoTexto.trim() ? novoTexto.length : 0;
    if (this.posicaoSalva() > 0 && this.posicaoSalva() >= limite) {
      this.atualizarPosicaoSalva(0);
    }
  }

  protected aoAlternarLeitura(): void {
    if (this.speech.estado() === 'idle') {
      const atual = this.texto();
      if (!atual.trim()) {
        this.status.mostrar('Cole um texto antes de reproduzir', 2000);
        return;
      }
      const selecao = this.editor().obterOffsetSelecao();
      const retomarSalvo = selecao === null && this.posicaoSalva() > 0;
      const offsetInicial =
        selecao ?? (retomarSalvo ? this.posicaoSalva() : this.editor().obterOffsetCursor());
      const iniciou = this.speech.iniciar(
        atual,
        (msg) => this.status.mostrar(msg, 3000),
        offsetInicial
      );
      if (iniciou && retomarSalvo) {
        this.status.mostrar('Retomando de onde parou', 2000);
      }
    } else {
      this.speech.pausarOuRetomar();
    }
  }

  protected aoPularLeitura(offset: number): void {
    this.speech.pularParaOffset(offset);
  }

  protected aoAlternarVelocidade(): void {
    const idx = VELOCIDADES_LEITURA.indexOf(this.speech.velocidade());
    const proxima = VELOCIDADES_LEITURA[(idx + 1) % VELOCIDADES_LEITURA.length]!;
    this.speech.definirVelocidade(proxima);
    this.storage.salvarVelocidade(proxima);
  }

  protected aoAlterarIdioma(novoIdioma: ReadingLanguageCode): void {
    this.speech.definirIdioma(novoIdioma, this.storage.carregarVoz(novoIdioma));
    this.storage.salvarIdioma(novoIdioma);
    this.win.document.documentElement.lang = novoIdioma;
    this.status.mostrar(`Idioma: ${obterConfigIdioma(novoIdioma).nome}`, 2000);
  }

  protected aoAlterarVoz(voiceURI: string): void {
    const selecionada = this.speech.definirVoz(voiceURI);
    this.storage.salvarVoz(this.speech.idioma(), voiceURI);
    if (selecionada) {
      this.status.mostrar(`Voz: ${formatarNomeVoz(selecionada.name)}`, 2000);
    }
  }

  protected aoAlternarTema(): void {
    const proximo: AppTheme = this.tema() === 'dark' ? 'light' : 'dark';
    this.aplicarTema(proximo);
    this.storage.salvarTema(proximo);
  }

  protected aoAlterarTamanhoFonte(novoTamanho: FontSizePreset): void {
    this.aplicarTamanhoFonte(novoTamanho);
    this.storage.salvarTamanhoFonte(novoTamanho);
  }

  protected aoAlternarLayout(): void {
    const proximo: ReadingLayout = this.layout() === 'paged' ? 'scroll' : 'paged';
    this.layout.set(proximo);
    this.storage.salvarLayout(proximo);
    this.status.mostrar(proximo === 'paged' ? 'Modo páginas' : 'Modo rolagem', 1800);
  }

  protected aoAlterarPaginacao(pag: PageProgress | null): void {
    this.paginacao.set(pag);
  }

  protected async aoTraduzirTexto(pedido: TranslationRequest): Promise<void> {
    const atual = this.texto();
    if (!atual.trim()) {
      this.status.mostrar('Cole um texto antes de traduzir', 2000);
      return;
    }

    this.speech.parar();
    try {
      const traduzido = await this.translation.traduzir(
        atual,
        pedido.origem,
        pedido.destino,
        (mensagem) => this.status.mostrar(mensagem)
      );
      this.editor().substituirTexto(traduzido);
      this.atualizarPosicaoSalva(0);
      if (this.speech.idioma() !== pedido.destino) {
        this.speech.definirIdioma(pedido.destino, this.storage.carregarVoz(pedido.destino));
        this.storage.salvarIdioma(pedido.destino);
        this.win.document.documentElement.lang = pedido.destino;
      }
      this.status.mostrar(`Traduzido para ${obterConfigIdioma(pedido.destino).nome}`, 2000);
    } catch (erro: unknown) {
      const mensagem =
        erro instanceof Error && erro.message ? erro.message : 'Erro ao traduzir o texto.';
      this.status.mostrar(mensagem, 3500);
    }
  }

  protected limparTudo(): void {
    this.speech.parar();
    this.atualizarPosicaoSalva(0);
    this.editor().limpar();
  }

  protected async aoCompartilhar(): Promise<void> {
    const atual = this.texto().trim();
    if (!atual) {
      this.status.mostrar('Cole um texto antes de compartilhar', 2000);
      return;
    }

    const resultado = await compartilharConteudo(atual, this.win);
    this.exibirStatusCompartilhamento(resultado);
  }

  protected aoReceberArquivos(arquivos: readonly File[]): void {
    this.importacao.receberArquivos(arquivos, this.inserirNoEditor);
  }

  protected aoConfirmarRecorte(blobs: readonly Blob[]): void {
    this.importacao.confirmarRecorte(blobs, this.inserirNoEditor);
  }

  protected aoConfirmarPdf(arquivo: File, intervalo: PdfPageRange): void {
    this.importacao.confirmarPdf(arquivo, intervalo, this.inserirNoEditor);
  }

  protected aoAlterarHash(): void {
    const payloadHash = extrairPayloadHashCompartilhado(this.win);
    if (payloadHash) {
      void this.receberLinkCompartilhado(payloadHash);
    }
  }

  protected aoPressionarTecla(event: KeyboardEvent): void {
    if (this.importacao.modalAberto()) return;

    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      this.aoAlternarLeitura();
      return;
    }

    if (event.key === 'Escape') {
      if (this.speech.estado() !== 'idle') {
        this.speech.parar();
      } else if (this.posicaoSalva() > 0) {
        this.atualizarPosicaoSalva(0);
        this.editor().voltarAoInicio();
        this.status.mostrar('Posição de leitura reiniciada', 1800);
      } else {
        this.limparTudo();
      }
      return;
    }

    if (
      this.speech.estado() !== 'idle' &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      event.key === ' '
    ) {
      event.preventDefault();
      if (!event.repeat) {
        this.speech.pausarOuRetomar();
      }
      return;
    }

    if (
      this.speech.estado() !== 'idle' &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      event.preventDefault();
      this.speech.navegarSegmento(event.key === 'ArrowLeft' ? -1 : 1);
      return;
    }

    if (
      this.speech.estado() !== 'playing' &&
      this.layout() === 'paged' &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      (event.key === 'PageDown' || event.key === 'PageUp')
    ) {
      event.preventDefault();
      this.editor().navegarPagina(event.key === 'PageDown' ? 1 : -1);
    }
  }

  protected aoArrastarSobreDocumento(event: DragEvent): void {
    const dt = event.dataTransfer;
    if (!dt || !Array.from(dt.types).includes('Files')) return;
    event.preventDefault();
    dt.dropEffect = 'copy';
  }

  protected aoSoltarNoDocumento(event: DragEvent): void {
    const dt = event.dataTransfer;
    if (!dt || dt.files.length === 0) return;

    event.preventDefault();
    if (this.importacao.modalAberto()) return;

    this.aoReceberArquivos(Array.from(dt.files));
  }

  protected aoColarDocumento(event: ClipboardEvent): void {
    this.importacao.colarEvento(event, this.inserirNoEditor);
  }

  protected colarViaBotao(): Promise<void> {
    return this.importacao.colarViaBotao(this.inserirNoEditor, () => this.editor().focar());
  }

  private aplicarTema(tema: AppTheme): void {
    this.tema.set(tema);
    this.win.document.documentElement.dataset['theme'] = tema;
    this.win.document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', tema === 'light' ? '#f7f7f5' : '#181818');
  }

  private aplicarTamanhoFonte(tamanho: FontSizePreset): void {
    this.tamanhoFonte.set(tamanho);
    this.win.document.documentElement.style.setProperty(
      '--editor-font-size',
      FONT_SIZE_PX[tamanho]
    );
  }

  private exibirStatusCompartilhamento(resultado: ResultadoCompartilhamento): void {
    const mensagens: Readonly<Record<Exclude<ResultadoCompartilhamento, 'cancelado'>, string>> = {
      'link-compartilhado': 'Link compartilhado',
      'link-copiado': 'Link copiado para compartilhar',
      'arquivo-compartilhado': 'Arquivo .txt compartilhado',
      'arquivo-baixado': 'Texto longo: arquivo .txt baixado'
    };
    if (resultado !== 'cancelado') {
      this.status.mostrar(mensagens[resultado], 2500);
    }
  }

  private async receberLinkCompartilhado(payload: string): Promise<void> {
    const decodificado = await decodificarPayloadCompartilhado(payload);
    const limpo = decodificado ? tratarTexto(decodificado) : '';
    if (!limpo) {
      this.status.mostrar('Link compartilhado inválido', 2500);
      return;
    }

    this.speech.parar();
    this.texto.set(limpo);
    this.editor().definirTexto(limpo);
    this.storage.salvarTexto(limpo);
    this.atualizarPosicaoSalva(0);
    this.status.mostrar('Texto recebido via link', 2000);
  }

  private atualizarPosicaoSalva(offset: number): void {
    const normalizado = offset > 0 ? Math.floor(offset) : 0;
    this.posicaoSalva.set(normalizado);
    this.storage.salvarPosicao(normalizado);
  }

  private async receberCompartilhamento(): Promise<void> {
    const dados = await this.consumirCompartilhamento();
    if (!dados) {
      return;
    }

    if (dados.arquivos.length > 0) {
      this.aoReceberArquivos(dados.arquivos);
      return;
    }

    const limpo = tratarTexto(dados.texto);
    if (limpo) {
      this.editor().inserirTexto(limpo);
      this.status.mostrar('Texto recebido via Compartilhar', 2000);
    }
  }
}
