import { SharedContent } from '../../models/reading.model';

export const SHARE_TARGET_CACHE_NAME = 'audile-share-target';
export const SHARE_TARGET_QUERY_PARAM = 'shared';

interface ArquivoCompartilhadoMeta {
  readonly chave: string;
  readonly nome: string;
  readonly tipo?: string;
}

interface CompartilhamentoMeta {
  readonly texto?: string;
  readonly arquivos?: readonly ArquivoCompartilhadoMeta[];
}

/**
 * Verifica se a URL atual contém `?shared=1` e remove o parâmetro via `history.replaceState`
 * para evitar reimportação ao recarregar a página.
 */
export function limparParametroCompartilhamento(win: Window): boolean {
  const search = win.location?.search;
  if (!search) {
    return false;
  }

  const params = new URLSearchParams(search);
  if (params.get(SHARE_TARGET_QUERY_PARAM) !== '1') {
    return false;
  }

  params.delete(SHARE_TARGET_QUERY_PARAM);
  const restante = params.toString();
  const destino = `${win.location.pathname}${restante ? `?${restante}` : ''}${win.location.hash}`;
  win.history?.replaceState(null, '', destino);
  return true;
}

/**
 * Lê e remove da Cache API os arquivos ou texto temporariamente armazenados pelo Service Worker
 * ao receber um compartilhamento do sistema operacional via Web Share Target API.
 */
export async function consumirCompartilhamentoPendente(
  cacheStorage: CacheStorage | null = typeof caches !== 'undefined' ? caches : null,
  baseUri: string = document.baseURI
): Promise<SharedContent | null> {
  if (!cacheStorage) {
    return null;
  }

  try {
    const cache = await cacheStorage.open(SHARE_TARGET_CACHE_NAME);
    const metaChave = new URL('./__shared__/meta.json', baseUri).href;
    const metaResposta = await cache.match(metaChave);
    if (!metaResposta) {
      return null;
    }

    const meta = (await metaResposta.json()) as CompartilhamentoMeta;
    const arquivos: File[] = [];

    for (const item of meta.arquivos ?? []) {
      const respostaArquivo = await cache.match(item.chave);
      if (respostaArquivo) {
        const blob = await respostaArquivo.blob();
        arquivos.push(new File([blob], item.nome, { type: item.tipo || blob.type }));
      }
    }

    return {
      texto: typeof meta.texto === 'string' ? meta.texto : '',
      arquivos
    };
  } catch {
    return null;
  } finally {
    try {
      await cacheStorage.delete(SHARE_TARGET_CACHE_NAME);
    } catch {
      // Ignora erro ao limpar cache temporário.
    }
  }
}
