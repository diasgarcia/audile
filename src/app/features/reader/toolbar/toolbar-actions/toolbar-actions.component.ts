import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ReadingSpeed } from '../../../../core/models/reading.model';
import { IconComponent } from '../../../../shared/icon/icon.component';

@Component({
  selector: 'app-toolbar-actions',
  imports: [IconComponent],
  templateUrl: './toolbar-actions.component.html',
  styleUrl: './toolbar-actions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolbarActionsComponent {
  readonly speechSuportado = input.required<boolean>();
  readonly velocidade = input.required<ReadingSpeed>();
  readonly menuAberto = input.required<boolean>();
  readonly menuPreferenciasAberto = input.required<boolean>();
  readonly mostrarCamera = input.required<boolean>();

  readonly abrirMenu = output<void>();
  readonly fecharMenu = output<void>();
  readonly alternarVelocidade = output<void>();
  readonly alternarPreferencias = output<void>();
  readonly colar = output<void>();
  readonly arquivosSelecionados = output<readonly File[]>();
  readonly compartilhar = output<void>();
  readonly limpar = output<void>();

  protected readonly labelVelocidade = computed(() => `${this.velocidade()}x`);

  protected acionarSeletorArquivo(input: HTMLInputElement): void {
    this.fecharMenu.emit();
    input.click();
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
