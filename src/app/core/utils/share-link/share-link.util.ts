export const MAX_SHARE_URL_LENGTH = 2000;
export const SHARE_HASH_PREFIX = '#t=';
export const SHARE_TXT_FILENAME = 'audile-texto.txt';

export type ResultadoCompartilhamento =
  | 'link-compartilhado'
  | 'link-copiado'
  | 'arquivo-compartilhado'
  | 'arquivo-baixado'
  | 'cancelado';

type NavigatorComShare = Navigator & {
  readonly share?: (data: {
    readonly title?: string;
    readonly url?: string;
    readonly files?: readonly File[];
  }) => Promise<void>;
  readonly canShare?: (data: { readonly files?: readonly File[] }) => boolean;
};

type WindowCompartilhamento = Window & {
  readonly URL: typeof URL;
  readonly navigator: NavigatorComShare;
};

function bytesParaBase64Url(bytes: Uint8Array): string {
  const tamanhoBloco = 0x8000;
  let binario = '';
  for (let i = 0; i < bytes.length; i += tamanhoBloco) {
    binario += String.fromCharCode(...bytes.subarray(i, i + tamanhoBloco));
  }
  return btoa(binario).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function base64UrlParaBytes(valor: string): Uint8Array {
  const normalizado = valor.replaceAll('-', '+').replaceAll('_', '/');
  const resto = normalizado.length % 4;
  const preenchido = resto === 0 ? normalizado : `${normalizado}${'='.repeat(4 - resto)}`;
  const binario = atob(preenchido);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) {
    bytes[i] = binario.charCodeAt(i);
  }
  return bytes;
}

async function transformarBytes(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const escrita = writer.write(bytes as BufferSource).then(() => writer.close());
  const reader = stream.readable.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    partes.push(value);
    total += value.byteLength;
  }

  await escrita;

  const resultado = new Uint8Array(total);
  let offset = 0;
  for (const parte of partes) {
    resultado.set(parte, offset);
    offset += parte.byteLength;
  }
  return resultado;
}

function ehCancelamentoUsuario(erro: unknown): boolean {
  return (
    typeof erro === 'object' &&
    erro !== null &&
    (erro as { readonly name?: unknown }).name === 'AbortError'
  );
}

/**
 * Comprime o texto com `deflate-raw` e gera uma URL com fragmento `#t=...` dentro do limite
 * seguro (`MAX_SHARE_URL_LENGTH`) para envio no Discord, Telegram e WhatsApp.
 * Retorna `null` se o link exceder o limite ou se `CompressionStream` não existir.
 */
export async function criarLinkCompartilhavel(
  texto: string,
  urlBase: string
): Promise<string | null> {
  if (typeof CompressionStream !== 'function') {
    return null;
  }

  const baseLimpa = urlBase.split('#')[0]!.split('?')[0]!;
  const bytes = new TextEncoder().encode(texto);
  const comprimido = await transformarBytes(bytes, new CompressionStream('deflate-raw'));
  const link = `${baseLimpa}${SHARE_HASH_PREFIX}${bytesParaBase64Url(comprimido)}`;

  return link.length <= MAX_SHARE_URL_LENGTH ? link : null;
}

/**
 * Extrai o payload após `#t=` e limpa o hash da barra de endereço via `history.replaceState`.
 */
export function extrairPayloadHashCompartilhado(win: Window): string | null {
  const hash = win.location?.hash;
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) {
    return null;
  }

  const payload = hash.slice(SHARE_HASH_PREFIX.length).trim();
  const destino = `${win.location.pathname}${win.location.search}`;
  win.history?.replaceState(null, '', destino);
  return payload || null;
}

/**
 * Decodifica e descomprime o payload extraído do fragmento `#t=...`.
 */
export async function decodificarPayloadCompartilhado(payload: string): Promise<string | null> {
  if (typeof DecompressionStream !== 'function') {
    return null;
  }

  try {
    const comprimido = base64UrlParaBytes(payload);
    const bytes = await transformarBytes(comprimido, new DecompressionStream('deflate-raw'));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return null;
  }
}

function baixarArquivoTexto(arquivo: File, win: WindowCompartilhamento): void {
  const url = win.URL.createObjectURL(arquivo);
  try {
    const link = win.document.createElement('a');
    link.href = url;
    link.download = arquivo.name;
    link.click();
  } finally {
    win.URL.revokeObjectURL(url);
  }
}

/**
 * Compartilha o texto como link `#t=...` quando couber no limite seguro de 2.000 caracteres;
 * caso contrário (ou sem suporte), envia/baixa um arquivo `.txt` sem limite de tamanho.
 */
export async function compartilharConteudo(
  texto: string,
  win: Window
): Promise<ResultadoCompartilhamento> {
  const janela = win as WindowCompartilhamento;
  const nav = janela.navigator;
  const urlBase = `${janela.location.origin}${janela.location.pathname}`;
  const link = await criarLinkCompartilhavel(texto, urlBase);

  if (link) {
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title: 'audile', url: link });
        return 'link-compartilhado';
      } catch (erro: unknown) {
        if (ehCancelamentoUsuario(erro)) {
          return 'cancelado';
        }
      }
    }

    if (nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      try {
        await nav.clipboard.writeText(link);
        return 'link-copiado';
      } catch {
        // Segue para fallback de arquivo .txt.
      }
    }
  }

  const arquivo = new File([texto], SHARE_TXT_FILENAME, { type: 'text/plain;charset=utf-8' });
  if (
    typeof nav.share === 'function' &&
    typeof nav.canShare === 'function' &&
    nav.canShare({ files: [arquivo] })
  ) {
    try {
      await nav.share({ title: 'audile', files: [arquivo] });
      return 'arquivo-compartilhado';
    } catch (erro: unknown) {
      if (ehCancelamentoUsuario(erro)) {
        return 'cancelado';
      }
    }
  }

  baixarArquivoTexto(arquivo, janela);
  return 'arquivo-baixado';
}
