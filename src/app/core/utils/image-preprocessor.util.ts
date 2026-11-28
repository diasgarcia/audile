import { PreprocessedImage } from '../models/reading.model';

const PADDING = 20;
const MAX_DIM = 2400;
const FAIXAS_CURVATURA: readonly (readonly [number, number])[] = [
  [0.1, 0.3],
  [0.3, 0.5],
  [0.5, 0.72],
  [0.72, 0.92]
];

interface LoadedImage {
  readonly fonte: CanvasImageSource;
  readonly largura: number;
  readonly altura: number;
  readonly liberar: () => void;
}

type WindowComUrl = Window & { readonly URL: typeof URL };

async function carregarImagem(
  arquivoOuBlob: Blob,
  doc: Document,
  win: Window
): Promise<LoadedImage> {
  if (typeof win.createImageBitmap === 'function') {
    try {
      const bitmap = await win.createImageBitmap(arquivoOuBlob);
      return {
        fonte: bitmap,
        largura: bitmap.width,
        altura: bitmap.height,
        liberar: () => bitmap.close()
      };
    } catch {
      // Fallback para Image + ObjectURL abaixo.
    }
  }

  const urlApi = (win as WindowComUrl).URL;
  const url = urlApi.createObjectURL(arquivoOuBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = doc.createElement('img');
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível decodificar a imagem.'));
      el.src = url;
    });
    return {
      fonte: img,
      largura: img.naturalWidth || img.width,
      altura: img.naturalHeight || img.height,
      liberar: () => urlApi.revokeObjectURL(url)
    };
  } catch (erro: unknown) {
    urlApi.revokeObjectURL(url);
    throw erro;
  }
}

/**
 * Nivela a iluminação local da imagem (flat-field em grade adaptativa até 16x16)
 * para remover gradientes de sombra comuns em fotos de páginas físicas.
 * Retorna `null` quando a imagem é pequena demais, já possui iluminação uniforme
 * ou está escura demais para estimativa confiável do papel.
 */
export function nivelarIluminacao(
  luminancias: Uint8Array,
  largura: number,
  altura: number
): Uint8Array | null {
  if (largura < 4 || altura < 4) {
    return null;
  }

  const cols = Math.min(16, largura);
  const rows = Math.min(16, altura);
  const grade = new Float32Array(cols * rows);
  let bgMin = 255;
  let bgMax = 0;

  for (let r = 0; r < rows; r += 1) {
    const y0 = Math.floor((r * altura) / rows);
    const y1 = Math.floor(((r + 1) * altura) / rows);

    for (let c = 0; c < cols; c += 1) {
      const x0 = Math.floor((c * largura) / cols);
      const x1 = Math.floor(((c + 1) * largura) / cols);

      let soma = 0;
      let cont = 0;
      for (let y = y0; y < y1; y += 1) {
        const offset = y * largura;
        for (let x = x0; x < x1; x += 1) {
          soma += luminancias[offset + x]!;
          cont += 1;
        }
      }

      const media = soma / cont;
      let somaFundo = 0;
      let contFundo = 0;
      for (let y = y0; y < y1; y += 1) {
        const offset = y * largura;
        for (let x = x0; x < x1; x += 1) {
          const lum = luminancias[offset + x]!;
          if (lum >= media) {
            somaFundo += lum;
            contFundo += 1;
          }
        }
      }

      const bg = somaFundo / contFundo;
      grade[r * cols + c] = bg;
      if (bg < bgMin) bgMin = bg;
      if (bg > bgMax) bgMax = bg;
    }
  }

  if (bgMax - bgMin < 20 || bgMin < 25) {
    return null;
  }

  const saida = new Uint8Array(largura * altura);

  for (let y = 0; y < altura; y += 1) {
    const gy = ((y + 0.5) * rows) / altura - 0.5;
    const r0 = Math.max(0, Math.min(rows - 1, Math.floor(gy)));
    const r1 = Math.min(rows - 1, r0 + 1);
    const fy = Math.max(0, Math.min(1, gy - r0));
    const rowOffset = y * largura;

    for (let x = 0; x < largura; x += 1) {
      const gx = ((x + 0.5) * cols) / largura - 0.5;
      const c0 = Math.max(0, Math.min(cols - 1, Math.floor(gx)));
      const c1 = Math.min(cols - 1, c0 + 1);
      const fx = Math.max(0, Math.min(1, gx - c0));

      const b00 = grade[r0 * cols + c0]!;
      const b10 = grade[r0 * cols + c1]!;
      const b01 = grade[r1 * cols + c0]!;
      const b11 = grade[r1 * cols + c1]!;

      const fundo = (b00 * (1 - fx) + b10 * fx) * (1 - fy) + (b01 * (1 - fx) + b11 * fx) * fy;

      let val = (luminancias[rowOffset + x]! / fundo) * 235;
      val = (val - 180) * 1.8 + 180;
      if (val > 245) val = 255;
      if (val < 0) val = 0;
      saida[rowOffset + x] = Math.round(val);
    }
  }

  return saida;
}

function pontuarInclinacaoFaixa(
  cinza: Uint8Array,
  largura: number,
  y0: number,
  y1: number,
  xStart: number,
  xEnd: number,
  xStep: number,
  limiarTinta: number,
  slope: number
): number {
  const halfW = largura / 2;
  const bandH = y1 - y0;
  const margin = Math.ceil(Math.abs(slope) * largura) + 4;
  const projLen = Math.ceil((bandH + margin * 2) / 2) + 2;
  const proj = new Uint32Array(projLen);

  for (let y = y0; y < y1; y += 1) {
    const off = y * largura;
    for (let x = xStart; x < xEnd; x += xStep) {
      if (cinza[off + x]! < limiarTinta) {
        const idx = Math.floor((y - y0 - (x - halfW) * slope + margin) / 2);
        proj[idx] = proj[idx]! + 1;
      }
    }
  }

  let score = 0;
  for (let i = 0; i < projLen; i += 1) {
    const v = proj[i]!;
    score += v * v;
  }

  return score;
}

/**
 * Alinha suavemente curvaturas de página e inclinações variáveis por faixas horizontais
 * usando projeção de tinta em 4 faixas verticais e cisalhamento vertical contínuo.
 * Retorna `null` para imagens pequenas, em branco ou que já estejam alinhadas (< 0,5°).
 */
export function alinharCurvaturaPorFaixas(
  cinza: Uint8Array,
  largura: number,
  altura: number
): Uint8Array | null {
  if (largura < 200 || altura < 200) {
    return null;
  }

  const xStart = Math.floor(largura * 0.1);
  const xEnd = Math.floor(largura * 0.9);
  const xStep = Math.max(1, Math.floor(largura / 350));

  const centros: number[] = [];
  const angulos: number[] = [];
  let maxAbs = 0;

  for (const [f0, f1] of FAIXAS_CURVATURA) {
    const y0 = Math.floor(altura * f0);
    const y1 = Math.floor(altura * f1);

    let soma = 0;
    let cont = 0;
    for (let y = y0; y < y1; y += 2) {
      const off = y * largura;
      for (let x = xStart; x < xEnd; x += xStep) {
        soma += cinza[off + x]!;
        cont += 1;
      }
    }
    const limiarTinta = Math.max(30, soma / cont - 30);

    const scoreZero = pontuarInclinacaoFaixa(
      cinza,
      largura,
      y0,
      y1,
      xStart,
      xEnd,
      xStep,
      limiarTinta,
      0
    );
    if (scoreZero === 0) {
      continue;
    }

    let melhorAngulo = 0;
    let melhorScore = scoreZero * 1.05;

    for (let deg = -8; deg <= 8; deg += 0.5) {
      if (deg === 0) {
        continue;
      }
      const slope = Math.tan((deg * Math.PI) / 180);
      const score = pontuarInclinacaoFaixa(
        cinza,
        largura,
        y0,
        y1,
        xStart,
        xEnd,
        xStep,
        limiarTinta,
        slope
      );
      if (score > melhorScore) {
        melhorScore = score;
        melhorAngulo = deg;
      }
    }

    centros.push((y0 + y1) / 2);
    angulos.push(melhorAngulo);
    if (Math.abs(melhorAngulo) > maxAbs) {
      maxAbs = Math.abs(melhorAngulo);
    }
  }

  if (maxAbs < 0.5) {
    return null;
  }

  const saida = new Uint8Array(largura * altura).fill(255);
  const ultimo = centros.length - 1;
  const halfW = largura / 2;

  for (let y = 0; y < altura; y += 1) {
    let deg = angulos[0]!;
    if (y >= centros[ultimo]!) {
      deg = angulos[ultimo]!;
    } else if (y > centros[0]!) {
      let idx = 0;
      while (idx < ultimo - 1 && y > centros[idx + 1]!) {
        idx += 1;
      }
      const t = (y - centros[idx]!) / (centros[idx + 1]! - centros[idx]!);
      deg = angulos[idx]! * (1 - t) + angulos[idx + 1]! * t;
    }

    const slope = Math.tan((deg * Math.PI) / 180);
    const dstOff = y * largura;

    for (let x = 0; x < largura; x += 1) {
      const sy = y + (x - halfW) * slope;
      const y0 = Math.floor(sy);
      if (y0 >= 0 && y0 + 1 < altura) {
        const fy = sy - y0;
        saida[dstOff + x] = Math.round(
          cinza[y0 * largura + x]! * (1 - fy) + cinza[(y0 + 1) * largura + x]! * fy
        );
      }
    }
  }

  return saida;
}

/**
 * Pré-processa a imagem em canvas offscreen (redimensionamento, margem branca,
 * escala de cinza, nivelamento de iluminação quando há sombra, alinhamento de
 * curvatura por faixas e contraste) antes do OCR.
 */
export async function preprocessarImagemParaOcr(
  arquivoOuBlob: Blob,
  doc: Document = document,
  win: Window = window
): Promise<PreprocessedImage> {
  const carregada = await carregarImagem(arquivoOuBlob, doc, win);

  try {
    const { fonte, largura, altura } = carregada;
    if (largura <= 0 || altura <= 0) {
      throw new Error('Dimensões inválidas da imagem.');
    }

    const maiorDim = Math.max(largura, altura);
    let escala = 1;
    if (maiorDim > MAX_DIM) {
      escala = MAX_DIM / maiorDim;
    } else if (largura < 1000 || altura < 600) {
      escala = Math.min(2, MAX_DIM / maiorDim);
    }

    const targetW = Math.round(largura * escala);
    const targetH = Math.round(altura * escala);

    const canvas = doc.createElement('canvas');
    canvas.width = targetW + PADDING * 2;
    canvas.height = targetH + PADDING * 2;

    const liberarCanvas = (): void => {
      canvas.width = 0;
      canvas.height = 0;
    };

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { canvas, liberar: liberarCanvas };
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fonte, PADDING, PADDING, targetW, targetH);

    const imageData = ctx.getImageData(PADDING, PADDING, targetW, targetH);
    const data = imageData.data;
    const totalPixels = targetW * targetH;
    const luminancias = new Uint8Array(totalPixels);
    const hist = new Uint32Array(256);

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const lum = Math.round(0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!);
      luminancias[p] = lum;
      hist[lum] = hist[lum]! + 1;
    }

    const nivelada = nivelarIluminacao(luminancias, targetW, targetH);
    let processada: Uint8Array;

    if (nivelada) {
      processada = nivelada;
    } else {
      const limiteP2 = Math.floor(totalPixels * 0.02);
      const limiteP98 = Math.floor(totalPixels * 0.98);
      let acumulado = 0;
      let p2 = 0;
      let p98 = 255;
      let achouP2 = false;

      for (let v = 0; v < 256; v += 1) {
        acumulado += hist[v]!;
        if (!achouP2 && acumulado >= limiteP2) {
          p2 = v;
          achouP2 = true;
        }
        if (acumulado >= limiteP98) {
          p98 = v;
          break;
        }
      }

      const faixa = p98 - p2;
      const normalizar = faixa > 20;
      const normalizada = new Uint8Array(totalPixels);

      for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
        let val = luminancias[p]!;
        if (normalizar) {
          val = ((val - p2) * 255) / faixa;
        }
        val = (val - 128) * 1.15 + 128;
        if (val > 238) val = 255;
        if (val < 0) val = 0;
        normalizada[p] = Math.round(val);
      }

      processada = normalizada;
    }

    const alinhada = alinharCurvaturaPorFaixas(processada, targetW, targetH) ?? processada;

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const final = alinhada[p]!;
      data[i] = final;
      data[i + 1] = final;
      data[i + 2] = final;
      data[i + 3] = 255;
    }

    ctx.putImageData(imageData, PADDING, PADDING);
    return { canvas, liberar: liberarCanvas };
  } finally {
    carregada.liberar();
  }
}
