import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { formatarNomeVoz } from '../../../../core/utils/text/text.util';
import { IconComponent } from '../../../../shared/icon/icon.component';

@Component({
  selector: 'app-toolbar-voice-selector',
  imports: [IconComponent],
  templateUrl: './toolbar-voice-selector.component.html',
  styleUrl: './toolbar-voice-selector.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolbarVoiceSelectorComponent {
  readonly aberto = input.required<boolean>();
  readonly menuPreferenciasAberto = input.required<boolean>();
  readonly vozesDisponiveis = input.required<readonly SpeechSynthesisVoice[]>();
  readonly vozAtiva = input<SpeechSynthesisVoice | null>(null);

  readonly alternar = output<void>();
  readonly vozSelecionada = output<string>();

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

  protected formatarVoz(voz: SpeechSynthesisVoice): string {
    return formatarNomeVoz(voz.name);
  }

  protected ehVozAtiva(voz: SpeechSynthesisVoice): boolean {
    const ativa = this.vozAtiva();
    return Boolean(ativa && (ativa.voiceURI || ativa.name) === (voz.voiceURI || voz.name));
  }

  protected selecionarVoz(voz: SpeechSynthesisVoice): void {
    this.vozSelecionada.emit(voz.voiceURI || voz.name);
  }
}
