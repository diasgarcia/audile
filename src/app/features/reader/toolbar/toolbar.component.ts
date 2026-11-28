import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ReadingSpeed, SpeechState } from '../../../core/models/reading.model';

@Component({
  selector: 'app-toolbar',
  standalone: true,
  templateUrl: './toolbar.component.html',
  styleUrl: './toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolbarComponent {
  readonly speechSuportado = input.required<boolean>();
  readonly estadoLeitura = input.required<SpeechState>();
  readonly velocidade = input.required<ReadingSpeed>();
  readonly mostrarCamera = input.required<boolean>();

  readonly alternarLeitura = output<void>();
  readonly pararLeitura = output<void>();
  readonly alternarVelocidade = output<void>();
  readonly colar = output<void>();
  readonly imagemSelecionada = output<File>();
  readonly limpar = output<void>();

  protected readonly estaLendo = computed(() => this.estadoLeitura() === 'playing');
  protected readonly leituraAtiva = computed(() => this.estadoLeitura() !== 'idle');
  protected readonly labelVelocidade = computed(() => `${this.velocidade()}x`);
  protected readonly tooltipPlay = computed(() => {
    const estado = this.estadoLeitura();
    if (estado === 'playing') return 'Pausar';
    if (estado === 'paused') return 'Retomar';
    return 'Ler agora';
  });

  protected aoSelecionarImagem(event: Event): void {
    const input = event.target as HTMLInputElement;
    const arquivo = input.files!.item(0);
    if (arquivo) {
      this.imagemSelecionada.emit(arquivo);
    }
    input.value = '';
  }
}
