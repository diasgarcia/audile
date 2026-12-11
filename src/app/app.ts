import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { ReadingLanguageCode, VELOCIDADES_LEITURA } from './core/models/reading.model';
import { OcrService } from './core/services/ocr.service';
import { SpeechService } from './core/services/speech.service';
import { StatusService } from './core/services/status.service';
import { StorageService } from './core/services/storage.service';
import { WINDOW_TOKEN } from './core/tokens/browser.tokens';
import { calcularEstatisticas, obterConfigIdioma, tratarTexto } from './core/utils/text.util';
import { EditorComponent } from './features/reader/editor/editor.component';
import { ImageCropperComponent } from './features/reader/image-cropper/image-cropper.component';
import { StatusBarComponent } from './features/reader/status-bar/status-bar.component';
import { ToolbarComponent } from './features/reader/toolbar/toolbar.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [EditorComponent, ImageCropperComponent, StatusBarComponent, ToolbarComponent],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:paste)': 'aoColarDocumento($event)',
    '(document:keydown)': 'aoPressionarTecla($event)'
  }
})
export class AppComponent implements AfterViewInit {
  private readonly win = inject(WINDOW_TOKEN);
  private readonly storage = inject(StorageService);
  protected readonly status = inject(StatusService);
  protected readonly speech = inject(SpeechService);
  private readonly ocr = inject(OcrService);

  private readonly editor = viewChild.required<EditorComponent>('editor');
  protected readonly ehAndroid = /android/i.test(this.win.navigator.userAgent);
  protected readonly texto = signal('');
  protected readonly imagemPendente = signal<Blob | null>(null);
  protected readonly estatisticas = computed(
    () => calcularEstatisticas(this.texto(), this.speech.velocidade()).textoFormatado
  );

  ngAfterViewInit(): void {
    const velocidadeSalva = this.storage.carregarVelocidade();
    this.speech.definirVelocidade(velocidadeSalva);

    const idiomaSalvo = this.storage.carregarIdioma();
    this.speech.definirIdioma(idiomaSalvo);
    this.win.document.documentElement.lang = idiomaSalvo;

    const textoSalvo = this.storage.carregarTexto();
    if (textoSalvo) {
      this.texto.set(textoSalvo);
      this.editor().definirTexto(textoSalvo);
    }

    this.editor().focar();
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
    this.speech.definirIdioma(novoIdioma);
    this.storage.salvarIdioma(novoIdioma);
    this.win.document.documentElement.lang = novoIdioma;
    this.status.mostrar(`Idioma: ${obterConfigIdioma(novoIdioma).nome}`, 2000);
  }

  protected limparTudo(): void {
    this.speech.parar();
    this.editor().limpar();
  }

  protected aoReceberImagem(arquivo: File): void {
    this.abrirRecorteImagem(arquivo);
  }

  protected aoConfirmarRecorte(blob: Blob): void {
    this.imagemPendente.set(null);
    void this.processarImagemOcr(blob);
  }

  protected aoCancelarRecorte(): void {
    this.imagemPendente.set(null);
  }

  protected aoPressionarTecla(event: KeyboardEvent): void {
    if (this.imagemPendente()) return;

    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      this.aoAlternarLeitura();
    } else if (event.key === 'Escape') {
      if (this.speech.estado() !== 'idle') {
        this.speech.parar();
      } else {
        this.limparTudo();
      }
    } else if (
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
      this.speech.estado() !== 'idle' &&
      !event.defaultPrevented &&
      !event.isComposing &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !(event.target instanceof Element &&
        event.target.closest('input, select, textarea, [contenteditable="true"]'))
    ) {
      event.preventDefault();
      this.speech.navegarSegmento(event.key === 'ArrowLeft' ? -1 : 1);
    }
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
      this.abrirRecorteImagem(arquivoImagem);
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
            this.abrirRecorteImagem(blob);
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

  private abrirRecorteImagem(blob: Blob): void {
    if (this.ocr.emAndamento()) {
      this.status.mostrar('Aguarde o OCR atual terminar…', 2500);
      return;
    }
    this.imagemPendente.set(blob);
  }

  private async processarImagemOcr(blob: Blob): Promise<void> {
    try {
      const bruto = await this.ocr.extrairTexto(blob, (msg) => this.status.mostrar(msg));
      const limpo = tratarTexto(bruto);
      if (limpo) {
        this.editor().inserirTexto(limpo);
        this.status.mostrar('Texto extraído da imagem', 2000);
      } else {
        this.status.mostrar('Nenhum texto encontrado na imagem', 2500);
      }
    } catch (erro: unknown) {
      const msg =
        erro instanceof Error && erro.message ? erro.message : 'Erro ao ler a imagem.';
      this.status.mostrar(msg, 3500);
    }
  }
}
