import { describe, expect, it, vi } from 'vitest';
import {
  BERGAMOT_CACHE_NAME,
  BERGAMOT_MODEL_BASE_URL,
  buscarAssetTraducaoComCache,
  obterParesModelo,
  obterUrlsParModelo
} from './translation.util';

describe('translation.util', () => {
  it('deve resolver pares diretos, com pivô via inglês e lista vazia quando origem igual ao destino', () => {
    const igual = obterParesModelo('pt', 'pt-BR');
    const diretoDeEn = obterParesModelo('en', 'pt-BR');
    const diretoParaEn = obterParesModelo('ja', 'en-US');
    const pivo = obterParesModelo('es', 'pt-BR');

    expect(igual).toEqual([]);
    expect(diretoDeEn).toEqual([{ from: 'en', to: 'pt' }]);
    expect(diretoParaEn).toEqual([{ from: 'ja', to: 'en' }]);
    expect(pivo).toEqual([
      { from: 'es', to: 'en' },
      { from: 'en', to: 'pt' }
    ]);
  });

  it('deve montar URLs dos arquivos do modelo Bergamot no Hugging Face', () => {
    const urls = obterUrlsParModelo({ from: 'en', to: 'pt' });

    expect(urls).toEqual({
      model: `${BERGAMOT_MODEL_BASE_URL}/en-pt/model.enpt.intgemm.alphas.bin`,
      shortlist: `${BERGAMOT_MODEL_BASE_URL}/en-pt/lex.50.50.enpt.s2t.bin`,
      vocab: `${BERGAMOT_MODEL_BASE_URL}/en-pt/vocab.enpt.spm`
    });
  });

  it('deve buscar assets de tradução com Cache API, stream de progresso e fallback seguro para erros', async () => {
    const bytesCache = new Uint8Array([1, 2, 3]).buffer;
    const bytesRede = new Uint8Array([4, 5, 6]).buffer;
    const matchSpy = vi.fn(async () => ({ arrayBuffer: async () => bytesCache }) as Response);
    const putSpy = vi.fn(async () => undefined);
    const cacheMock = { match: matchSpy, put: putSpy } as unknown as Cache;
    const cacheStorageMock = { open: vi.fn(async () => cacheMock) } as unknown as CacheStorage;
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytesRede
    })) as unknown as typeof fetch;

    const progressoCache = vi.fn();
    const hit = await buscarAssetTraducaoComCache(
      'https://example.com/model.bin',
      progressoCache,
      fetchMock,
      cacheStorageMock
    );

    matchSpy.mockResolvedValueOnce(undefined as unknown as Response);
    const progressoSemStream = vi.fn();
    const miss = await buscarAssetTraducaoComCache(
      'https://example.com/lex.bin',
      progressoSemStream,
      fetchMock,
      cacheStorageMock
    );

    matchSpy.mockResolvedValueOnce(undefined as unknown as Response);
    const progressoStream = vi.fn();
    const chunks = [new Uint8Array([10, 20]), new Uint8Array([30, 40])];
    let idx = 0;
    const fetchStream = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: (h: string) => (h === 'content-length' ? '4' : null) },
      body: {
        getReader: () => ({
          read: async () =>
            idx < chunks.length ? { done: false, value: chunks[idx++]! } : { done: true, value: undefined }
        })
      }
    })) as unknown as typeof fetch;
    putSpy.mockRejectedValueOnce(new Error('quota'));
    const viaStream = await buscarAssetTraducaoComCache(
      'https://example.com/vocab.spm',
      progressoStream,
      fetchStream,
      cacheStorageMock
    );

    const cacheQuebrado = { open: vi.fn(async () => { throw new Error('denied'); }) } as unknown as CacheStorage;
    const fetchSemContentLength = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      body: {
        getReader: () => {
          let leu = false;
          return {
            read: async () => {
              if (leu) return { done: true, value: undefined };
              leu = true;
              return { done: false, value: new Uint8Array([7]) };
            }
          };
        }
      }
    })) as unknown as typeof fetch;
    const progressoSemTotal = vi.fn();
    const semCache = await buscarAssetTraducaoComCache(
      'https://example.com/no-cache.bin',
      progressoSemTotal,
      fetchSemContentLength,
      cacheQuebrado
    );

    const semCacheStorage = await buscarAssetTraducaoComCache(
      'https://example.com/no-cb.bin',
      undefined,
      fetchMock,
      undefined
    );

    const fetchOriginal = globalThis.fetch;
    const cachesOriginal = globalThis.caches;
    globalThis.fetch = fetchMock;
    const semArgsOpcionais = await buscarAssetTraducaoComCache('https://example.com/default.bin');
    (globalThis as { caches?: CacheStorage }).caches = cacheStorageMock;
    const comCachesGlobal = await buscarAssetTraducaoComCache('https://example.com/default.bin');
    globalThis.fetch = fetchOriginal;
    (globalThis as { caches?: CacheStorage }).caches = cachesOriginal;

    const fetchErro = vi.fn(async () => ({ ok: false, status: 503 })) as unknown as typeof fetch;

    expect(cacheStorageMock.open).toHaveBeenCalledWith(BERGAMOT_CACHE_NAME);
    expect(hit).toBe(bytesCache);
    expect(progressoCache).toHaveBeenCalledWith(3, 3);
    expect(miss).toBe(bytesRede);
    expect(progressoSemStream).toHaveBeenCalledWith(3, 3);
    expect(new Uint8Array(viaStream)).toEqual(new Uint8Array([10, 20, 30, 40]));
    expect(progressoStream).toHaveBeenLastCalledWith(4, 4);
    expect(new Uint8Array(semCache)).toEqual(new Uint8Array([7]));
    expect(progressoSemTotal).toHaveBeenCalledWith(1, 0);
    expect(semCacheStorage).toBe(bytesRede);
    expect(semArgsOpcionais).toBe(bytesRede);
    expect(comCachesGlobal).toBe(bytesCache);
    await expect(
      buscarAssetTraducaoComCache('https://example.com/err.bin', undefined, fetchErro, undefined)
    ).rejects.toThrow('Falha ao baixar modelo de tradução (503).');
  });
});
