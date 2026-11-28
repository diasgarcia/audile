import { describe, expect, it, vi } from 'vitest';
import { nivelarIluminacao, preprocessarImagemParaOcr } from './image-preprocessor.util';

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
  it('deve retornar null em nivelarIluminacao para imagens pequenas, uniformes ou muito escuras', () => {
    const pixelsPequenos = new Uint8Array(12).fill(150);
    const pixelsUniformes = new Uint8Array(16).fill(180);
    const pixelsEscuros = new Uint8Array(16);
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        pixelsEscuros[y * 4 + x] = x < 2 ? 10 : 120;
      }
    }

    const pequenaLargura = nivelarIluminacao(pixelsPequenos, 3, 4);
    const pequenaAltura = nivelarIluminacao(pixelsPequenos, 4, 3);
    const uniforme = nivelarIluminacao(pixelsUniformes, 4, 4);
    const escura = nivelarIluminacao(pixelsEscuros, 4, 4);

    expect(pequenaLargura).toBeNull();
    expect(pequenaAltura).toBeNull();
    expect(uniforme).toBeNull();
    expect(escura).toBeNull();
  });

  it('deve nivelar gradiente de sombra preservando tinta, meio-tom e papel em ambos os lados', () => {
    const largura = 32;
    const altura = 32;
    const pixels = new Uint8Array(largura * altura);
    for (let y = 0; y < altura; y += 1) {
      for (let x = 0; x < largura; x += 1) {
        pixels[y * largura + x] = x < 16 ? 90 : 180;
      }
    }
    pixels[1 * largura + 1] = 20;
    pixels[1 * largura + 25] = 40;
    pixels[5 * largura + 23] = 130;

    const nivelada = nivelarIluminacao(pixels, largura, altura);

    expect(nivelada).not.toBeNull();
    expect(nivelada![0]).toBe(255);
    expect(nivelada![20]).toBe(255);
    expect(nivelada![1 * largura + 1]).toBe(0);
    expect(nivelada![1 * largura + 25]).toBe(0);
    expect(nivelada![5 * largura + 23]).toBeGreaterThan(100);
    expect(nivelada![5 * largura + 23]).toBeLessThan(220);
  });

  it('deve aplicar nivelamento de iluminação em preprocessarImagemParaOcr quando houver sombra', async () => {
    const targetW = 32;
    const targetH = 32;
    const rgba = new Array<number>(targetW * targetH * 4);
    for (let y = 0; y < targetH; y += 1) {
      for (let x = 0; x < targetW; x += 1) {
        const lum = x < 16 ? 90 : 180;
        const idx = (y * targetW + x) * 4;
        rgba[idx] = lum;
        rgba[idx + 1] = lum;
        rgba[idx + 2] = lum;
        rgba[idx + 3] = 255;
      }
    }
    const tintaIdx = (1 * targetW + 1) * 4;
    rgba[tintaIdx] = 20;
    rgba[tintaIdx + 1] = 20;
    rgba[tintaIdx + 2] = 20;
    const { doc, data } = criarDocumentoComCanvasMock(rgba);
    const win = {
      createImageBitmap: vi.fn(async () => ({ width: 16, height: 16, close: vi.fn() })),
      URL
    } as unknown as Window;
    const blob = new Blob(['img'], { type: 'image/png' });

    await preprocessarImagemParaOcr(blob, doc, win);

    expect(data[0]).toBe(255);
    expect(data[20 * 4]).toBe(255);
    expect(data[tintaIdx]).toBe(0);
  });

  it('deve ampliar imagem pequena via createImageBitmap sem inverter tons e liberar o canvas', async () => {
    const { doc, canvas, data } = criarDocumentoComCanvasMock([
      10, 10, 10, 255, // escuro permanece escuro
      245, 245, 245, 255, // claro permanece claro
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
    expect(data[0]).toBe(0);
    expect(data[4]).toBe(255);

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
