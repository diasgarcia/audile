import {
  ChangeDetectionStrategy,
  Component,
  computed,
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
import { IconComponent } from '../../../shared/icon/icon.component';
import { CropQueueComponent, CropQueueItem } from './crop-queue/crop-queue.component';

type WindowComUrl = Window & { readonly URL: typeof URL };

interface EstadoArraste {
  readonly handle: CropHandle;
  readonly pointerId: number;
  readonly ultimoX: number;
  readonly ultimoY: number;
}

interface ItemFilaCrop {
  readonly blob: Blob;
  readonly url: string;
  readonly recorte: CropRect;
  readonly rotacao: number;
}

interface AlcaCrop {
  readonly handle: Exclude<CropHandle, 'move'>;
  readonly classe: string;
}

const ALCAS_CROP: readonly AlcaCrop[] = [
  { handle: 'n', classe: 'edge edge-n' },
  { handle: 's', classe: 'edge edge-s' },
  { handle: 'w', classe: 'edge edge-w' },
  { handle: 'e', classe: 'edge edge-e' },
  { handle: 'nw', classe: 'handle handle-nw' },
  { handle: 'ne', classe: 'handle handle-ne' },
  { handle: 'sw', classe: 'handle handle-sw' },
  { handle: 'se', classe: 'handle handle-se' }
];

function foiEditado(item: ItemFilaCrop): boolean {
  return (
    item.rotacao !== 0 ||
    item.recorte.x !== 0 ||
    item.recorte.y !== 0 ||
    item.recorte.w !== 1 ||
    item.recorte.h !== 1
  );
}

@Component({
  selector: 'app-image-cropper',
  imports: [CropQueueComponent, IconComponent],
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

  readonly imagens = input.required<readonly Blob[]>();
  readonly confirmado = output<readonly Blob[]>();
  readonly cancelado = output<void>();

  protected readonly alcas = ALCAS_CROP;
  protected readonly itens = signal<readonly ItemFilaCrop[]>([]);
  protected readonly indiceAtivo = signal(0);
  protected readonly pronta = signal(false);
  protected readonly processando = signal(false);

  protected readonly temFila = computed(() => this.itens().length > 1);
  protected readonly itensFila = computed<readonly CropQueueItem[]>(() =>
    this.itens().map((item) => ({
      url: item.url,
      rotacao: item.rotacao,
      editado: foiEditado(item)
    }))
  );
  protected readonly itemAtivo = computed(() => this.itens()[this.indiceAtivo()] ?? null);
  protected readonly recorte = computed(() => this.itemAtivo()!.recorte);
  protected readonly rotacao = computed(() => this.itemAtivo()!.rotacao);
  protected readonly labelConfirmar = computed(() =>
    this.temFila() ? `Ler ${this.itens().length}` : 'Ler'
  );
  private readonly urlAtiva = computed(() => this.itemAtivo()?.url ?? null);

  private imgCarregada: HTMLImageElement | null = null;
  private arraste: EstadoArraste | null = null;

  private readonly sincronizarFila = effect((onCleanup) => {
    const blobs = this.imagens();
    const novos: ItemFilaCrop[] = blobs.map((blob) => ({
      blob,
      url: this.win.URL.createObjectURL(blob),
      recorte: RECORTE_COMPLETO,
      rotacao: 0
    }));

    this.arraste = null;
    this.itens.set(novos);
    this.indiceAtivo.set(0);

    onCleanup(() => {
      for (const item of novos) {
        this.win.URL.revokeObjectURL(item.url);
      }
    });
  });

  private readonly carregarPreview = effect((onCleanup) => {
    const url = this.urlAtiva();
    if (!url) return;

    let cancelado = false;
    this.pronta.set(false);
    this.imgCarregada = null;

    const img = this.previewCanvas().nativeElement.ownerDocument.createElement('img');
    img.onload = () => {
      if (cancelado) return;
      this.imgCarregada = img;
      this.redesenharPreview();
      this.pronta.set(true);
    };
    img.onerror = () => {
      if (cancelado) return;
      if (!this.temFila()) {
        this.confirmado.emit([this.itemAtivo()!.blob]);
        return;
      }
      this.pronta.set(true);
    };
    img.src = url;

    onCleanup(() => {
      cancelado = true;
      this.imgCarregada = null;
    });
  });

  protected selecionarImagem(indice: number): void {
    if (this.processando() || indice === this.indiceAtivo()) return;
    this.arraste = null;
    this.indiceAtivo.set(indice);
  }

  protected girar(): void {
    this.atualizarItemAtivo((item) => ({
      ...item,
      rotacao: (item.rotacao + 90) % 360,
      recorte: rotacionarRecorte90(item.recorte)
    }));
    this.redesenharPreview();
  }

  protected async confirmar(): Promise<void> {
    if (this.processando()) return;

    const lista = this.itens();
    if (!lista.some(foiEditado)) {
      this.confirmado.emit(lista.map((item) => item.blob));
      return;
    }

    this.processando.set(true);
    try {
      const doc = this.previewCanvas().nativeElement.ownerDocument;
      const resultado: Blob[] = [];
      for (let i = 0; i < lista.length; i += 1) {
        resultado.push(await this.exportarItem(lista[i]!, i, doc));
      }
      this.confirmado.emit(resultado);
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
    const handle = this.arraste.handle;

    this.arraste = {
      ...this.arraste,
      ultimoX: event.clientX,
      ultimoY: event.clientY
    };
    this.atualizarItemAtivo((item) => ({
      ...item,
      recorte: ajustarRecorte(item.recorte, handle, dx, dy)
    }));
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

  private atualizarItemAtivo(transformar: (item: ItemFilaCrop) => ItemFilaCrop): void {
    const indice = this.indiceAtivo();
    this.itens.update((lista) =>
      lista.map((item, i) => (i === indice ? transformar(item) : item))
    );
  }

  private async exportarItem(
    item: ItemFilaCrop,
    indice: number,
    doc: Document
  ): Promise<Blob> {
    if (!foiEditado(item)) {
      return item.blob;
    }

    try {
      const img =
        indice === this.indiceAtivo() && this.imgCarregada
          ? this.imgCarregada
          : await this.carregarElementoImagem(item.url, doc);
      return await exportarImagemRecortada(img, item.recorte, item.rotacao, doc);
    } catch {
      return item.blob;
    }
  }

  private carregarElementoImagem(url: string, doc: Document): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = doc.createElement('img');
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Falha ao carregar imagem para recorte.'));
      img.src = url;
    });
  }

  private redesenharPreview(): void {
    if (!this.imgCarregada) return;
    try {
      desenharImagemRotacionada(
        this.previewCanvas().nativeElement,
        this.imgCarregada,
        this.rotacao()
      );
    } catch {
      // Ambiente sem contexto 2D (ex.: jsdom) mantém preview sem lançar erro.
    }
  }
}
