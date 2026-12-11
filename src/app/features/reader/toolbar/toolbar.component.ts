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
  readonly tema = input.required<AppTheme>();
  readonly tamanhoFonte = input.required<FontSizePreset>();
  readonly mostrarCamera = input.required<boolean>();

  readonly alternarLeitura = output<void>();
  readonly pararLeitura = output<void>();
  readonly alternarVelocidade = output<void>();
  readonly idiomaAlterado = output<ReadingLanguageCode>();
  readonly alternarTema = output<void>();
  readonly tamanhoFonteAlterado = output<FontSizePreset>();
  readonly colar = output<void>();
  readonly imagemSelecionada = output<File>();
  readonly limpar = output<void>();

  protected readonly idiomas = IDIOMAS_LEITURA;
  protected readonly opcoesFonte = OPCOES_FONTE;
  protected readonly menuAberto = signal(false);
  protected readonly menuPreferenciasAberto = signal(false);

  protected readonly estaLendo = computed(() => this.estadoLeitura() === 'playing');
  protected readonly leituraAtiva = computed(() => this.estadoLeitura() !== 'idle');
  protected readonly labelVelocidade = computed(() => `${this.velocidade()}x`);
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
  }

  protected alternarMenuPreferencias(): void {
    this.menuPreferenciasAberto.update((aberto) => !aberto);
  }

  protected selecionarIdioma(codigo: ReadingLanguageCode): void {
    this.menuPreferenciasAberto.set(false);
    this.menuAberto.set(false);
    this.idiomaAlterado.emit(codigo);
  }

  protected acionarColar(): void {
    this.menuPreferenciasAberto.set(false);
    this.menuAberto.set(false);
    this.colar.emit();
  }

  protected acionarLimpar(): void {
    this.menuPreferenciasAberto.set(false);
    this.menuAberto.set(false);
    this.limpar.emit();
  }

  protected acionarSeletorArquivo(input: HTMLInputElement): void {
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
  }

  protected aoSelecionarImagem(event: Event): void {
    const input = event.target as HTMLInputElement;
    const arquivo = input.files!.item(0);
    if (arquivo) {
      this.imagemSelecionada.emit(arquivo);
    }
    input.value = '';
  }
}
