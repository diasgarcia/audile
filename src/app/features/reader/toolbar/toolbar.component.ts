import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import {
  AppTheme,
  FontSizePreset,
  IDIOMAS_LEITURA,
  ReadingLanguageCode,
  ReadingSpeed,
  SpeechState
} from '../../../core/models/reading.model';
import { formatarNomeVoz } from '../../../core/utils/text/text.util';

const OPCOES_FONTE: readonly { readonly id: FontSizePreset; readonly label: string }[] = [
  { id: 'sm', label: 'A-' },
  { id: 'md', label: 'A' },
  { id: 'lg', label: 'A+' }
];

@Component({
  selector: 'app-toolbar',
  standalone: true,
  templateUrl: './toolbar.component.html',
  styleUrl: './toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'aoClicarNoDocumento($event)'
  }
})
export class ToolbarComponent {
  private readonly hostEl = inject(ElementRef<HTMLElement>);

  readonly speechSuportado = input.required<boolean>();
  readonly estadoLeitura = input.required<SpeechState>();
  readonly velocidade = input.required<ReadingSpeed>();
  readonly idioma = input.required<ReadingLanguageCode>();
  readonly vozesDisponiveis = input<readonly SpeechSynthesisVoice[]>([]);
  readonly vozAtiva = input<SpeechSynthesisVoice | null>(null);
  readonly tema = input.required<AppTheme>();
  readonly tamanhoFonte = input.required<FontSizePreset>();
  readonly mostrarCamera = input.required<boolean>();

  readonly alternarLeitura = output<void>();
  readonly pararLeitura = output<void>();
  readonly alternarVelocidade = output<void>();
  readonly idiomaAlterado = output<ReadingLanguageCode>();
  readonly vozAlterada = output<string>();
  readonly alternarTema = output<void>();
  readonly tamanhoFonteAlterado = output<FontSizePreset>();
  readonly colar = output<void>();
  readonly arquivosSelecionados = output<readonly File[]>();
  readonly compartilhar = output<void>();
  readonly limpar = output<void>();

  protected readonly idiomas = IDIOMAS_LEITURA;
  protected readonly opcoesFonte = OPCOES_FONTE;
  protected readonly menuAberto = signal(false);
  protected readonly menuPreferenciasAberto = signal(false);
  protected readonly listaVozesAberta = signal(false);

  protected readonly estaLendo = computed(() => this.estadoLeitura() === 'playing');
  protected readonly leituraAtiva = computed(() => this.estadoLeitura() !== 'idle');
  protected readonly labelVelocidade = computed(() => `${this.velocidade()}x`);
  protected readonly mostrarSeletorVoz = computed(() => this.vozesDisponiveis().length > 1);
  protected readonly nomeVozAtiva = computed(() => {
    const voz = this.vozAtiva();
    return voz ? formatarNomeVoz(voz.name) : '';
  });
  protected readonly contadorVoz = computed(() => {
    const vozes = this.vozesDisponiveis();
    const ativa = this.vozAtiva();
    const idx = ativa ? vozes.indexOf(ativa) : 0;
    return `${Math.max(1, idx + 1)}/${vozes.length}`;
  });
  protected readonly tooltipTema = computed(() =>
    this.tema() === 'dark' ? 'Tema claro' : 'Tema escuro'
  );
  protected readonly tooltipPlay = computed(() => {
    const estado = this.estadoLeitura();
    if (estado === 'playing') return 'Pausar';
    if (estado === 'paused') return 'Retomar';
    return 'Ler agora';
  });

  protected abrirMenu(): void {
    this.menuAberto.set(true);
    this.menuPreferenciasAberto.set(false);
    this.listaVozesAberta.set(false);
  }

  protected alternarMenuPreferencias(): void {
    this.menuPreferenciasAberto.update((aberto) => {
      if (aberto) {
        this.listaVozesAberta.set(false);
      }
      return !aberto;
    });
  }

  protected alternarListaVozes(): void {
    this.listaVozesAberta.update((aberta) => !aberta);
  }

  protected selecionarIdioma(codigo: ReadingLanguageCode): void {
    this.listaVozesAberta.set(false);
    this.idiomaAlterado.emit(codigo);
  }

  protected selecionarVoz(voz: SpeechSynthesisVoice): void {
    this.vozAlterada.emit(voz.voiceURI || voz.name);
  }

  protected formatarVoz(voz: SpeechSynthesisVoice): string {
    return formatarNomeVoz(voz.name);
  }

  protected ehVozAtiva(voz: SpeechSynthesisVoice): boolean {
    const ativa = this.vozAtiva();
    return Boolean(ativa && (ativa.voiceURI || ativa.name) === (voz.voiceURI || voz.name));
  }

  protected acionarColar(): void {
    this.listaVozesAberta.set(false);
    this.menuPreferenciasAberto.set(false);
    this.menuAberto.set(false);
    this.colar.emit();
  }

  protected acionarCompartilhar(): void {
    this.listaVozesAberta.set(false);
    this.menuPreferenciasAberto.set(false);
    this.menuAberto.set(false);
    this.compartilhar.emit();
  }

  protected acionarLimpar(): void {
    this.listaVozesAberta.set(false);
    this.menuPreferenciasAberto.set(false);
    this.menuAberto.set(false);
    this.limpar.emit();
  }

  protected acionarSeletorArquivo(input: HTMLInputElement): void {
    this.listaVozesAberta.set(false);
    this.menuPreferenciasAberto.set(false);
    this.menuAberto.set(false);
    input.click();
  }

  protected aoClicarNoDocumento(event: MouseEvent): void {
    if (!this.menuAberto() || this.hostEl.nativeElement.contains(event.target as Node | null)) {
      return;
    }
    this.menuAberto.set(false);
    this.menuPreferenciasAberto.set(false);
    this.listaVozesAberta.set(false);
  }

  protected aoSelecionarArquivos(event: Event): void {
    const input = event.target as HTMLInputElement;
    const arquivos = input.files ? Array.from(input.files) : [];
    if (arquivos.length > 0) {
      this.arquivosSelecionados.emit(arquivos);
    }
    input.value = '';
  }
}
