import { PreprocessedImage } from '../models/reading.model';

const PADDING = 20;
const MAX_DIM = 2400;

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
 * Pré-processa a imagem em canvas offscreen (upscale, margem branca,
 * inversão automática de modo escuro e contraste suave) antes do OCR.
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

    let soma = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const lum = Math.round(0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!);
      luminancias[p] = lum;
      soma += lum;
    }

    const modoEscuro = soma / totalPixels < 128;
    const hist = new Uint32Array(256);

    for (let p = 0; p < totalPixels; p += 1) {
      const lum = modoEscuro ? 255 - luminancias[p]! : luminancias[p]!;
      luminancias[p] = lum;
      hist[lum] = hist[lum]! + 1;
    }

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

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      let val = luminancias[p]!;
      if (normalizar) {
        val = ((val - p2) * 255) / faixa;
      }
      val = (val - 128) * 1.15 + 128;
      if (val > 238) val = 255;
      if (val < 0) val = 0;
      const final = Math.round(val);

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
