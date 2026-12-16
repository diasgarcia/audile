import { describe, expect, it, vi } from 'vitest';
import {
  consumirCompartilhamentoPendente,
  limparParametroCompartilhamento,
  SHARE_TARGET_CACHE_NAME
} from './share-target.util';

describe('share-target.util', () => {
  describe('limparParametroCompartilhamento', () => {
    it('deve retornar false quando não houver parâmetro shared=1 na URL', () => {
      const semLocation = {} as Window;
      const semQuery = { location: { search: '', pathname: '/', hash: '' } } as unknown as Window;
      const outroParam = {
        location: { search: '?foo=bar', pathname: '/', hash: '' }
      } as unknown as Window;

      const r1 = limparParametroCompartilhamento(semLocation);
      const r2 = limparParametroCompartilhamento(semQuery);
      const r3 = limparParametroCompartilhamento(outroParam);

      expect([r1, r2, r3]).toEqual([false, false, false]);
    });

    it('deve remover apenas shared=1 preservando outros parâmetros e hash', () => {
      const replaceState = vi.fn();
      const winSomenteShared = {
        location: { search: '?shared=1', pathname: '/audile/', hash: '' },
        history: { replaceState }
      } as unknown as Window;
      const winComOutros = {
        location: { search: '?shared=1&tema=claro', pathname: '/audile/', hash: '#topo' },
        history: { replaceState }
      } as unknown as Window;

      const limpouUnico = limparParametroCompartilhamento(winSomenteShared);
      const limpouComOutros = limparParametroCompartilhamento(winComOutros);

      expect(limpouUnico).toBe(true);
      expect(limpouComOutros).toBe(true);
      expect(replaceState).toHaveBeenNthCalledWith(1, null, '', '/audile/');
      expect(replaceState).toHaveBeenNthCalledWith(2, null, '', '/audile/?tema=claro#topo');
    });
  });

  describe('consumirCompartilhamentoPendente', () => {
    it('deve retornar null quando Cache API não estiver disponível', async () => {
      const resultado = await consumirCompartilhamentoPendente(null);

      expect(resultado).toBeNull();
    });

    it('deve reconstruir arquivos e texto do cache temporário e apagar o cache ao final', async () => {
      const baseUri = 'https://diasgarcia.github.io/audile/';
      const metaChave = 'https://diasgarcia.github.io/audile/__shared__/meta.json';
      const arquivoChave1 = 'https://diasgarcia.github.io/audile/__shared__/file-0';
      const arquivoChave2 = 'https://diasgarcia.github.io/audile/__shared__/file-1';
      const arquivoAusente = 'https://diasgarcia.github.io/audile/__shared__/file-2';
      const blobImg = new Blob(['img'], { type: 'image/png' });
      const blobSemTipo = new Blob(['txt'], { type: 'text/plain' });
      const mapa = new Map<string, Response>([
        [
          metaChave,
          {
            json: async () => ({
              texto: 'Texto compartilhado',
              arquivos: [
                { chave: arquivoChave1, nome: 'foto.png', tipo: 'image/png' },
                { chave: arquivoChave2, nome: 'nota.txt', tipo: '' },
                { chave: arquivoAusente, nome: 'sumiu.png', tipo: 'image/png' }
              ]
            })
          } as Response
        ],
        [arquivoChave1, { blob: async () => blobImg } as Response],
        [arquivoChave2, { blob: async () => blobSemTipo } as Response]
      ]);
      const deleteSpy = vi.fn(async () => true);
      const cacheStorageMock = {
        open: vi.fn(async () => ({ match: vi.fn(async (key: string) => mapa.get(key)) })),
        delete: deleteSpy
      } as unknown as CacheStorage;

      const dados = await consumirCompartilhamentoPendente(cacheStorageMock, baseUri);

      expect(cacheStorageMock.open).toHaveBeenCalledWith(SHARE_TARGET_CACHE_NAME);
      expect(deleteSpy).toHaveBeenCalledWith(SHARE_TARGET_CACHE_NAME);
      expect(dados?.texto).toBe('Texto compartilhado');
      expect(dados?.arquivos.map((f) => [f.name, f.type])).toEqual([
        ['foto.png', 'image/png'],
        ['nota.txt', 'text/plain']
      ]);
    });

    it('deve tratar metadados ausentes, campos omitidos e erros no cache sem lançar exceção', async () => {
      const cachesOriginal = (globalThis as { caches?: CacheStorage }).caches;
      const cacheSemMeta = {
        open: vi.fn(async () => ({ match: vi.fn(async () => undefined) })),
        delete: vi.fn(async () => true)
      } as unknown as CacheStorage;
      const cacheMetaMinima = {
        open: vi.fn(async () => ({
          match: vi.fn(async () => ({ json: async () => ({}) }) as Response)
        })),
        delete: vi.fn(async () => {
          throw new Error('Falha ao limpar');
        })
      } as unknown as CacheStorage;
      const cacheComErro = {
        open: vi.fn(async () => {
          throw new Error('Indisponível');
        }),
        delete: vi.fn(async () => true)
      } as unknown as CacheStorage;
      (globalThis as { caches?: CacheStorage }).caches = cacheSemMeta;

      try {
        const semMetaGlobal = await consumirCompartilhamentoPendente();
        const metaMinima = await consumirCompartilhamentoPendente(cacheMetaMinima);
        const comErro = await consumirCompartilhamentoPendente(cacheComErro);

        expect(semMetaGlobal).toBeNull();
        expect(metaMinima).toEqual({ texto: '', arquivos: [] });
        expect(comErro).toBeNull();
      } finally {
        (globalThis as { caches?: CacheStorage }).caches = cachesOriginal;
      }
    });
  });
});
