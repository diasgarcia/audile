import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface CropQueueItem {
  readonly url: string;
  readonly rotacao: number;
  readonly editado: boolean;
}

@Component({
  selector: 'app-crop-queue',
  templateUrl: './crop-queue.component.html',
  styleUrl: './crop-queue.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CropQueueComponent {
  readonly itens = input.required<readonly CropQueueItem[]>();
  readonly indiceAtivo = input.required<number>();
  readonly desabilitado = input(false);

  readonly selecionar = output<number>();
}
