import { describe, expect, it, vi } from 'vitest';
import {
  compartilharConteudo,
  criarLinkCompartilhavel,
  decodificarPayloadCompartilhado,
  extrairPayloadHashCompartilhado,
  MAX_SHARE_URL_LENGTH,
  SHARE_HASH_PREFIX,
  SHARE_TXT_FILENAME
} from './share-link.util';

function criarTextoIncompressivel(tamanho: number): string {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*()-_=+';
  let estado = 123456789;
  let texto = '';
  for (let i = 0; i < tamanho; i += 1) {
    estado = (estado * 1664525 + 1013904223) >>> 0;
    texto += alfabeto[estado % alfabeto.length]!;
  }
  return texto;
}

describe('share-link.util', () => {
  it('deve comprimir texto em link #t= dentro do limite seguro e decodificar de volta com fidelidade', async () => {
    const original = 'Canta, ó Musa, a ira funesta de Aquiles — com acentuação e parágrafos.\n\nFim.';
    const urlBase = 'https://diasgarcia.github.io/audile/?x=1#antigo';

    const link = await criarLinkCompartilhavel(original, urlBase);
    const payload = link!.slice(link!.indexOf(SHARE_HASH_PREFIX) + SHARE_HASH_PREFIX.length);
    const decodificado = await decodificarPayloadCompartilhado(payload);

    expect(link).not.toBeNull();
    expect(link!.startsWith('https://diasgarcia.github.io/audile/#t=')).toBe(true);
    expect(link!.length).toBeLessThanOrEqual(MAX_SHARE_URL_LENGTH);
    expect(decodificado).toBe(original);
  });

  it('deve retornar null quando o link exceder 2000 caracteres ou quando payload for inválido', async () => {
    const textoLongo = criarTextoIncompressivel(3200);

    const linkLongo = await criarLinkCompartilhavel(textoLongo, 'https://diasgarcia.github.io/audile/');
    const invalido = await decodificarPayloadCompartilhado('%%%nao-e-base64%%%');

    expect(linkLongo).toBeNull();
    expect(invalido).toBeNull();
  });

  it('deve retornar null quando CompressionStream ou DecompressionStream não existirem', async () => {
    const compressionOriginal = globalThis.CompressionStream;
    const decompressionOriginal = globalThis.DecompressionStream;
    (globalThis as { CompressionStream?: typeof CompressionStream }).CompressionStream = undefined;
    (globalThis as { DecompressionStream?: typeof DecompressionStream }).DecompressionStream =
      undefined;

    try {
      const link = await criarLinkCompartilhavel('Olá', 'https://diasgarcia.github.io/audile/');
      const decodificado = await decodificarPayloadCompartilhado('abc');

      expect(link).toBeNull();
      expect(decodificado).toBeNull();
    } finally {
      (globalThis as { CompressionStream?: typeof CompressionStream }).CompressionStream =
        compressionOriginal;
      (globalThis as { DecompressionStream?: typeof DecompressionStream }).DecompressionStream =
        decompressionOriginal;
    }
  });

  it('deve extrair payload de #t= limpando o hash e ignorar hashes vazios ou de outros formatos', () => {
    const replaceState = vi.fn();
    const semLocation = {} as Window;
    const outroHash = {
      location: { hash: '#secao', pathname: '/audile/', search: '' },
      history: { replaceState }
    } as unknown as Window;
    const hashVazio = {
      location: { hash: '#t=   ', pathname: '/audile/', search: '' },
      history: { replaceState }
    } as unknown as Window;
    const hashValido = {
      location: { hash: '#t=abc123', pathname: '/audile/', search: '?a=1' },
      history: { replaceState }
    } as unknown as Window;

    const r1 = extrairPayloadHashCompartilhado(semLocation);
    const r2 = extrairPayloadHashCompartilhado(outroHash);
    const r3 = extrairPayloadHashCompartilhado(hashVazio);
    const r4 = extrairPayloadHashCompartilhado(hashValido);

    expect([r1, r2, r3, r4]).toEqual([null, null, null, 'abc123']);
    expect(replaceState).toHaveBeenNthCalledWith(1, null, '', '/audile/');
    expect(replaceState).toHaveBeenNthCalledWith(2, null, '', '/audile/?a=1');
  });

  it('deve compartilhar link via Web Share API, tratar cancelamento e fazer fallback para clipboard', async () => {
    const shareOk = vi.fn(async () => undefined);
    const shareAbort = vi.fn(async () => {
      throw new DOMException('Cancelado', 'AbortError');
    });
    const shareErro = vi.fn(async () => {
      throw new Error('Falha share');
    });
    const writeText = vi.fn(async () => undefined);
    const criarWin = (nav: Partial<Navigator> & Record<string, unknown>) =>
      ({
        location: { origin: 'https://diasgarcia.github.io', pathname: '/audile/' },
        navigator: nav
      }) as unknown as Window;

    const rShare = await compartilharConteudo('Texto curto.', criarWin({ share: shareOk }));
    const rAbort = await compartilharConteudo('Texto curto.', criarWin({ share: shareAbort }));
    const rClipboard = await compartilharConteudo(
      'Texto curto.',
      criarWin({ share: shareErro, clipboard: { writeText } as unknown as Clipboard })
    );

    expect(rShare).toBe('link-compartilhado');
    expect(shareOk).toHaveBeenCalledWith({
      title: 'audile',
      url: expect.stringMatching(/^https:\/\/diasgarcia\.github\.io\/audile\/#t=/)
    });
    expect(rAbort).toBe('cancelado');
    expect(rClipboard).toBe('link-copiado');
    expect(writeText).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/diasgarcia\.github\.io\/audile\/#t=/)
    );
  });

  it('deve fazer fallback para arquivo .txt compartilhado ou baixado quando exceder limite ou falhar clipboard', async () => {
    const textoLongo = criarTextoIncompressivel(3200);
    const shareArquivoOk = vi.fn(async () => undefined);
    const shareArquivoAbort = vi.fn(async () => {
      const err = new Error('Abortado');
      err.name = 'AbortError';
      throw err;
    });
    const shareArquivoErro = vi.fn(async () => {
      throw new Error('Share indisponível');
    });
    const canShare = vi.fn(() => true);
    const createObjectURL = vi.fn(() => 'blob:txt-download');
    const revokeObjectURL = vi.fn();
    const clickSpy = vi.fn();
    const linkMock = { href: '', download: '', click: clickSpy };
    const criarWin = (nav: Partial<Navigator> & Record<string, unknown>) =>
      ({
        location: { origin: 'https://diasgarcia.github.io', pathname: '/audile/' },
        navigator: nav,
        URL: { createObjectURL, revokeObjectURL },
        document: { createElement: vi.fn(() => linkMock) }
      }) as unknown as Window;

    const rArqShare = await compartilharConteudo(
      textoLongo,
      criarWin({ share: shareArquivoOk, canShare })
    );
    const rArqAbort = await compartilharConteudo(
      textoLongo,
      criarWin({ share: shareArquivoAbort, canShare })
    );
    const rDownloadLongo = await compartilharConteudo(
      textoLongo,
      criarWin({ share: shareArquivoErro, canShare })
    );
    const rDownloadSemClipboard = await compartilharConteudo(
      'Curto mas sem clipboard.',
      criarWin({
        clipboard: {
          writeText: vi.fn(async () => {
            throw new Error('Negado');
          })
        } as unknown as Clipboard
      })
    );
    const rDownloadSemApi = await compartilharConteudo('Sem APIs.', criarWin({}));

    expect(rArqShare).toBe('arquivo-compartilhado');
    expect(rArqAbort).toBe('cancelado');
    expect(rDownloadLongo).toBe('arquivo-baixado');
    expect(rDownloadSemClipboard).toBe('arquivo-baixado');
    expect(rDownloadSemApi).toBe('arquivo-baixado');
    expect(linkMock.download).toBe(SHARE_TXT_FILENAME);
    expect(clickSpy).toHaveBeenCalledTimes(3);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:txt-download');
  });
});
