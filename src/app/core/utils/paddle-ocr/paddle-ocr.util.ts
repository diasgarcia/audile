import {
  OcrAssetFetcher,
  OcrAssetProgress,
  OcrTextBox,
  OnnxInferenceSession,
  OnnxRuntimeApi,
  OnnxRuntimeLoader
} from '../../models/reading.model';

export const PADDLE_MODEL_REVISION = '7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65';
const PADDLE_MODEL_BASE_URL = `https://huggingface.co/monkt/paddleocr-onnx/resolve/${PADDLE_MODEL_REVISION}`;
export const PADDLE_DET_MODEL_URL = `${PADDLE_MODEL_BASE_URL}/detection/v3/det.onnx`;
export const PADDLE_REC_MODEL_URL = `${PADDLE_MODEL_BASE_URL}/languages/latin/rec.onnx`;
export const PADDLE_DICT_URL = `${PADDLE_MODEL_BASE_URL}/languages/latin/dict.txt`;
export const PADDLE_ASSET_SHA256: Readonly<Record<string, string>> = {
  [PADDLE_DET_MODEL_URL]: 'ee40e80071ba3a320d4efda75f3e22047a7d049e9bf7bcaaf9daea23fc21b935',
  [PADDLE_REC_MODEL_URL]: '614ffc2d6d3902d360fad7f1b0dd455ee45e877069d14c4e51a99dc4ef144409',
  [PADDLE_DICT_URL]: '3c0a8a79b612653c25f765271714f71281e4e955962c153e272b7b8c1d2b13ff'
};
export const PADDLE_OCR_CACHE_NAME = 'audile-paddleocr-latin-v2';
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
const TAMANHOS_ESTIMADOS_OCR: readonly [number, number, number] = [2_429_873, 7_862_832, 1_634];

export interface Dimensoes {
  readonly largura: number;
  readonly altura: number;
}

export interface ImagemRgba {
  readonly dados: Uint8ClampedArray;
  readonly largura: number;
  readonly altura: number;
}

export interface RegiaoRecorte {
  readonly x: number;
  readonly y: number;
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

export interface ModuloOnnxRuntime {
  readonly env?: OnnxRuntimeApi['env'];
  readonly InferenceSession?: OnnxRuntimeApi['InferenceSession'];
  readonly Tensor?: OnnxRuntimeApi['Tensor'];
  readonly default?: OnnxRuntimeApi;
}

export interface MotorPaddleOcr {
  readonly ort: OnnxRuntimeApi;
  readonly detSession: OnnxInferenceSession;
  readonly recSession: OnnxInferenceSession;
  readonly dicionario: readonly string[];
}

export function resolverModuloOnnxRuntime(modulo: ModuloOnnxRuntime): OnnxRuntimeApi {
  if (
    modulo.env &&
    modulo.InferenceSession &&
    typeof modulo.InferenceSession.create === 'function' &&
    typeof modulo.Tensor === 'function'
  ) {
    return modulo as OnnxRuntimeApi;
  }
  if (
    modulo.default &&
    modulo.default.env &&
    modulo.default.InferenceSession &&
    typeof modulo.default.InferenceSession.create === 'function' &&
    typeof modulo.default.Tensor === 'function'
  ) {
    return modulo.default;
  }
  throw new Error('Não foi possível inicializar o motor de OCR.');
}

export async function importarOnnxRuntime(): Promise<OnnxRuntimeApi> {
  const modulo = (await import('onnxruntime-web/wasm')) as unknown as ModuloOnnxRuntime;
  const ort = resolverModuloOnnxRuntime(modulo);
  ort.env.wasm.wasmPaths = ORT_WASM_CDN_PATH;
  ort.env.wasm.numThreads = 1;
  return ort;
}

async function lerStreamComProgresso(
  body: ReadableStream<Uint8Array>,
  total: number,
  aoProgredir: OcrAssetProgress
): Promise<ArrayBuffer> {
  const reader = body.getReader();
  const partes: Uint8Array[] = [];
  let carregados = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    partes.push(value);
    carregados += value.byteLength;
    aoProgredir(carregados, total);
  }

  const combinado = new Uint8Array(carregados);
  let offset = 0;
  for (const parte of partes) {
    combinado.set(parte, offset);
    offset += parte.byteLength;
  }
  return combinado.buffer;
}

function obterSubtleCryptoPadrao(): SubtleCrypto | null {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  return cryptoApi && typeof cryptoApi.subtle?.digest === 'function' ? cryptoApi.subtle : null;
}

export async function calcularSha256Hex(
  buffer: ArrayBuffer,
  subtle: SubtleCrypto | null = obterSubtleCryptoPadrao()
): Promise<string | null> {
  if (!subtle) {
    return null;
  }
  const digest = await subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function validarIntegridadeAssetOcr(
  url: string,
  buffer: ArrayBuffer,
  subtle: SubtleCrypto | null
): Promise<void> {
  const esperado = PADDLE_ASSET_SHA256[url];
  if (!esperado) {
    return;
  }
  const obtido = await calcularSha256Hex(buffer, subtle);
  if (obtido !== null && obtido !== esperado) {
    throw new Error('Falha na verificação de integridade do modelo de OCR.');
  }
}

export async function buscarAssetOcrComCache(
  url: string,
  aoProgredir?: OcrAssetProgress,
  fetchFn: typeof fetch = fetch,
  cacheStorage: CacheStorage | null = typeof caches !== 'undefined' ? caches : null,
  subtle: SubtleCrypto | null = obterSubtleCryptoPadrao()
): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  if (cacheStorage) {
    try {
      cache = await cacheStorage.open(PADDLE_OCR_CACHE_NAME);
      const emCache = await cache.match(url);
      if (emCache) {
        const bufferCache = await emCache.arrayBuffer();
        aoProgredir?.(bufferCache.byteLength, bufferCache.byteLength);
        return bufferCache;
      }
    } catch {
      cache = null;
    }
  }

  const resposta = await fetchFn(url);
  if (!resposta.ok) {
    throw new Error(`Não foi possível baixar o modelo de OCR (HTTP ${resposta.status}).`);
  }

  const respostaParaCache = cache ? resposta.clone() : null;
  const total = Number(resposta.headers?.get('content-length') ?? 0);
  const usaStream = Boolean(
    aoProgredir && total > 0 && resposta.body && typeof resposta.body.getReader === 'function'
  );
  const buffer = usaStream
    ? await lerStreamComProgresso(resposta.body!, total, aoProgredir!)
    : await resposta.arrayBuffer();

  await validarIntegridadeAssetOcr(url, buffer, subtle);

  if (!usaStream) {
    aoProgredir?.(buffer.byteLength, buffer.byteLength);
  }

  if (respostaParaCache) {
    try {
      await cache!.put(url, respostaParaCache);
    } catch {
      // Continua mesmo se o navegador negar persistência em cache.
    }
  }

  return buffer;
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
 * Recorta e redimensiona uma região RGBA usando interpolação bilinear pura,
 * sem depender de DOM/Canvas (compatível com Web Worker).
 */
export function redimensionarRgba(
  origem: ImagemRgba,
  recorte: RegiaoRecorte,
  destino: Dimensoes
): Uint8ClampedArray {
  const { dados, largura: origW, altura: origH } = origem;
  const { x: sx, y: sy, largura: sw, altura: sh } = recorte;
  const { largura: dw, altura: dh } = destino;
  const saida = new Uint8ClampedArray(dw * dh * 4);
  const maxX = origW - 1;
  const maxY = origH - 1;

  for (let y = 0; y < dh; y += 1) {
    const srcY = sy + ((y + 0.5) * sh) / dh - 0.5;
    const y0 = Math.max(0, Math.min(maxY, Math.floor(srcY)));
    const y1 = Math.min(maxY, y0 + 1);
    const fy = Math.max(0, Math.min(1, srcY - y0));

    for (let x = 0; x < dw; x += 1) {
      const srcX = sx + ((x + 0.5) * sw) / dw - 0.5;
      const x0 = Math.max(0, Math.min(maxX, Math.floor(srcX)));
      const x1 = Math.min(maxX, x0 + 1);
      const fx = Math.max(0, Math.min(1, srcX - x0));

      const i00 = (y0 * origW + x0) * 4;
      const i10 = (y0 * origW + x1) * 4;
      const i01 = (y1 * origW + x0) * 4;
      const i11 = (y1 * origW + x1) * 4;
      const out = (y * dw + x) * 4;

      for (let c = 0; c < 3; c += 1) {
        const topo = dados[i00 + c]! * (1 - fx) + dados[i10 + c]! * fx;
        const base = dados[i01 + c]! * (1 - fx) + dados[i11 + c]! * fx;
        saida[out + c] = Math.round(topo * (1 - fy) + base * fy);
      }
      saida[out + 3] = 255;
    }
  }

  return saida;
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
 * Baixa (com cache) e inicializa as sessões ONNX de detecção e reconhecimento do PaddleOCR.
 */
export async function criarMotorPaddleOcr(
  carregarOrt: OnnxRuntimeLoader,
  buscarAsset: OcrAssetFetcher,
  aoProgredir?: (mensagem: string) => void
): Promise<MotorPaddleOcr> {
  aoProgredir?.('Baixando OCR… 0%');
  const carregados = [0, 0, 0];
  const totais = [...TAMANHOS_ESTIMADOS_OCR];
  const atualizarProgressoCarga = (indice: number, bytes: number, total: number): void => {
    carregados[indice] = bytes;
    totais[indice] = total;
    const somaTotal = totais[0]! + totais[1]! + totais[2]!;
    const somaCarregados = carregados[0]! + carregados[1]! + carregados[2]!;
    const pct = Math.min(100, Math.round((somaCarregados / somaTotal) * 100));
    aoProgredir?.(`Baixando OCR… ${pct}%`);
  };

  const [ort, detBuffer, recBuffer, dictBuffer] = await Promise.all([
    carregarOrt(),
    buscarAsset(PADDLE_DET_MODEL_URL, (b, t) => atualizarProgressoCarga(0, b, t)),
    buscarAsset(PADDLE_REC_MODEL_URL, (b, t) => atualizarProgressoCarga(1, b, t)),
    buscarAsset(PADDLE_DICT_URL, (b, t) => atualizarProgressoCarga(2, b, t))
  ]);

  aoProgredir?.('Inicializando OCR…');
  const [detSession, recSession] = await Promise.all([
    ort.InferenceSession.create(detBuffer, { executionProviders: ['wasm'] }),
    ort.InferenceSession.create(recBuffer, { executionProviders: ['wasm'] })
  ]);
  const dictTexto = new TextDecoder('utf-8').decode(dictBuffer);
  const dicionario = parsearDicionarioPaddle(dictTexto);

  return { ort, detSession, recSession, dicionario };
}

/**
 * Executa o pipeline completo (DBNet + PP-OCRv5 latin) sobre pixels RGBA,
 * sem dependência de DOM.
 */
export async function reconhecerRgbaComPaddle(
  motor: MotorPaddleOcr,
  rgba: Uint8ClampedArray,
  largura: number,
  altura: number,
  aoProgredir?: (mensagem: string) => void
): Promise<string> {
  aoProgredir?.('Detectando texto…');

  const imagem: ImagemRgba = { dados: rgba, largura, altura };
  const { largura: detW, altura: detH } = calcularDimensoesDet(largura, altura);
  const pixelsDet = redimensionarRgba(
    imagem,
    { x: 0, y: 0, largura, altura },
    { largura: detW, altura: detH }
  );
  const tensorDet = new motor.ort.Tensor(
    'float32',
    criarTensorDet(pixelsDet, detW, detH),
    [1, 3, detH, detW]
  );
  const detInputName = motor.detSession.inputNames[0]!;
  const detOutputName = motor.detSession.outputNames[0]!;
  const detSaida = await motor.detSession.run({ [detInputName]: tensorDet });
  const probMap = detSaida[detOutputName]!.data;

  const caixas = extrairCaixasTexto(probMap, detW, detH, largura, altura);
  const linhasCaixas = ordenarCaixasLeitura(caixas);
  if (linhasCaixas.length === 0) {
    return '';
  }

  const totalCaixas = caixas.length;
  let processadas = 0;
  const linhasReconhecidas: LinhaReconhecida[] = [];
  const recInputName = motor.recSession.inputNames[0]!;
  const recOutputName = motor.recSession.outputNames[0]!;

  for (const linha of linhasCaixas) {
    const trechos: string[] = [];
    let y0Linha = linha[0]!.y0;
    let y1Linha = linha[0]!.y1;

    for (const caixa of linha) {
      y0Linha = Math.min(y0Linha, caixa.y0);
      y1Linha = Math.max(y1Linha, caixa.y1);

      const sw = Math.max(1, caixa.x1 - caixa.x0);
      const sh = Math.max(1, caixa.y1 - caixa.y0);
      const recW = Math.max(
        REC_IMG_HEIGHT,
        Math.min(REC_MAX_WIDTH, Math.round(sw * (REC_IMG_HEIGHT / sh)))
      );

      const pixelsRec = redimensionarRgba(
        imagem,
        { x: caixa.x0, y: caixa.y0, largura: sw, altura: sh },
        { largura: recW, altura: REC_IMG_HEIGHT }
      );
      const tensorRec = new motor.ort.Tensor(
        'float32',
        criarTensorRec(pixelsRec, recW, REC_IMG_HEIGHT),
        [1, 3, REC_IMG_HEIGHT, recW]
      );
      const recSaida = await motor.recSession.run({ [recInputName]: tensorRec });
      const output = recSaida[recOutputName]!;
      const seqLen = output.dims[1]!;
      const numClasses = output.dims[2]!;
      const { texto, confianca } = decodificarCtc(
        output.data,
        seqLen,
        numClasses,
        motor.dicionario
      );

      if (texto && confianca >= REC_MIN_CONFIDENCE) {
        trechos.push(texto);
      }

      processadas += 1;
      const pct = Math.round((processadas / totalCaixas) * 100);
      aoProgredir?.(`Lendo imagem… ${pct}%`);
    }

    if (trechos.length > 0) {
      linhasReconhecidas.push({
        texto: trechos.join(' '),
        y0: y0Linha,
        y1: y1Linha
      });
    }
  }

  return montarTextoDeLinhas(linhasReconhecidas);
}

/**
 * Libera as sessões ONNX de forma segura, ignorando erros caso já tenham sido liberadas.
 */
export async function encerrarMotorPaddleOcr(motor: MotorPaddleOcr): Promise<void> {
  await Promise.all([
    motor.detSession.release().catch(() => undefined),
    motor.recSession.release().catch(() => undefined)
  ]);
}
