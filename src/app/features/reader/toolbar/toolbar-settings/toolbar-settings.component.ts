import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal
} from '@angular/core';
import {
  AppTheme,
  FontSizePreset,
  IDIOMAS_LEITURA,
  LAYOUT_PADRAO,
  ReadingLanguageCode,
  ReadingLayout,
  TAMANHOS_FONTE,
  TranslationRequest
} from '../../../../core/models/reading.model';
import { IconComponent } from '../../../../shared/icon/icon.component';
import { ToolbarTranslateComponent } from '../toolbar-translate/toolbar-translate.component';
import { ToolbarVoiceSelectorComponent } from '../toolbar-voice-selector/toolbar-voice-selector.component';

const ROTULOS_FONTE: Readonly<Record<FontSizePreset, string>> = {
  sm: 'A-',
  md: 'A',
  lg: 'A+'
};

@Component({
  selector: 'app-toolbar-settings',
  imports: [IconComponent, ToolbarTranslateComponent, ToolbarVoiceSelectorComponent],
  templateUrl: './toolbar-settings.component.html',
  styleUrl: './toolbar-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolbarSettingsComponent {
  readonly aberto = input.required<boolean>();
  readonly idioma = input.required<ReadingLanguageCode>();
  readonly vozesDisponiveis = input<readonly SpeechSynthesisVoice[]>([]);
  readonly vozAtiva = input<SpeechSynthesisVoice | null>(null);
  readonly tema = input.required<AppTheme>();
  readonly tamanhoFonte = input.required<FontSizePreset>();
  readonly layout = input<ReadingLayout>(LAYOUT_PADRAO);
  readonly traduzindo = input(false);

  readonly tamanhoFonteAlterado = output<FontSizePreset>();
  readonly alternarTema = output<void>();
  readonly alternarLayout = output<void>();
  readonly idiomaAlterado = output<ReadingLanguageCode>();
  readonly vozAlterada = output<string>();
  readonly traduzirTexto = output<TranslationRequest>();

  protected readonly idiomas = IDIOMAS_LEITURA;
  protected readonly painelTraducaoAberto = signal(false);
  protected readonly listaVozesAberta = signal(false);

  private readonly sincronizarAbertura = effect(() => {
    if (!this.aberto()) {
      this.painelTraducaoAberto.set(false);
      this.listaVozesAberta.set(false);
    }
  });

  protected readonly labelFonte = computed(() => ROTULOS_FONTE[this.tamanhoFonte()]);
  protected readonly mostrarSeletorVoz = computed(() => this.vozesDisponiveis().length > 1);
  protected readonly tooltipTema = computed(() =>
    this.tema() === 'dark' ? 'Tema claro' : 'Tema escuro'
  );
  protected readonly tooltipLayout = computed(() =>
    this.layout() === 'paged' ? 'Modo rolagem' : 'Modo páginas'
  );

  protected ciclarTamanhoFonte(): void {
    const indiceAtual = TAMANHOS_FONTE.indexOf(this.tamanhoFonte());
    const proximo = TAMANHOS_FONTE[(indiceAtual + 1) % TAMANHOS_FONTE.length]!;
    this.tamanhoFonteAlterado.emit(proximo);
  }

  protected alternarPainelTraducao(): void {
    this.painelTraducaoAberto.update((aberto) => {
      if (!aberto) {
        this.listaVozesAberta.set(false);
      }
      return !aberto;
    });
  }

  protected alternarListaVozes(): void {
    this.listaVozesAberta.update((aberta) => {
      if (!aberta) {
        this.painelTraducaoAberto.set(false);
      }
      return !aberta;
    });
  }

  protected selecionarIdioma(codigo: ReadingLanguageCode): void {
    this.listaVozesAberta.set(false);
    this.idiomaAlterado.emit(codigo);
  }
}
