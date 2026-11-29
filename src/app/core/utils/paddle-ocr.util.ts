import { OcrTextBox } from '../models/reading.model';

export const PADDLE_DET_MODEL_URL =
  'https://huggingface.co/monkt/paddleocr-onnx/resolve/main/detection/v3/det.onnx';
export const PADDLE_REC_MODEL_URL =
  'https://huggingface.co/monkt/paddleocr-onnx/resolve/main/languages/latin/rec.onnx';
export const PADDLE_DICT_URL =
  'https://huggingface.co/monkt/paddleocr-onnx/resolve/main/languages/latin/dict.txt';
export const PADDLE_OCR_CACHE_NAME = 'audile-paddleocr-latin-v1';
export const ORT_WASM_CDN_PATH = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

export const DET_MAX_SIDE = 960;
export const DET_BINARIZE_THRESH = 0.3;
export const DET_BOX_THRESH = 0.5;
export const DET_UNCLIP_RATIO = 1.5;

export const REC_IMG_HEIGHT = 48;
export const REC_MAX_WIDTH = 1280;
export const REC_MIN_CONFIDENCE = 0.5;

const DET_MEAN_B = 0.485;
const DET_MEAN_G = 0.456;
const DET_MEAN_R = 0.406;
const DET_STD_B = 0.229;
const DET_STD_G = 0.224;
const DET_STD_R = 0.225;

export interface Dimensoes {
  readonly largura: number;
  readonly altura: number;
}

export interface LinhaReconhecida {
  readonly texto: string;
  readonly y0: number;
  readonly y1: number;
}

export interface ResultadoCtc {
  readonly texto: string;
  readonly confianca: number;
}

/**
 * Converte o conteúdo do `dict.txt` do PaddleOCR em tabela CTC:
 * índice 0 = blank, índices 1..N = caracteres do dicionário, índice N+1 = espaço.
 */
export function parsearDicionarioPaddle(conteudo: string): string[] {
  const linhas = conteudo
    .split(/\r?\n/)
    .filter((linha) => linha.length > 0);
  return ['', ...linhas, ' '];
}

/**
 * Calcula dimensões múltiplas de 32 para o modelo DBNet de detecção,
 * limitando o maior lado a `maxSide`.
 */
export function calcularDimensoesDet(
  largura: number,
  altura: number,
  maxSide = DET_MAX_SIDE
): Dimensoes {
  const maiorLado = Math.max(largura, altura);
  const escala = maiorLado > maxSide ? maxSide / maiorLado : 1;
  const w = Math.max(32, Math.round((largura * escala) / 32) * 32);
  const h = Math.max(32, Math.round((altura * escala) / 32) * 32);
  return { largura: w, altura: h };
}

/**
 * Converte pixels RGBA em tensor float32 CHW (ordem BGR) com normalização ImageNet
 * esperada pelo detector DBNet do PaddleOCR.
 */
export function criarTensorDet(
  rgba: Uint8ClampedArray,
  largura: number,
  altura: number
): Float32Array {
  const totalPixels = largura * altura;
  const tensor = new Float32Array(3 * totalPixels);

  for (let i = 0; i < totalPixels; i += 1) {
    const base = i * 4;
    const r = rgba[base]! / 255;
    const g = rgba[base + 1]! / 255;
    const b = rgba[base + 2]! / 255;

    tensor[i] = (b - DET_MEAN_B) / DET_STD_B;
    tensor[totalPixels + i] = (g - DET_MEAN_G) / DET_STD_G;
    tensor[2 * totalPixels + i] = (r - DET_MEAN_R) / DET_STD_R;
  }

  return tensor;
}

/**
 * Converte pixels RGBA de um recorte de linha em tensor float32 CHW (ordem BGR)
 * normalizado em [-1, 1] para o reconhecedor PP-OCRv5.
 */
export function criarTensorRec(
  rgba: Uint8ClampedArray,
  largura: number,
  altura: number
): Float32Array {
  const totalPixels = largura * altura;
  const tensor = new Float32Array(3 * totalPixels);

  for (let i = 0; i < totalPixels; i += 1) {
    const base = i * 4;
    const r = rgba[base]! / 255;
    const g = rgba[base + 1]! / 255;
    const b = rgba[base + 2]! / 255;

    tensor[i] = (b - 0.5) / 0.5;
    tensor[totalPixels + i] = (g - 0.5) / 0.5;
    tensor[2 * totalPixels + i] = (r - 0.5) / 0.5;
  }

  return tensor;
}

/**
 * Extrai caixas delimitadoras de texto do mapa de probabilidade DBNet usando
 * componentes conexos (4-vizinhos) e expansão unclip proporcional à geometria da caixa.
 */
export function extrairCaixasTexto(
  probMap: Float32Array,
  detW: number,
  detH: number,
  origW: number,
  origH: number
): OcrTextBox[] {
  const total = detW * detH;
  const visitado = new Uint8Array(total);
  const pilha = new Int32Array(total);
  const caixas: OcrTextBox[] = [];
  const scaleX = origW / detW;
  const scaleY = origH / detH;

  for (let idx = 0; idx < total; idx += 1) {
    if (visitado[idx] === 1 || probMap[idx]! < DET_BINARIZE_THRESH) {
      continue;
    }

    let topo = 0;
    pilha[topo++] = idx;
    visitado[idx] = 1;

    let minX = detW;
    let maxX = 0;
    let minY = detH;
    let maxY = 0;
    let cont = 0;
    let somaProb = 0;

    while (topo > 0) {
      const atual = pilha[--topo]!;
      const y = Math.floor(atual / detW);
      const x = atual - y * detW;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      cont += 1;
      somaProb += probMap[atual]!;

      if (x > 0) {
        const esq = atual - 1;
        if (visitado[esq] === 0 && probMap[esq]! >= DET_BINARIZE_THRESH) {
          visitado[esq] = 1;
          pilha[topo++] = esq;
        }
      }
      if (x + 1 < detW) {
        const dir = atual + 1;
        if (visitado[dir] === 0 && probMap[dir]! >= DET_BINARIZE_THRESH) {
          visitado[dir] = 1;
          pilha[topo++] = dir;
        }
      }
      if (y > 0) {
        const cima = atual - detW;
        if (visitado[cima] === 0 && probMap[cima]! >= DET_BINARIZE_THRESH) {
          visitado[cima] = 1;
          pilha[topo++] = cima;
        }
      }
      if (y + 1 < detH) {
        const baixo = atual + detW;
        if (visitado[baixo] === 0 && probMap[baixo]! >= DET_BINARIZE_THRESH) {
          visitado[baixo] = 1;
          pilha[topo++] = baixo;
        }
      }
    }

    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    const score = somaProb / cont;

    if (cont < 6 || boxW < 3 || boxH < 3 || score < DET_BOX_THRESH) {
      continue;
    }

    const distancia = (boxW * boxH * DET_UNCLIP_RATIO) / (2 * (boxW + boxH));
    const x0 = Math.max(0, Math.floor((minX - distancia) * scaleX));
    const y0 = Math.max(0, Math.floor((minY - distancia) * scaleY));
    const x1 = Math.min(origW, Math.ceil((maxX + 1 + distancia) * scaleX));
    const y1 = Math.min(origH, Math.ceil((maxY + 1 + distancia) * scaleY));

    caixas.push({ x0, y0, x1, y1, score });
  }

  return caixas;
}

/**
 * Agrupa caixas em linhas visuais em ordem natural de leitura (topo -> base, esquerda -> direita).
 */
export function ordenarCaixasLeitura(caixas: readonly OcrTextBox[]): OcrTextBox[][] {
  if (caixas.length === 0) {
    return [];
  }

  const ordenadas = [...caixas].sort((a, b) => {
    const cyA = (a.y0 + a.y1) / 2;
    const cyB = (b.y0 + b.y1) / 2;
    return cyA - cyB;
  });

  const linhas: { caixas: OcrTextBox[]; centroY: number; alturaMedia: number }[] = [];

  for (const caixa of ordenadas) {
    const cy = (caixa.y0 + caixa.y1) / 2;
    const altura = caixa.y1 - caixa.y0;
    const ultima = linhas[linhas.length - 1];

    if (ultima && Math.abs(cy - ultima.centroY) <= Math.min(altura, ultima.alturaMedia) * 0.5) {
      const n = ultima.caixas.length;
      ultima.caixas.push(caixa);
      ultima.centroY = (ultima.centroY * n + cy) / (n + 1);
      ultima.alturaMedia = (ultima.alturaMedia * n + altura) / (n + 1);
    } else {
      linhas.push({ caixas: [caixa], centroY: cy, alturaMedia: altura });
    }
  }

  return linhas.map((linha) => linha.caixas.sort((a, b) => a.x0 - b.x0));
}

/**
 * Decodifica a saída CTC `[1, seqLen, numClasses]` colapsando repetições consecutivas
 * e ignorando o token blank (índice 0).
 */
export function decodificarCtc(
  dados: Float32Array,
  seqLen: number,
  numClasses: number,
  dicionario: readonly string[]
): ResultadoCtc {
  let texto = '';
  let ultimoIndice = -1;
  let somaProb = 0;
  let contChars = 0;

  for (let t = 0; t < seqLen; t += 1) {
    const offset = t * numClasses;
    let melhorIdx = 0;
    let melhorProb = dados[offset]!;

    for (let c = 1; c < numClasses; c += 1) {
      const prob = dados[offset + c]!;
      if (prob > melhorProb) {
        melhorProb = prob;
        melhorIdx = c;
      }
    }

    if (melhorIdx !== 0 && melhorIdx !== ultimoIndice) {
      const caractere = dicionario[melhorIdx];
      if (caractere) {
        texto += caractere;
        somaProb += melhorProb;
        contChars += 1;
      }
    }

    ultimoIndice = melhorIdx;
  }

  return {
    texto: texto.trim(),
    confianca: contChars > 0 ? somaProb / contChars : 0
  };
}

/**
 * Monta o texto final a partir das linhas reconhecidas, preservando quebras de parágrafo
 * quando há espaçamento vertical expressivo entre linhas consecutivas.
 */
export function montarTextoDeLinhas(linhas: readonly LinhaReconhecida[]): string {
  const validas = linhas.filter((linha) => linha.texto.length > 0);
  if (validas.length === 0) {
    return '';
  }

  let resultado = validas[0]!.texto;

  for (let i = 1; i < validas.length; i += 1) {
    const anterior = validas[i - 1]!;
    const atual = validas[i]!;
    const alturaRef = Math.max(anterior.y1 - anterior.y0, atual.y1 - atual.y0);
    const gap = atual.y0 - anterior.y1;
    const separador = gap > alturaRef * 0.8 ? '\n\n' : '\n';
    resultado += `${separador}${atual.texto}`;
  }

  return resultado;
}

/**
 * Recorta e redimensiona uma região do canvas de origem para `(dw, dh)` e devolve os pixels RGBA,
 * liberando imediatamente o canvas temporário.
 */
export function extrairPixelsRedimensionados(
  origem: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
  doc: Document
): Uint8ClampedArray {
  const temp = doc.createElement('canvas');
  temp.width = dw;
  temp.height = dh;

  try {
    const ctx = temp.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Contexto 2D indisponível para OCR.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dw, dh);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(origem, sx, sy, sw, sh, 0, 0, dw, dh);

    return ctx.getImageData(0, 0, dw, dh).data;
  } finally {
    temp.width = 0;
    temp.height = 0;
  }
}
