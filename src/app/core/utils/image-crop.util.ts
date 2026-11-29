export interface CropRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export type CropHandle = 'move' | 'n' | 's' | 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se';

export const RECORTE_COMPLETO: CropRect = { x: 0, y: 0, w: 1, h: 1 };
export const TAMANHO_MINIMO_RECORTE = 0.08;

function limitar(valor: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, valor));
}

/**
 * Ajusta o retângulo normalizado [0..1] conforme o arraste do corpo, bordas ou cantos.
 */
export function ajustarRecorte(
  atual: CropRect,
  handle: CropHandle,
  dx: number,
  dy: number
): CropRect {
  if (handle === 'move') {
    return {
      x: limitar(atual.x + dx, 0, 1 - atual.w),
      y: limitar(atual.y + dy, 0, 1 - atual.h),
      w: atual.w,
      h: atual.h
    };
  }

  let x0 = atual.x;
  let y0 = atual.y;
  let x1 = atual.x + atual.w;
  let y1 = atual.y + atual.h;

  if (handle === 'w' || handle === 'nw' || handle === 'sw') {
    x0 = limitar(x0 + dx, 0, x1 - TAMANHO_MINIMO_RECORTE);
  }
  if (handle === 'e' || handle === 'ne' || handle === 'se') {
    x1 = limitar(x1 + dx, x0 + TAMANHO_MINIMO_RECORTE, 1);
  }
  if (handle === 'n' || handle === 'nw' || handle === 'ne') {
    y0 = limitar(y0 + dy, 0, y1 - TAMANHO_MINIMO_RECORTE);
  }
  if (handle === 's' || handle === 'sw' || handle === 'se') {
    y1 = limitar(y1 + dy, y0 + TAMANHO_MINIMO_RECORTE, 1);
  }

  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Rotaciona o retângulo normalizado 90° no sentido horário.
 */
export function rotacionarRecorte90(atual: CropRect): CropRect {
  return {
    x: limitar(1 - atual.y - atual.h, 0, 1),
    y: limitar(atual.x, 0, 1),
    w: atual.h,
    h: atual.w
  };
}

/**
 * Desenha a imagem rotacionada (0, 90, 180 ou 270 graus) no canvas informado.
 */
export function desenharImagemRotacionada(
  canvas: HTMLCanvasElement,
  imagem: CanvasImageSource & { readonly naturalWidth?: number; readonly width: number; readonly naturalHeight?: number; readonly height: number },
  rotacaoGraus: number
): { readonly largura: number; readonly altura: number } {
  const origW = imagem.naturalWidth || imagem.width;
  const origH = imagem.naturalHeight || imagem.height;
  const angulo = ((rotacaoGraus % 360) + 360) % 360;
  const trocado = angulo === 90 || angulo === 270;
  const largura = trocado ? origH : origW;
  const altura = trocado ? origW : origH;

  canvas.width = largura;
  canvas.height = altura;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto 2D indisponível para recorte.');
  }

  ctx.save();
  ctx.translate(largura / 2, altura / 2);
  ctx.rotate((angulo * Math.PI) / 180);
  ctx.drawImage(imagem, -origW / 2, -origH / 2, origW, origH);
  ctx.restore();

  return { largura, altura };
}

/**
 * Gera um novo Blob PNG aplicando a rotação e o recorte normalizado sobre a imagem.
 */
export async function exportarImagemRecortada(
  imagem: HTMLImageElement,
  recorte: CropRect,
  rotacaoGraus: number,
  doc: Document = document
): Promise<Blob> {
  const rotCanvas = doc.createElement('canvas');
  const cropCanvas = doc.createElement('canvas');

  try {
    const { largura, altura } = desenharImagemRotacionada(rotCanvas, imagem, rotacaoGraus);
    const sx = Math.round(recorte.x * largura);
    const sy = Math.round(recorte.y * altura);
    const sw = Math.max(1, Math.round(recorte.w * largura));
    const sh = Math.max(1, Math.round(recorte.h * altura));

    cropCanvas.width = sw;
    cropCanvas.height = sh;

    const ctx = cropCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto 2D indisponível para recorte.');
    }

    ctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

    return await new Promise<Blob>((resolve, reject) => {
      cropCanvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Não foi possível gerar a imagem recortada.'));
        }
      }, 'image/png');
    });
  } finally {
    rotCanvas.width = 0;
    rotCanvas.height = 0;
    cropCanvas.width = 0;
    cropCanvas.height = 0;
  }
}
