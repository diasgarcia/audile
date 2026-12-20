import { OcrAssetProgress, ReadingLanguageCode } from '../../models/reading.model';

export const BERGAMOT_MODEL_REVISION = '6f6acd72c26975a06a8e61b72d1fbacbd184c23f';
export const BERGAMOT_MODEL_BASE_URL = `https://huggingface.co/midudev/firefox-translations/resolve/${BERGAMOT_MODEL_REVISION}`;
export const BERGAMOT_CACHE_NAME = 'audile-bergamot-v1';

export interface ParModeloTraducao {
  readonly from: string;
  readonly to: string;
}

/**
 * Resolve a sequência de modelos Bergamot necessários (direto ou com pivô via inglês).
 */
export function obterParesModelo(
  origem: string,
  destino: ReadingLanguageCode
): readonly ParModeloTraducao[] {
  const destinoCurto = destino.split('-')[0]!;
  if (origem === destinoCurto) {
    return [];
  }
  if (origem === 'en' || destinoCurto === 'en') {
    return [{ from: origem, to: destinoCurto }];
  }
  return [
    { from: origem, to: 'en' },
    { from: 'en', to: destinoCurto }
  ];
}

export function obterUrlsParModelo(par: ParModeloTraducao): {
  readonly model: string;
  readonly shortlist: string;
  readonly vocab: string;
} {
  const codigo = `${par.from}${par.to}`;
  const base = `${BERGAMOT_MODEL_BASE_URL}/${par.from}-${par.to}`;
  return {
    model: `${base}/model.${codigo}.intgemm.alphas.bin`,
    shortlist: `${base}/lex.50.50.${codigo}.s2t.bin`,
    vocab: `${base}/vocab.${codigo}.spm`
  };
}

async function lerRespostaComProgresso(
  resposta: Response,
  aoProgredir?: OcrAssetProgress
): Promise<ArrayBuffer> {
  if (!aoProgredir || !resposta.body) {
    const buffer = await resposta.arrayBuffer();
    aoProgredir?.(buffer.byteLength, buffer.byteLength);
    return buffer;
  }

  const total = Number(resposta.headers.get('content-length')) || 0;
  const leitor = resposta.body.getReader();
  const pedacos: Uint8Array[] = [];
  let carregados = 0;

  while (true) {
    const { done, value } = await leitor.read();
    if (done) break;
    pedacos.push(value);
    carregados += value.byteLength;
    aoProgredir(carregados, total);
  }

  const combinado = new Uint8Array(carregados);
  let offset = 0;
  for (const pedaco of pedacos) {
    combinado.set(pedaco, offset);
    offset += pedaco.byteLength;
  }
  return combinado.buffer;
}

async function abrirCacheTraducao(cacheStorage?: CacheStorage): Promise<Cache | null> {
  if (!cacheStorage) return null;
  try {
    return await cacheStorage.open(BERGAMOT_CACHE_NAME);
  } catch {
    return null;
  }
}

export async function buscarAssetTraducaoComCache(
  url: string,
  aoProgredir?: OcrAssetProgress,
  fetchFn: typeof fetch = fetch,
  cacheStorage: CacheStorage | undefined = typeof caches === 'undefined' ? undefined : caches
): Promise<ArrayBuffer> {
  const cache = await abrirCacheTraducao(cacheStorage);
  const emCache = cache ? await cache.match(url) : undefined;
  if (emCache) {
    const buffer = await emCache.arrayBuffer();
    aoProgredir?.(buffer.byteLength, buffer.byteLength);
    return buffer;
  }

  const resposta = await fetchFn(url);
  if (!resposta.ok) {
    throw new Error(`Falha ao baixar modelo de tradução (${resposta.status}).`);
  }

  const buffer = await lerRespostaComProgresso(resposta, aoProgredir);
  if (cache) {
    await cache.put(url, new Response(buffer.slice(0))).catch(() => undefined);
  }
  return buffer;
}
