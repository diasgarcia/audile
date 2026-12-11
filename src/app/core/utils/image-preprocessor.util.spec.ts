import { describe, expect, it, vi } from 'vitest';
import {
  alinharCurvaturaPorFaixas,
  nivelarIluminacao,
  preprocessarImagemParaOcr
} from './image-preprocessor.util';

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

function criarImagemComLinhasInclinadas(largura: number, altura: number): Uint8Array {
  const pixels = new Uint8Array(largura * altura).fill(255);
  const slope = Math.tan((3.5 * Math.PI) / 180);
  const xIni = Math.floor(largura * 0.12);
  const xFim = Math.floor(largura * 0.88);
  const metade = altura / 2;

  for (let baseY = 16; baseY < altura - 16; baseY += 20) {
    for (let x = xIni; x < xFim; x += 1) {
      const py = baseY < metade ? Math.round(baseY + (x - largura / 2) * slope) : baseY;
      for (let d = 0; d < 2; d += 1) {
        const yy = py + d;
        if (yy >= 0 && yy < altura) {
          pixels[yy * largura + x] = 20;
        }
      }
    }
  }

  return pixels;
}

function medirConcentracaoHorizontal(
  pixels: Uint8Array,
  largura: number,
  y0: number,
  y1: number
): number {
  let score = 0;
  for (let y = y0; y < y1; y += 1) {
    let contagem = 0;
    const off = y * largura;
    for (let x = 0; x < largura; x += 1) {
      if (pixels[off + x]! < 160) {
        contagem += 1;
      }
    }
    score += contagem * contagem;
  }
  return score;
}

describe('image-preprocessor.util', () => {
  it('deve retornar null em alinharCurvaturaPorFaixas para imagens pequenas, em branco ou retas', () => {
    const pequena = new Uint8Array(199 * 200).fill(255);
    const branca = new Uint8Array(200 * 200).fill(255);
    const reta = new Uint8Array(240 * 240).fill(255);
    for (let y = 16; y < 224; y += 20) {
      for (let x = 24; x < 216; x += 1) {
        reta[y * 240 + x] = 20;
        reta[(y + 1) * 240 + x] = 20;
      }
    }

    const pequenaLargura = alinharCurvaturaPorFaixas(pequena, 199, 200);
    const pequenaAltura = alinharCurvaturaPorFaixas(pequena, 200, 199);
    const vazia = alinharCurvaturaPorFaixas(branca, 200, 200);
    const alinhada = alinharCurvaturaPorFaixas(reta, 240, 240);

    expect(pequenaLargura).toBeNull();
    expect(pequenaAltura).toBeNull();
    expect(vazia).toBeNull();
    expect(alinhada).toBeNull();
  });

  it('deve alinhar curvatura progressiva por faixas aumentando a horizontalidade da região superior', () => {
    const largura = 240;
    const altura = 240;
    const pixels = criarImagemComLinhasInclinadas(largura, altura);
    const concentracaoOriginal = medirConcentracaoHorizontal(pixels, largura, 24, 96);

    const alinhada = alinharCurvaturaPorFaixas(pixels, largura, altura);

    expect(alinhada).not.toBeNull();
    expect(alinhada![0]).toBe(255);
    expect(medirConcentracaoHorizontal(alinhada!, largura, 24, 96)).toBeGreaterThan(
      concentracaoOriginal
    );
  });

  it('deve aplicar alinhamento de curvatura em preprocessarImagemParaOcr quando houver inclinação', async () => {
    const targetW = 200;
    const targetH = 200;
    const cinza = criarImagemComLinhasInclinadas(targetW, targetH);
    const rgba = new Array<number>(targetW * targetH * 4);
    for (let p = 0; p < cinza.length; p += 1) {
      const idx = p * 4;
      rgba[idx] = cinza[p]!;
      rgba[idx + 1] = cinza[p]!;
      rgba[idx + 2] = cinza[p]!;
      rgba[idx + 3] = 255;
    }
    const { doc, data } = criarDocumentoComCanvasMock(rgba);
    const win = {
      createImageBitmap: vi.fn(async () => ({ width: 100, height: 100, close: vi.fn() })),
      URL
    } as unknown as Window;
    const blob = new Blob(['img'], { type: 'image/png' });

    await preprocessarImagemParaOcr(blob, doc, win);

    const processada = new Uint8Array(targetW * targetH);
    for (let p = 0; p < processada.length; p += 1) {
      processada[p] = data[p * 4]!;
    }
    expect(data[0]).toBe(255);
    expect(medirConcentracaoHorizontal(processada, targetW, 20, 80)).toBeGreaterThan(
      medirConcentracaoHorizontal(cinza, targetW, 20, 80)
    );
  });

  it('deve retornar null em nivelarIluminacao para imagens pequenas, uniformes, muito escuras ou em dark mode', () => {
    const pixelsPequenos = new Uint8Array(12).fill(150);
    const pixelsUniformes = new Uint8Array(16).fill(180);
    const pixelsEscuros = new Uint8Array(16);
    const pixelsDarkMode = new Uint8Array(16);
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        pixelsEscuros[y * 4 + x] = x < 2 ? 10 : 120;
        pixelsDarkMode[y * 4 + x] = x < 2 ? 35 : 75;
      }
    }

    const pequenaLargura = nivelarIluminacao(pixelsPequenos, 3, 4);
    const pequenaAltura = nivelarIluminacao(pixelsPequenos, 4, 3);
    const uniforme = nivelarIluminacao(pixelsUniformes, 4, 4);
    const escura = nivelarIluminacao(pixelsEscuros, 4, 4);
    const darkMode = nivelarIluminacao(pixelsDarkMode, 4, 4);

    expect(pequenaLargura).toBeNull();
    expect(pequenaAltura).toBeNull();
    expect(uniforme).toBeNull();
    expect(escura).toBeNull();
    expect(darkMode).toBeNull();
  });

  it('deve nivelar gradiente de sombra suavemente preservando tinta, meio-tom e papel em ambos os lados', () => {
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
    expect(nivelada![0]).toBeGreaterThanOrEqual(250);
    expect(nivelada![20]).toBeGreaterThanOrEqual(250);
    expect(nivelada![1 * largura + 1]).toBeLessThan(35);
    expect(nivelada![1 * largura + 25]).toBeLessThan(35);
    expect(nivelada![5 * largura + 23]).toBeGreaterThan(140);
    expect(nivelada![5 * largura + 23]).toBeLessThan(210);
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
    const { doc, data, ctx } = criarDocumentoComCanvasMock(rgba);
    const win = {
      createImageBitmap: vi.fn(async () => ({ width: 16, height: 16, close: vi.fn() })),
      URL
    } as unknown as Window;
    const blob = new Blob(['img'], { type: 'image/png' });

    await preprocessarImagemParaOcr(blob, doc, win);

    expect(ctx.putImageData).toHaveBeenCalledTimes(1);
    expect(data[0]).toBeGreaterThanOrEqual(250);
    expect(data[20 * 4]).toBeGreaterThanOrEqual(250);
    expect(data[tintaIdx]).toBeLessThan(35);
  });

  it('deve preservar RGB natural e aplicar borda escura em prints em dark mode', async () => {
    const rgba = [
      30, 35, 45, 255, // fundo escuro colorido
      230, 235, 240, 255, // texto claro
      25, 30, 40, 255,
      20, 25, 35, 255
    ];
    const { doc, canvas, data, ctx } = criarDocumentoComCanvasMock(rgba);
    const closeSpy = vi.fn();
    const win = {
      createImageBitmap: vi.fn(async () => ({ width: 2, height: 1, close: closeSpy })),
      URL
    } as unknown as Window;
    const blob = new Blob(['dark'], { type: 'image/png' });

    const resultado = await preprocessarImagemParaOcr(blob, doc, win);

    expect(resultado.canvas).toBe(canvas);
    expect(canvas.width).toBe(44); // 2 * 2 + 20 * 2
    expect(canvas.height).toBe(42); // 1 * 2 + 20 * 2
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(ctx.putImageData).not.toHaveBeenCalled();
    expect(ctx.fillStyle).toMatch(/^rgb\(/);
    expect(ctx.fillRect).toHaveBeenCalledTimes(5);
    expect(Array.from(data.slice(0, 8))).toEqual([30, 35, 45, 255, 230, 235, 240, 255]);

    resultado.liberar();
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });

  it('deve manter escala 1x e preservar RGB natural em print claro limpo sem sombra', async () => {
    const total = 1000 * 600;
    const rgba = new Array<number>(total * 4);
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 200;
      rgba[i + 1] = 210;
      rgba[i + 2] = 220;
      rgba[i + 3] = 255;
    }
    const { doc, data, ctx } = criarDocumentoComCanvasMock(rgba);
    const win = {
      createImageBitmap: vi.fn(async () => ({ width: 1000, height: 600, close: vi.fn() })),
      URL
    } as unknown as Window;
    const blob = new Blob(['img'], { type: 'image/png' });

    const resultado = await preprocessarImagemParaOcr(blob, doc, win);

    expect(resultado.canvas.width).toBe(1040);
    expect(resultado.canvas.height).toBe(640);
    expect(ctx.putImageData).not.toHaveBeenCalled();
    expect(Array.from(data.slice(0, 4))).toEqual([200, 210, 220, 255]);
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
