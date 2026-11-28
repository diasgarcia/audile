import { describe, expect, it, vi } from 'vitest';
import { preprocessarImagemParaOcr } from './image-preprocessor.util';

interface MockCanvasSetup {
  readonly doc: Document;
  readonly canvas: HTMLCanvasElement;
  readonly data: Uint8ClampedArray;
  readonly ctx: CanvasRenderingContext2D;
}

function criarDocumentoComCanvasMock(
  pixelsRgba: number[] | null,
  comContexto = true
): MockCanvasSetup {
  const data = new Uint8ClampedArray(pixelsRgba ?? []);
  const ctx = {
    fillStyle: '',
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data })),
    putImageData: vi.fn()
  } as unknown as CanvasRenderingContext2D;

  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => (comContexto ? ctx : null))
  } as unknown as HTMLCanvasElement;

  const doc = {
    createElement: vi.fn((tag: string) => {
      if (tag === 'canvas') return canvas;
      return document.createElement(tag);
    })
  } as unknown as Document;

  return { doc, canvas, data, ctx };
}

describe('image-preprocessor.util', () => {
  it('deve ampliar imagem pequena via createImageBitmap, inverter modo escuro e liberar o canvas', async () => {
    const { doc, canvas, data } = criarDocumentoComCanvasMock([
      10, 10, 10, 255, // escuro -> vira claro após inversão
      245, 245, 245, 255, // claro -> vira escuro após inversão
      120, 120, 120, 255,
      20, 20, 20, 255
    ]);
    const closeSpy = vi.fn();
    const win = {
      createImageBitmap: vi.fn(async () => ({ width: 2, height: 1, close: closeSpy })),
      URL
    } as unknown as Window;
    const blob = new Blob(['img'], { type: 'image/png' });

    const resultado = await preprocessarImagemParaOcr(blob, doc, win);

    expect(resultado.canvas).toBe(canvas);
    expect(canvas.width).toBe(44); // 2 * 2 + 20 * 2
    expect(canvas.height).toBe(42); // 1 * 2 + 20 * 2
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(data[0]).toBe(255); // fundo escuro invertido e clareado
    expect(data[4]).toBe(0); // letra clara invertida para preto

    resultado.liberar();
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });

  it('deve manter escala 1x em imagem grande em modo claro e normalizar imagem uniforme sem erro', async () => {
    const total = 1000 * 600;
    const rgba = new Array<number>(total * 4);
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 200;
      rgba[i + 1] = 200;
      rgba[i + 2] = 200;
      rgba[i + 3] = 255;
    }
    const { doc, canvas, data } = criarDocumentoComCanvasMock(rgba);
    const closeSpy = vi.fn();
    const win = {
      createImageBitmap: vi.fn(async () => ({ width: 1000, height: 600, close: closeSpy })),
      URL
    } as unknown as Window;
    const blob = new Blob(['img'], { type: 'image/png' });

    const resultado = await preprocessarImagemParaOcr(blob, doc, win);

    expect(resultado.canvas.width).toBe(1040);
    expect(resultado.canvas.height).toBe(640);
    expect(data[0]).toBe(211); // (200 - 128) * 1.15 + 128 = 210.8 -> 211
  });

  it('deve reduzir fotos grandes acima de 2400px mantendo a proporção', async () => {
    const { doc, canvas } = criarDocumentoComCanvasMock(null, false);
    const win = {
      createImageBitmap: vi.fn(async () => ({ width: 4000, height: 3000, close: vi.fn() })),
      URL
    } as unknown as Window;
    const blob = new Blob(['foto'], { type: 'image/jpeg' });

    const resultado = await preprocessarImagemParaOcr(blob, doc, win);

    expect(resultado.canvas).toBe(canvas);
    expect(canvas.width).toBe(2440);
    expect(canvas.height).toBe(1840);
  });

  it('deve usar fallback de Image + ObjectURL quando createImageBitmap falhar ou não existir', async () => {
    const { doc, canvas } = criarDocumentoComCanvasMock(null, false);
    const imgEl = {
      naturalWidth: 0,
      naturalHeight: 0,
      width: 10,
      height: 10,
      onload: null as (() => void) | null,
      onerror: null as (() => void) | null,
      set src(_val: string) {
        this.onload?.();
      }
    };
    (doc.createElement as ReturnType<typeof vi.fn>).mockImplementation((tag: string) => {
      if (tag === 'img') return imgEl;
      return canvas;
    });
    const revokeSpy = vi.fn();
    const win = {
      createImageBitmap: vi.fn(async () => {
        throw new Error('Falha bitmap');
      }),
      URL: {
        createObjectURL: vi.fn(() => 'blob:mock-url'),
        revokeObjectURL: revokeSpy
      }
    } as unknown as Window;
    const blob = new Blob(['img'], { type: 'image/png' });

    const resultado = await preprocessarImagemParaOcr(blob, doc, win);

    expect(resultado.canvas.width).toBe(60); // 10 * 2 + 40
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock-url');
  });

  it('deve propagar erro e revogar ObjectURL quando decodificação da imagem falhar ou dimensões forem inválidas', async () => {
    const revokeSpy = vi.fn();
    const docErroImg = {
      createElement: vi.fn(() => ({
        onload: null as (() => void) | null,
        onerror: null as (() => void) | null,
        set src(_val: string) {
          this.onerror?.();
        }
      }))
    } as unknown as Document;
    const winSemBitmap = {
      URL: {
        createObjectURL: vi.fn(() => 'blob:erro-url'),
        revokeObjectURL: revokeSpy
      }
    } as unknown as Window;

    const winDimZero = {
      createImageBitmap: vi.fn(async () => ({ width: 0, height: 0, close: vi.fn() })),
      URL
    } as unknown as Window;

    const blob = new Blob(['img'], { type: 'image/png' });

    await expect(preprocessarImagemParaOcr(blob, docErroImg, winSemBitmap)).rejects.toThrow(
      'Não foi possível decodificar a imagem.'
    );
    expect(revokeSpy).toHaveBeenCalledWith('blob:erro-url');

    await expect(preprocessarImagemParaOcr(blob, document, winDimZero)).rejects.toThrow(
      'Dimensões inválidas da imagem.'
    );
  });

  it('deve usar document e window globais por padrão quando parâmetros opcionais forem omitidos', async () => {
    const createBitmapOriginal = window.createImageBitmap;
    window.createImageBitmap = vi.fn(async () => ({
      width: 0,
      height: 0,
      close: vi.fn()
    })) as unknown as typeof window.createImageBitmap;
    const blob = new Blob(['img'], { type: 'image/png' });

    try {
      await expect(preprocessarImagemParaOcr(blob)).rejects.toThrow(
        'Dimensões inválidas da imagem.'
      );
    } finally {
      window.createImageBitmap = createBitmapOriginal;
    }
  });
});
