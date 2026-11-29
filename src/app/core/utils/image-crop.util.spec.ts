import { describe, expect, it, vi } from 'vitest';
import {
  ajustarRecorte,
  desenharImagemRotacionada,
  exportarImagemRecortada,
  RECORTE_COMPLETO,
  rotacionarRecorte90,
  TAMANHO_MINIMO_RECORTE
} from './image-crop.util';

describe('image-crop.util', () => {
  it('deve ajustar recorte ao mover corpo e arrastar os 4 cantos respeitando limites', () => {
    const base = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 };

    const movido = ajustarRecorte(base, 'move', 0.1, -0.3);
    expect(movido.x).toBeCloseTo(0.3, 4);
    expect(movido.y).toBe(0);
    expect(movido.w).toBe(0.5);
    expect(movido.h).toBe(0.5);
    expect(ajustarRecorte(base, 'move', 0.9, 0.9)).toEqual({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });

    const nw = ajustarRecorte(base, 'nw', 0.1, 0.1);
    expect(nw.x).toBeCloseTo(0.3, 4);
    expect(nw.y).toBeCloseTo(0.3, 4);
    expect(nw.w).toBeCloseTo(0.4, 4);
    expect(nw.h).toBeCloseTo(0.4, 4);

    const ne = ajustarRecorte(base, 'ne', 0.1, -0.1);
    expect(ne.x).toBeCloseTo(0.2, 4);
    expect(ne.y).toBeCloseTo(0.1, 4);
    expect(ne.w).toBeCloseTo(0.6, 4);
    expect(ne.h).toBeCloseTo(0.6, 4);

    const sw = ajustarRecorte(base, 'sw', -0.1, 0.1);
    expect(sw.x).toBeCloseTo(0.1, 4);
    expect(sw.w).toBeCloseTo(0.6, 4);
    expect(sw.h).toBeCloseTo(0.6, 4);

    const se = ajustarRecorte(base, 'se', -1, -1);
    expect(se.w).toBeCloseTo(TAMANHO_MINIMO_RECORTE, 4);
    expect(se.h).toBeCloseTo(TAMANHO_MINIMO_RECORTE, 4);

    expect(ajustarRecorte(base, 'n', 0, 0.1).y).toBeCloseTo(0.3, 4);
    expect(ajustarRecorte(base, 's', 0, 0.1).h).toBeCloseTo(0.6, 4);
    expect(ajustarRecorte(base, 'w', 0.1, 0).x).toBeCloseTo(0.3, 4);
    expect(ajustarRecorte(base, 'e', 0.1, 0).w).toBeCloseTo(0.6, 4);
  });

  it('deve rotacionar o recorte 90 graus no sentido horário', () => {
    const r = rotacionarRecorte90({ x: 0.1, y: 0.2, w: 0.4, h: 0.3 });
    expect(r.x).toBeCloseTo(0.5, 4);
    expect(r.y).toBeCloseTo(0.1, 4);
    expect(r.w).toBeCloseTo(0.3, 4);
    expect(r.h).toBeCloseTo(0.4, 4);
  });

  it('deve desenhar imagem rotacionada trocando dimensões em 90/270 e tratar ausência de contexto 2D', () => {
    const save = vi.fn();
    const translate = vi.fn();
    const rotate = vi.fn();
    const drawImage = vi.fn();
    const restore = vi.fn();
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ save, translate, rotate, drawImage, restore }))
    } as unknown as HTMLCanvasElement;
    const img = { naturalWidth: 200, naturalHeight: 100, width: 200, height: 100 } as HTMLImageElement;

    expect(desenharImagemRotacionada(canvas, img, 0)).toEqual({ largura: 200, altura: 100 });
    expect(desenharImagemRotacionada(canvas, img, 90)).toEqual({ largura: 100, altura: 200 });
    expect(desenharImagemRotacionada(canvas, { width: 80, height: 40 } as HTMLImageElement, 270)).toEqual({
      largura: 40,
      altura: 80
    });

    const canvasSemCtx = { width: 0, height: 0, getContext: vi.fn(() => null) } as unknown as HTMLCanvasElement;
    expect(() => desenharImagemRotacionada(canvasSemCtx, img, 0)).toThrow(
      'Contexto 2D indisponível para recorte.'
    );
  });

  it('deve exportar blob recortado liberando canvases temporários e tratar falhas', async () => {
    const blobSaida = new Blob(['png'], { type: 'image/png' });
    const criarCanvas = (comCtx: boolean, blobRetorno: Blob | null) =>
      ({
        width: 0,
        height: 0,
        getContext: vi.fn(() =>
          comCtx
            ? {
                save: vi.fn(),
                translate: vi.fn(),
                rotate: vi.fn(),
                drawImage: vi.fn(),
                restore: vi.fn()
              }
            : null
        ),
        toBlob: vi.fn((cb: (b: Blob | null) => void) => cb(blobRetorno))
      }) as unknown as HTMLCanvasElement;

    const img = { naturalWidth: 200, naturalHeight: 100, width: 200, height: 100 } as HTMLImageElement;

    const rot1 = criarCanvas(true, blobSaida);
    const crop1 = criarCanvas(true, blobSaida);
    let idx = 0;
    const docOk = {
      createElement: vi.fn(() => (idx++ === 0 ? rot1 : crop1))
    } as unknown as Document;

    const res = await exportarImagemRecortada(img, RECORTE_COMPLETO, 90, docOk);
    expect(res).toBe(blobSaida);
    expect(rot1.width).toBe(0);
    expect(crop1.width).toBe(0);

    // Erro quando cropCanvas não tem contexto 2D
    idx = 0;
    const docSemCtx = {
      createElement: vi.fn(() => (idx++ === 0 ? criarCanvas(true, null) : criarCanvas(false, null)))
    } as unknown as Document;
    await expect(exportarImagemRecortada(img, RECORTE_COMPLETO, 0, docSemCtx)).rejects.toThrow(
      'Contexto 2D indisponível para recorte.'
    );

    // Erro quando toBlob retorna null
    idx = 0;
    const docBlobNulo = {
      createElement: vi.fn(() => (idx++ === 0 ? criarCanvas(true, null) : criarCanvas(true, null)))
    } as unknown as Document;
    await expect(exportarImagemRecortada(img, RECORTE_COMPLETO, 0, docBlobNulo)).rejects.toThrow(
      'Não foi possível gerar a imagem recortada.'
    );
  });
});
