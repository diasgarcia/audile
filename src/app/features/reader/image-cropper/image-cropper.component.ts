import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { WINDOW_TOKEN } from '../../../core/tokens/browser.tokens';
import {
  ajustarRecorte,
  CropHandle,
  CropRect,
  desenharImagemRotacionada,
  exportarImagemRecortada,
  RECORTE_COMPLETO,
  rotacionarRecorte90
} from '../../../core/utils/image-crop/image-crop.util';

type WindowComUrl = Window & { readonly URL: typeof URL };

interface EstadoArraste {
  readonly handle: CropHandle;
  readonly pointerId: number;
  readonly ultimoX: number;
  readonly ultimoY: number;
}

@Component({
  selector: 'app-image-cropper',
  standalone: true,
  templateUrl: './image-cropper.component.html',
  styleUrl: './image-cropper.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'aoPressionarTecla($event)'
  }
})
export class ImageCropperComponent {
  private readonly win = inject(WINDOW_TOKEN) as WindowComUrl;
  private readonly previewCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('previewCanvas');
  private readonly frameEl = viewChild.required<ElementRef<HTMLDivElement>>('frameEl');

  readonly imagem = input.required<Blob>();
  readonly confirmado = output<Blob>();
  readonly cancelado = output<void>();

  protected readonly recorte = signal<CropRect>(RECORTE_COMPLETO);
  protected readonly rotacao = signal(0);
  protected readonly pronta = signal(false);
  protected readonly processando = signal(false);

  private imgCarregada: HTMLImageElement | null = null;
  private arraste: EstadoArraste | null = null;

  private readonly carregarPreview = effect((onCleanup) => {
    const blob = this.imagem();
    const url = this.win.URL.createObjectURL(blob);
    let cancelado = false;

    this.pronta.set(false);
    this.rotacao.set(0);
    this.recorte.set(RECORTE_COMPLETO);

    const img = this.previewCanvas().nativeElement.ownerDocument.createElement('img');
    img.onload = () => {
      if (cancelado) return;
      this.imgCarregada = img;
      this.redesenharPreview();
      this.pronta.set(true);
    };
    img.onerror = () => {
      if (cancelado) return;
      this.confirmado.emit(blob);
    };
    img.src = url;

    onCleanup(() => {
      cancelado = true;
      this.imgCarregada = null;
      this.win.URL.revokeObjectURL(url);
    });
  });

  protected girar(): void {
    this.rotacao.update((graus) => (graus + 90) % 360);
    this.recorte.update((atual) => rotacionarRecorte90(atual));
    this.redesenharPreview();
  }

  protected async confirmar(): Promise<void> {
    if (this.processando()) return;

    const atual = this.recorte();
    const semAlteracao =
      this.rotacao() === 0 &&
      atual.x === 0 &&
      atual.y === 0 &&
      atual.w === 1 &&
      atual.h === 1;

    if (semAlteracao) {
      this.confirmado.emit(this.imagem());
      return;
    }

    this.processando.set(true);
    try {
      const blobRecortado = await exportarImagemRecortada(
        this.imgCarregada!,
        atual,
        this.rotacao(),
        this.previewCanvas().nativeElement.ownerDocument
      );
      this.confirmado.emit(blobRecortado);
    } catch {
      this.confirmado.emit(this.imagem());
    } finally {
      this.processando.set(false);
    }
  }

  protected iniciarArraste(event: PointerEvent, handle: CropHandle): void {
    event.preventDefault();
    event.stopPropagation();
    const alvo = event.currentTarget as HTMLElement;
    if (typeof alvo.setPointerCapture === 'function') {
      alvo.setPointerCapture(event.pointerId);
    }
    this.arraste = {
      handle,
      pointerId: event.pointerId,
      ultimoX: event.clientX,
      ultimoY: event.clientY
    };
  }

  protected moverArraste(event: PointerEvent): void {
    if (!this.arraste || this.arraste.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();

    const rect = this.frameEl().nativeElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (event.clientX - this.arraste.ultimoX) / rect.width;
    const dy = (event.clientY - this.arraste.ultimoY) / rect.height;

    this.arraste = {
      ...this.arraste,
      ultimoX: event.clientX,
      ultimoY: event.clientY
    };
    this.recorte.update((atual) => ajustarRecorte(atual, this.arraste!.handle, dx, dy));
  }

  protected encerrarArraste(event: PointerEvent): void {
    if (!this.arraste || this.arraste.pointerId !== event.pointerId) return;
    event.stopPropagation();
    this.arraste = null;
  }

  protected aoPressionarTecla(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.cancelado.emit();
    } else if (event.key === 'Enter' && this.pronta()) {
      event.preventDefault();
      void this.confirmar();
    }
  }

  private redesenharPreview(): void {
    try {
      desenharImagemRotacionada(
        this.previewCanvas().nativeElement,
        this.imgCarregada!,
        this.rotacao()
      );
    } catch {
      // Ambiente sem contexto 2D (ex.: jsdom) mantém preview sem lançar erro.
    }
  }
}
