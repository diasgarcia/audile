import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';

@Component({
  selector: 'app-page-scrubber',
  templateUrl: './page-scrubber.component.html',
  styleUrl: './page-scrubber.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PageScrubberComponent {
  private readonly trackEl = viewChild.required<ElementRef<HTMLDivElement>>('trackEl');

  readonly posicao = input.required<number>();
  readonly maxPosicao = input.required<number>();
  readonly rotulo = input.required<string>();
  readonly travado = input(false);

  readonly selecionar = output<number>();
  readonly arrastandoAlterado = output<boolean>();

  protected readonly arrastando = signal(false);
  protected readonly progressoPercentual = computed(() => {
    const max = this.maxPosicao();
    if (max <= 0) return 0;
    return (this.posicao() / max) * 100;
  });

  private pointerIdAtivo: number | null = null;
  private ultimaPosicaoEmitida = -1;

  protected iniciarArraste(event: PointerEvent): void {
    if (this.travado()) return;
    event.preventDefault();
    event.stopPropagation();

    const alvo = event.currentTarget as HTMLElement;
    if (typeof alvo.setPointerCapture === 'function') {
      alvo.setPointerCapture(event.pointerId);
    }

    this.pointerIdAtivo = event.pointerId;
    this.arrastando.set(true);
    this.arrastandoAlterado.emit(true);
    this.emitirPorClientX(event.clientX, false);
  }

  protected moverArraste(event: PointerEvent): void {
    if (this.pointerIdAtivo !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    this.emitirPorClientX(event.clientX, true);
  }

  protected encerrarArraste(event: PointerEvent): void {
    if (this.pointerIdAtivo !== event.pointerId) return;
    event.stopPropagation();
    this.pointerIdAtivo = null;
    this.ultimaPosicaoEmitida = -1;
    this.arrastando.set(false);
    this.arrastandoAlterado.emit(false);
  }

  private emitirPorClientX(clientX: number, deduplicar: boolean): void {
    const rect = this.trackEl().nativeElement.getBoundingClientRect();
    if (rect.width <= 0) return;

    const fracao = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const posicao = Math.round(fracao * this.maxPosicao());
    if (deduplicar && posicao === this.ultimaPosicaoEmitida) return;

    this.ultimaPosicaoEmitida = posicao;
    this.selecionar.emit(posicao);
  }
}
