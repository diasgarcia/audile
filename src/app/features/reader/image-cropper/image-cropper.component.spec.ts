import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { WINDOW_TOKEN } from '../../../core/tokens/browser.tokens';
import { ImageCropperComponent } from './image-cropper.component';

function criarSetupCropper(imagensIniciais?: readonly Blob[]) {
  let contadorUrl = 0;
  const createObjectURL = vi.fn(() => `blob:preview-${++contadorUrl}`);
  const revokeObjectURL = vi.fn();
  const winMock = {
    URL: { createObjectURL, revokeObjectURL }
  } as unknown as Window;

  const imgsCriadas: HTMLImageElement[] = [];
  const createElementOriginal = document.createElement.bind(document);
  const createElementSpy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    const el = createElementOriginal(tag);
    if (tag === 'img') {
      const img = el as HTMLImageElement;
      Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 200 });
      Object.defineProperty(img, 'naturalHeight', { configurable: true, value: 100 });
      imgsCriadas.push(img);
    }
    return el;
  }) as typeof document.createElement);

  TestBed.configureTestingModule({
    imports: [ImageCropperComponent],
    providers: [
      provideZonelessChangeDetection(),
      { provide: WINDOW_TOKEN, useValue: winMock }
    ]
  });

  const fixture = TestBed.createComponent(ImageCropperComponent);
  const blobOriginal = new Blob(['img'], { type: 'image/png' });
  const imagens = imagensIniciais ?? [blobOriginal];
  const confirmados: (readonly Blob[])[] = [];
  let cancelamentos = 0;

  fixture.componentInstance.confirmado.subscribe((blobs) => confirmados.push(blobs));
  fixture.componentInstance.cancelado.subscribe(() => {
    cancelamentos += 1;
  });
  fixture.componentRef.setInput('imagens', imagens);
  fixture.detectChanges();

  return {
    fixture,
    blobOriginal,
    confirmados,
    obterCancelamentos: () => cancelamentos,
    obterUltimaImg: () => imgsCriadas.filter((el) => el.onload !== null).at(-1) ?? null,
    createObjectURL,
    revokeObjectURL,
    restaurar: () => createElementSpy.mockRestore()
  };
}

describe('ImageCropperComponent', () => {
  it('deve confirmar imagem original sem recorte, girar, arrastar recorte e responder a teclado', async () => {
    const setup = criarSetupCropper();
    const { fixture, blobOriginal, confirmados } = setup;

    try {
      const img = setup.obterUltimaImg()!;
      expect(fixture.nativeElement.querySelector('.cropper-queue')).toBeNull();
      expect(
        (fixture.nativeElement.querySelector('#btn-crop-confirm') as HTMLButtonElement).textContent?.trim()
      ).toBe('Ler');

      // Enter antes de pronta não confirma
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(confirmados).toHaveLength(0);

      // Carrega preview
      img.onload?.(new Event('load'));
      fixture.detectChanges();

      // Confirmar sem alteração devolve o blob original
      const btnConfirm = fixture.nativeElement.querySelector('#btn-crop-confirm') as HTMLButtonElement;
      btnConfirm.click();
      expect(confirmados[0]).toEqual([blobOriginal]);

      // Simula frame com dimensões válidas para arraste
      const frame = fixture.nativeElement.querySelector('.cropper-frame') as HTMLDivElement;
      const cropBox = fixture.nativeElement.querySelector('.crop-box') as HTMLDivElement;
      const handleSe = fixture.nativeElement.querySelector('.handle-se') as HTMLSpanElement;

      let frameRect = { width: 0, height: 0 } as DOMRect;
      vi.spyOn(frame, 'getBoundingClientRect').mockImplementation(() => frameRect);

      const setPointerCapture = vi.fn();
      (handleSe as unknown as { setPointerCapture: typeof setPointerCapture }).setPointerCapture =
        setPointerCapture;

      // Move/up sem arraste ativo não faz nada
      cropBox.dispatchEvent(new MouseEvent('pointermove', { clientX: 10, clientY: 10 }));
      cropBox.dispatchEvent(new MouseEvent('pointerup'));

      // Inicia arraste no canto SE
      const downSe = Object.assign(new MouseEvent('pointerdown', { clientX: 200, clientY: 100 }), {
        pointerId: 1
      });
      handleSe.dispatchEvent(downSe);
      expect(setPointerCapture).toHaveBeenCalledWith(1);

      // Move com rect 0x0 -> ignorado
      handleSe.dispatchEvent(
        Object.assign(new MouseEvent('pointermove', { clientX: 150, clientY: 80 }), { pointerId: 1 })
      );

      // Move com rect válido 200x100
      frameRect = { width: 200, height: 100 } as DOMRect;
      handleSe.dispatchEvent(
        Object.assign(new MouseEvent('pointermove', { clientX: 160, clientY: 80 }), { pointerId: 1 })
      );
      handleSe.dispatchEvent(Object.assign(new MouseEvent('pointerup'), { pointerId: 1 }));

      // Arraste no corpo do cropBox sem setPointerCapture (cobre fallback)
      cropBox.dispatchEvent(
        Object.assign(new MouseEvent('pointerdown', { clientX: 50, clientY: 50 }), { pointerId: 2 })
      );
      cropBox.dispatchEvent(
        Object.assign(new MouseEvent('pointermove', { clientX: 60, clientY: 55 }), { pointerId: 2 })
      );
      cropBox.dispatchEvent(Object.assign(new MouseEvent('pointercancel'), { pointerId: 2 }));
      fixture.detectChanges();

      // Girar 90°
      const btnRotate = fixture.nativeElement.querySelector('#btn-crop-rotate') as HTMLButtonElement;
      btnRotate.click();
      fixture.detectChanges();

      // Confirmar após recorte/rotação (no jsdom sem contexto 2D cai no fallback seguro devolvendo blobOriginal)
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await vi.waitFor(() => expect(confirmados).toHaveLength(2));
      expect(confirmados[1]).toEqual([blobOriginal]);

      // Escape cancela
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(setup.obterCancelamentos()).toBe(1);

      // Cleanup revoga ObjectURL e ignora onload/onerror tardio
      fixture.destroy();
      img.onload?.(new Event('load'));
      img.onerror?.(new Event('error'));
      expect(setup.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
    } finally {
      setup.restaurar();
    }
  });

  it('deve emitir blob original se preview falhar em imagem única e exportar blob recortado quando canvas 2D existir', async () => {
    const setup = criarSetupCropper();
    const { fixture, blobOriginal, confirmados } = setup;

    try {
      // onerror no preview envia blob original direto ao OCR
      setup.obterUltimaImg()!.onerror?.(new Event('error'));
      expect(confirmados[0]).toEqual([blobOriginal]);

      // Lista vazia limpa estado sem erro
      fixture.componentRef.setInput('imagens', []);
      fixture.detectChanges();

      const blobRecortado = new Blob(['cropped'], { type: 'image/png' });
      const ctxMock = {
        save: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        drawImage: vi.fn(),
        restore: vi.fn()
      };
      const getContextOriginal = HTMLCanvasElement.prototype.getContext;
      const toBlobOriginal = HTMLCanvasElement.prototype.toBlob;
      let resolverToBlob!: (b: Blob | null) => void;
      HTMLCanvasElement.prototype.getContext = vi.fn(() => ctxMock) as unknown as typeof getContextOriginal;
      HTMLCanvasElement.prototype.toBlob = vi.fn((cb: BlobCallback) => {
        resolverToBlob = cb;
      }) as unknown as typeof toBlobOriginal;

      try {
        fixture.componentRef.setInput('imagens', [new Blob(['img2'], { type: 'image/png' })]);
        fixture.detectChanges();
        setup.obterUltimaImg()!.onload?.(new Event('load'));
        fixture.detectChanges();

        const btnRotate = fixture.nativeElement.querySelector('#btn-crop-rotate') as HTMLButtonElement;
        btnRotate.click();
        fixture.detectChanges();

        const btnConfirm = fixture.nativeElement.querySelector('#btn-crop-confirm') as HTMLButtonElement;
        btnConfirm.click();
        // Segundo Enter enquanto processando deve ser ignorado
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        resolverToBlob(blobRecortado);
        await vi.waitFor(() => expect(confirmados).toHaveLength(2));
        expect(confirmados[1]).toEqual([blobRecortado]);
      } finally {
        HTMLCanvasElement.prototype.getContext = getContextOriginal;
        HTMLCanvasElement.prototype.toBlob = toBlobOriginal;
      }
    } finally {
      setup.restaurar();
    }
  });

  it('deve exibir fila de miniaturas em lote, preservar edições por foto e enviar todas com 1 clique', async () => {
    const blob1 = new Blob(['p1'], { type: 'image/png' });
    const blob2 = new Blob(['p2'], { type: 'image/png' });
    const blob3 = new Blob(['p3'], { type: 'image/png' });
    const blobEditado1 = new Blob(['p1-edit'], { type: 'image/png' });
    const setup = criarSetupCropper([blob1, blob2, blob3]);
    const { fixture, confirmados } = setup;
    const ctxMock = {
      save: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      drawImage: vi.fn(),
      restore: vi.fn()
    };
    const getContextOriginal = HTMLCanvasElement.prototype.getContext;
    const toBlobOriginal = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ctxMock) as unknown as typeof getContextOriginal;
    HTMLCanvasElement.prototype.toBlob = vi.fn((cb: BlobCallback) => {
      cb(blobEditado1);
    }) as unknown as typeof toBlobOriginal;

    try {
      const btnConfirm = fixture.nativeElement.querySelector('#btn-crop-confirm') as HTMLButtonElement;
      const btnRotate = fixture.nativeElement.querySelector('#btn-crop-rotate') as HTMLButtonElement;
      const thumbs = Array.from(
        fixture.nativeElement.querySelectorAll('.queue-thumb')
      ) as HTMLButtonElement[];
      const labelInicial = btnConfirm.textContent?.trim();
      const primeiraAtivaInicial = thumbs[0]?.classList.contains('is-active');

      setup.obterUltimaImg()!.onload?.(new Event('load'));
      fixture.detectChanges();
      btnRotate.click();
      fixture.detectChanges();
      const primeiraMarcadaEditada = thumbs[0]?.classList.contains('is-edited');

      thumbs[0]!.click();
      thumbs[1]!.click();
      fixture.detectChanges();
      setup.obterUltimaImg()!.onerror?.(new Event('error'));
      fixture.detectChanges();
      const confirmadosAposErroPreview = confirmados.length;
      const segundaAtiva = thumbs[1]?.classList.contains('is-active');
      btnRotate.click();
      fixture.detectChanges();

      thumbs[2]!.click();
      fixture.detectChanges();
      setup.obterUltimaImg()!.onload?.(new Event('load'));
      fixture.detectChanges();

      btnConfirm.click();
      thumbs[0]!.click();
      await vi.waitFor(() => {
        if (!setup.obterUltimaImg()?.src.includes('blob:preview-1')) {
          throw new Error('Aguardando recarga da imagem 1');
        }
      });
      setup.obterUltimaImg()!.onload?.(new Event('load'));
      await vi.waitFor(() => {
        if (!setup.obterUltimaImg()?.src.includes('blob:preview-2')) {
          throw new Error('Aguardando recarga da imagem 2');
        }
      });
      setup.obterUltimaImg()!.onerror?.(new Event('error'));
      await vi.waitFor(() => {
        if (confirmados.length !== 1) {
          throw new Error('Aguardando confirmação do lote');
        }
      });
      fixture.destroy();

      expect(thumbs).toHaveLength(3);
      expect(labelInicial).toBe('Ler 3');
      expect(primeiraAtivaInicial).toBe(true);
      expect(primeiraMarcadaEditada).toBe(true);
      expect(confirmadosAposErroPreview).toBe(0);
      expect(segundaAtiva).toBe(true);
      expect(confirmados).toEqual([[blobEditado1, blob2, blob3]]);
      expect(setup.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
      expect(setup.revokeObjectURL).toHaveBeenCalledWith('blob:preview-2');
      expect(setup.revokeObjectURL).toHaveBeenCalledWith('blob:preview-3');
    } finally {
      HTMLCanvasElement.prototype.getContext = getContextOriginal;
      HTMLCanvasElement.prototype.toBlob = toBlobOriginal;
      setup.restaurar();
    }
  });
});
