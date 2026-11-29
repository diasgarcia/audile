import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { WINDOW_TOKEN } from '../../../core/tokens/browser.tokens';
import { ImageCropperComponent } from './image-cropper.component';

function criarSetupCropper() {
  const createObjectURL = vi.fn(() => 'blob:preview');
  const revokeObjectURL = vi.fn();
  const winMock = {
    URL: { createObjectURL, revokeObjectURL }
  } as unknown as Window;

  let ultimaImg: HTMLImageElement | null = null;
  const createElementOriginal = document.createElement.bind(document);
  const createElementSpy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    const el = createElementOriginal(tag);
    if (tag === 'img') {
      ultimaImg = el as HTMLImageElement;
      Object.defineProperty(ultimaImg, 'naturalWidth', { configurable: true, value: 200 });
      Object.defineProperty(ultimaImg, 'naturalHeight', { configurable: true, value: 100 });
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
  const confirmados: Blob[] = [];
  let cancelamentos = 0;

  fixture.componentInstance.confirmado.subscribe((b) => confirmados.push(b));
  fixture.componentInstance.cancelado.subscribe(() => {
    cancelamentos += 1;
  });
  fixture.componentRef.setInput('imagem', blobOriginal);
  fixture.detectChanges();

  return {
    fixture,
    blobOriginal,
    confirmados,
    obterCancelamentos: () => cancelamentos,
    obterUltimaImg: () => ultimaImg,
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
      // Enter antes de pronta não confirma
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(confirmados).toHaveLength(0);

      // Carrega preview
      img.onload?.(new Event('load'));
      fixture.detectChanges();

      // Confirmar sem alteração devolve o blob original
      const btnConfirm = fixture.nativeElement.querySelector('#btn-crop-confirm') as HTMLButtonElement;
      btnConfirm.click();
      expect(confirmados[0]).toBe(blobOriginal);

      // Simula frame com dimensões válidas para arraste
      const frame = fixture.nativeElement.querySelector('.cropper-frame') as HTMLDivElement;
      const cropBox = fixture.nativeElement.querySelector('.crop-box') as HTMLDivElement;
      const handleSe = fixture.nativeElement.querySelector('.handle-se') as HTMLSpanElement;

      // Arraste sem dimensões válidas é ignorado; com dimensões válidas atualiza recorte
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
      expect(confirmados[1]).toBe(blobOriginal);

      // Escape cancela
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(setup.obterCancelamentos()).toBe(1);

      // Cleanup revoga ObjectURL e ignora onload/onerror tardio
      fixture.destroy();
      img.onload?.(new Event('load'));
      img.onerror?.(new Event('error'));
      expect(setup.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    } finally {
      setup.restaurar();
    }
  });

  it('deve emitir blob original se preview falhar ao carregar e exportar blob recortado quando canvas 2D existir', async () => {
    const setup = criarSetupCropper();
    const { fixture, blobOriginal, confirmados } = setup;

    try {
      // onerror no preview envia blob original direto ao OCR
      setup.obterUltimaImg()!.onerror?.(new Event('error'));
      expect(confirmados[0]).toBe(blobOriginal);

      // Agora troca imagem e mocka canvas 2D + toBlob para cobrir caminho de sucesso do exportarImagemRecortada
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
        fixture.componentRef.setInput('imagem', new Blob(['img2'], { type: 'image/png' }));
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
        expect(confirmados[1]).toBe(blobRecortado);
      } finally {
        HTMLCanvasElement.prototype.getContext = getContextOriginal;
        HTMLCanvasElement.prototype.toBlob = toBlobOriginal;
      }
    } finally {
      setup.restaurar();
    }
  });
});
