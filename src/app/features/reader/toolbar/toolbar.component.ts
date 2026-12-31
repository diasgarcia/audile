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
  LAYOUT_PADRAO,
  ReadingLanguageCode,
  ReadingLayout,
  ReadingSpeed,
  SpeechState,
  TranslationRequest
} from '../../../core/models/reading.model';
import { IconComponent } from '../../../shared/icon/icon.component';
import { ToolbarActionsComponent } from './toolbar-actions/toolbar-actions.component';
import { ToolbarSettingsComponent } from './toolbar-settings/toolbar-settings.component';

@Component({
  selector: 'app-toolbar',
  imports: [IconComponent, ToolbarActionsComponent, ToolbarSettingsComponent],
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
  readonly layout = input<ReadingLayout>(LAYOUT_PADRAO);
  readonly mostrarCamera = input.required<boolean>();
  readonly traduzindo = input(false);

  readonly alternarLeitura = output<void>();
  readonly pararLeitura = output<void>();
  readonly alternarVelocidade = output<void>();
  readonly idiomaAlterado = output<ReadingLanguageCode>();
  readonly vozAlterada = output<string>();
  readonly alternarTema = output<void>();
  readonly alternarLayout = output<void>();
  readonly tamanhoFonteAlterado = output<FontSizePreset>();
  readonly traduzirTexto = output<TranslationRequest>();
  readonly colar = output<void>();
  readonly arquivosSelecionados = output<readonly File[]>();
  readonly compartilhar = output<void>();
  readonly limpar = output<void>();

  protected readonly menuAberto = signal(false);
  protected readonly menuPreferenciasAberto = signal(false);

  protected readonly estaLendo = computed(() => this.estadoLeitura() === 'playing');
  protected readonly leituraAtiva = computed(() => this.estadoLeitura() !== 'idle');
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

  protected aoTraduzirTexto(pedido: TranslationRequest): void {
    this.fecharTudo();
    this.traduzirTexto.emit(pedido);
  }

  protected acionarColar(): void {
    this.fecharTudo();
    this.colar.emit();
  }

  protected acionarCompartilhar(): void {
    this.fecharTudo();
    this.compartilhar.emit();
  }

  protected acionarLimpar(): void {
    this.fecharTudo();
    this.limpar.emit();
  }

  protected fecharTudo(): void {
    this.menuAberto.set(false);
    this.menuPreferenciasAberto.set(false);
  }

  protected aoClicarNoDocumento(event: MouseEvent): void {
    if (!this.menuAberto() || this.hostEl.nativeElement.contains(event.target as Node | null)) {
      return;
    }
    this.fecharTudo();
  }
}
