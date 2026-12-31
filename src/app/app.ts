import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core';
import {
  AppTheme,
  FONT_SIZE_PX,
  FontSizePreset,
  PdfInfo,
  PdfPageRange,
  ReadingLanguageCode,
  TAMANHO_FONTE_PADRAO,
  TEXTO_BOAS_VINDAS,
  TranslationRequest,
  VELOCIDADES_LEITURA
} from './core/models/reading.model';
import { OcrService } from './core/services/ocr/ocr.service';
import {
  ehArquivoPdf,
  MAX_PAGINAS_DIRETO_PDF,
  PdfService
} from './core/services/pdf/pdf.service';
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
  ehArquivoMarkdown,
  ehArquivoTexto,
  formatarNomeVoz,
  lerTextoArquivo,
  limparMarkdown,
  obterConfigIdioma,
  tratarTexto
} from './core/utils/text/text.util';
import { EditorComponent } from './features/reader/editor/editor.component';
import { ImageCropperComponent } from './features/reader/image-cropper/image-cropper.component';
import { PdfRangeComponent } from './features/reader/pdf-range/pdf-range.component';
import { StatusBarComponent } from './features/reader/status-bar/status-bar.component';
import { ToolbarComponent } from './features/reader/toolbar/toolbar.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    EditorComponent,
    ImageCropperComponent,
    PdfRangeComponent,
    StatusBarComponent,
    ToolbarComponent
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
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
  protected readonly status = inject(StatusService);
  protected readonly speech = inject(SpeechService);
  protected readonly translation = inject(TranslationService);
  private readonly ocr = inject(OcrService);
  private readonly pdf = inject(PdfService);
  private readonly consumirCompartilhamento = inject(SHARE_TARGET_CONSUMER_TOKEN);

  private readonly editor = viewChild.required<EditorComponent>('editor');
  protected readonly ehAndroid = /android/i.test(this.win.navigator.userAgent);
  protected readonly texto = signal('');
  protected readonly tema = signal<AppTheme>('dark');
  protected readonly tamanhoFonte = signal<FontSizePreset>(TAMANHO_FONTE_PADRAO);
  protected readonly imagensPendentes = signal<readonly Blob[]>([]);
  protected readonly pdfPendente = signal<PdfInfo | null>(null);
  protected readonly estatisticas = computed(
    () => calcularEstatisticas(this.texto(), this.speech.velocidade()).textoFormatado
  );

  private readonly filaOcr: Blob[] = [];
  private processandoFilaOcr = false;
  private totalLoteOcr = 0;
  private processadasLoteOcr = 0;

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

    this.editor().focar();
    if (temCompartilhamento) {
      void this.receberCompartilhamento();
    } else if (payloadHash) {
      void this.receberLinkCompartilhado(payloadHash);
    }
  }

  protected aoAlterarTexto(novoTexto: string): void {
    this.texto.set(novoTexto);
    this.storage.salvarTexto(novoTexto);
  }

  protected aoAlternarLeitura(): void {
    if (this.speech.estado() === 'idle') {
      const atual = this.texto();
      if (!atual.trim()) {
        this.status.mostrar('Cole um texto antes de reproduzir', 2000);
        return;
      }
      this.speech.iniciar(
        atual,
        (msg) => this.status.mostrar(msg, 3000),
        this.editor().obterOffsetCursor()
      );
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
    const imagens = arquivos.filter((item) => item.type.startsWith('image/'));
    if (imagens.length > 0) {
      this.abrirRecorteImagens(imagens);
      return;
    }

    const arquivosTexto = arquivos.filter((item) => ehArquivoTexto(item));
    if (arquivosTexto.length > 0) {
      void this.importarArquivosTexto(arquivosTexto);
      return;
    }

    const arquivoPdf = arquivos.find((item) => ehArquivoPdf(item));
    if (arquivoPdf) {
      void this.abrirPdf(arquivoPdf);
    }
  }

  protected aoConfirmarRecorte(blobs: readonly Blob[]): void {
    this.imagensPendentes.set([]);
    this.enfileirarImagensOcr(blobs);
  }

  protected aoCancelarRecorte(): void {
    this.imagensPendentes.set([]);
  }

  protected aoConfirmarPdf(arquivo: File, intervalo: PdfPageRange): void {
    this.pdfPendente.set(null);
    void this.processarPdf(arquivo, intervalo);
  }

  protected aoCancelarPdf(): void {
    this.pdfPendente.set(null);
  }

  protected aoAlterarHash(): void {
    const payloadHash = extrairPayloadHashCompartilhado(this.win);
    if (payloadHash) {
      void this.receberLinkCompartilhado(payloadHash);
    }
  }

  protected aoPressionarTecla(event: KeyboardEvent): void {
    if (this.imagensPendentes().length > 0 || this.pdfPendente()) return;

    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      this.aoAlternarLeitura();
      return;
    }

    if (event.key === 'Escape') {
      if (this.speech.estado() !== 'idle') {
        this.speech.parar();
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
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      event.preventDefault();
      this.speech.navegarSegmento(event.key === 'ArrowLeft' ? -1 : 1);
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
    if (this.imagensPendentes().length > 0 || this.pdfPendente()) return;

    this.aoReceberArquivos(Array.from(dt.files));
  }

  protected aoColarDocumento(event: ClipboardEvent): void {
    const clipboard = event.clipboardData;
    if (!clipboard) return;

    const textoBruto = clipboard.getData('text/plain');
    if (textoBruto.trim()) {
      event.preventDefault();
      const limpo = tratarTexto(textoBruto);
      if (limpo) {
        this.editor().inserirTexto(limpo);
      }
      return;
    }

    const items = Array.from(clipboard.items);
    const itemImagem = items.find((item) => item.type.startsWith('image/'));
    const arquivos = Array.from(clipboard.files);
    const arquivoImagem =
      itemImagem?.getAsFile() ??
      arquivos.find((arquivo) => arquivo.type.startsWith('image/')) ??
      null;

    if (arquivoImagem) {
      event.preventDefault();
      this.abrirRecorteImagens([arquivoImagem]);
    }
  }

  protected async colarViaBotao(): Promise<void> {
    const clipboard = this.win.navigator.clipboard;

    if (clipboard && typeof clipboard.read === 'function') {
      try {
        const items = await clipboard.read();
        for (const item of items) {
          if (item.types.includes('text/plain')) {
            const blob = await item.getType('text/plain');
            const bruto = await blob.text();
            const limpo = tratarTexto(bruto);
            if (limpo) {
              this.editor().inserirTexto(limpo);
              return;
            }
          }
          const tipoImagem = item.types.find((tipo) => tipo.startsWith('image/'));
          if (tipoImagem) {
            const blob = await item.getType(tipoImagem);
            this.abrirRecorteImagens([blob]);
            return;
          }
        }
      } catch {
        // Fallback para readText abaixo ou aviso de atalho.
      }
    }

    if (clipboard && typeof clipboard.readText === 'function') {
      try {
        const bruto = await clipboard.readText();
        const limpo = tratarTexto(bruto);
        if (limpo) {
          this.editor().inserirTexto(limpo);
          return;
        }
      } catch {
        // Permissão negada ou indisponível.
      }
    }

    this.editor().focar();
    const ehTouch =
      typeof this.win.matchMedia === 'function' &&
      this.win.matchMedia('(pointer: coarse)').matches;
    this.status.mostrar(
      ehTouch ? 'Use o ícone de imagem para ler um print' : 'Use Ctrl + V para colar',
      3000
    );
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
    this.status.mostrar('Texto recebido via link', 2000);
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

  private async importarArquivosTexto(arquivos: readonly File[]): Promise<void> {
    try {
      const trechos: string[] = [];
      for (const arquivo of arquivos) {
        const bruto = await lerTextoArquivo(arquivo);
        const preparado = ehArquivoMarkdown(arquivo) ? limparMarkdown(bruto) : bruto;
        const limpo = tratarTexto(preparado);
        if (limpo) {
          trechos.push(limpo);
        }
      }

      if (trechos.length === 0) {
        this.status.mostrar('O arquivo está vazio', 2500);
        return;
      }

      this.editor().inserirTexto(trechos.join('\n\n'));
      const mensagem =
        trechos.length === 1
          ? 'Texto importado do arquivo'
          : `Texto importado de ${trechos.length} arquivos`;
      this.status.mostrar(mensagem, 2000);
    } catch {
      this.status.mostrar('Erro ao ler o arquivo.', 3500);
    }
  }

  private abrirRecorteImagens(blobs: readonly Blob[]): void {
    if (this.pdf.emAndamento()) {
      this.status.mostrar('Aguarde a leitura atual terminar…', 2500);
      return;
    }
    this.imagensPendentes.set(blobs);
  }

  private async abrirPdf(arquivo: File): Promise<void> {
    if (this.processandoFilaOcr || this.ocr.emAndamento() || this.pdf.emAndamento()) {
      this.status.mostrar('Aguarde a leitura atual terminar…', 2500);
      return;
    }

    this.status.mostrar('Analisando PDF…');
    try {
      const info = await this.pdf.inspecionar(arquivo);
      if (info.totalPaginas <= 1 || (!info.escaneado && info.totalPaginas <= MAX_PAGINAS_DIRETO_PDF)) {
        await this.processarPdf(arquivo, { inicio: 1, fim: info.totalPaginas });
        return;
      }
      this.status.limpar();
      this.pdfPendente.set(info);
    } catch (erro: unknown) {
      const msg = erro instanceof Error && erro.message ? erro.message : 'Erro ao ler o PDF.';
      this.status.mostrar(msg, 3500);
    }
  }

  private async processarPdf(arquivo: File, intervalo: PdfPageRange): Promise<void> {
    try {
      const bruto = await this.pdf.extrairTexto(arquivo, intervalo, (msg) =>
        this.status.mostrar(msg)
      );
      const limpo = tratarTexto(bruto);
      if (limpo) {
        this.editor().inserirTexto(limpo);
        this.status.mostrar('Texto extraído do PDF', 2000);
      } else {
        this.status.mostrar('Nenhum texto encontrado no PDF', 2500);
      }
    } catch (erro: unknown) {
      const msg = erro instanceof Error && erro.message ? erro.message : 'Erro ao ler o PDF.';
      this.status.mostrar(msg, 3500);
    }
  }

  private enfileirarImagensOcr(blobs: readonly Blob[]): void {
    if (blobs.length === 0) return;

    this.filaOcr.push(...blobs);
    this.totalLoteOcr += blobs.length;
    if (!this.processandoFilaOcr) {
      void this.drenarFilaOcr();
    }
  }

  private async drenarFilaOcr(): Promise<void> {
    this.processandoFilaOcr = true;
    let extraidas = 0;
    let falhas = 0;
    let ultimoErro = '';

    try {
      while (this.filaOcr.length > 0) {
        const blob = this.filaOcr.shift()!;
        this.processadasLoteOcr += 1;
        const indiceAtual = this.processadasLoteOcr;

        try {
          const bruto = await this.ocr.extrairTexto(blob, (msg) => {
            const textoStatus =
              this.totalLoteOcr > 1 ? `Imagem ${indiceAtual}/${this.totalLoteOcr} • ${msg}` : msg;
            this.status.mostrar(textoStatus);
          });
          const limpo = tratarTexto(bruto);
          if (limpo) {
            this.editor().inserirTexto(limpo);
            extraidas += 1;
          }
        } catch (erro: unknown) {
          falhas += 1;
          ultimoErro =
            erro instanceof Error && erro.message ? erro.message : 'Erro ao ler a imagem.';
        }
      }

      this.exibirResumoLoteOcr(this.totalLoteOcr, extraidas, falhas, ultimoErro);
    } finally {
      this.processandoFilaOcr = false;
      this.totalLoteOcr = 0;
      this.processadasLoteOcr = 0;
    }
  }

  private exibirResumoLoteOcr(
    total: number,
    extraidas: number,
    falhas: number,
    ultimoErro: string
  ): void {
    if (total === 1) {
      if (falhas > 0) {
        this.status.mostrar(ultimoErro, 3500);
      } else if (extraidas > 0) {
        this.status.mostrar('Texto extraído da imagem', 2000);
      } else {
        this.status.mostrar('Nenhum texto encontrado na imagem', 2500);
      }
      return;
    }

    if (extraidas === total) {
      this.status.mostrar(`Texto extraído de ${total} imagens`, 2500);
    } else if (extraidas > 0 && falhas > 0) {
      this.status.mostrar(`Texto extraído de ${extraidas}/${total} imagens (${falhas} com erro)`, 3500);
    } else if (extraidas > 0) {
      this.status.mostrar(`Texto extraído de ${extraidas}/${total} imagens`, 2500);
    } else if (falhas > 0) {
      this.status.mostrar('Não foi possível ler as imagens', 3500);
    } else {
      this.status.mostrar('Nenhum texto encontrado nas imagens', 2500);
    }
  }
}
