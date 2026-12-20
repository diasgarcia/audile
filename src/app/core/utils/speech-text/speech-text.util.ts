import { ReadingLanguageCode } from '../../models/reading.model';

export interface SubstituicaoFala {
  readonly inicioOrig: number;
  readonly fimOrig: number;
  readonly inicioFala: number;
  readonly fimFala: number;
}

export interface TextoFalaPreparado {
  readonly texto: string;
  readonly substituicoes: readonly SubstituicaoFala[];
}

export interface IntervaloTexto {
  readonly inicio: number;
  readonly fim: number;
}

const ABREVIACOES_POR_IDIOMA: Readonly<
  Partial<Record<ReadingLanguageCode, Readonly<Record<string, string>>>>
> = {
  'pt-BR': {
    ex: 'exemplo',
    fig: 'figura',
    figs: 'figuras',
    cap: 'capítulo',
    caps: 'capítulos',
    pág: 'página',
    págs: 'páginas',
    pg: 'página',
    pgs: 'páginas',
    séc: 'século',
    sécs: 'séculos',
    dr: 'doutor',
    dra: 'doutora',
    drs: 'doutores',
    dras: 'doutoras',
    prof: 'professor',
    profa: 'professora',
    profs: 'professores',
    sr: 'senhor',
    sra: 'senhora',
    srs: 'senhores',
    sras: 'senhoras',
    vol: 'volume',
    vols: 'volumes',
    art: 'artigo',
    arts: 'artigos',
    obs: 'observação',
    aprox: 'aproximadamente',
    ed: 'edição',
    org: 'organizador'
  },
  'en-US': {
    fig: 'figure',
    figs: 'figures',
    ch: 'chapter',
    chap: 'chapter',
    pp: 'pages',
    vol: 'volume',
    vols: 'volumes',
    dr: 'doctor',
    prof: 'professor',
    mr: 'mister',
    mrs: 'missus',
    ms: 'miss',
    vs: 'versus',
    approx: 'approximately',
    ed: 'edition',
    sec: 'section'
  }
};

const ABREVIACOES_COMPOSTAS: Readonly<
  Partial<Record<ReadingLanguageCode, readonly (readonly [string, string])[]>>
> = {
  'pt-BR': [
    ['p. ex.', 'por exemplo'],
    ['p.ex.', 'por exemplo'],
    ['a.c.', 'antes de Cristo'],
    ['d.c.', 'depois de Cristo']
  ],
  'en-US': [
    ['e.g.', 'for example'],
    ['i.e.', 'that is']
  ]
};

const PARES_PONTO_COMPOSTO = new Set<string>(['e.g', 'i.e', 'a.c', 'd.c']);

const TODAS_ABREVIACOES_PONTO = new Set<string>(
  Object.values(ABREVIACOES_POR_IDIOMA).flatMap((mapa) => Object.keys(mapa))
);

const CONTEXTO_ROMANO = new Set<string>([
  'capitulo',
  'canto',
  'seculo',
  'parte',
  'secao',
  'volume',
  'tomo',
  'livro',
  'ato',
  'cena',
  'artigo',
  'anexo',
  'apendice',
  'tabela',
  'figura',
  'quadro',
  'chapter',
  'part',
  'section',
  'century',
  'book',
  'act',
  'scene',
  'article',
  'annex',
  'appendix',
  'table',
  'figure'
]);

const VALORES_ROMANOS: Readonly<Record<string, number>> = {
  I: 1,
  V: 5,
  X: 10,
  L: 50,
  C: 100,
  D: 500,
  M: 1000
};

const TABELA_ROMANOS: readonly (readonly [number, string])[] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I']
];

function ehLetra(caractere: string | undefined): boolean {
  return caractere !== undefined && /[A-Za-zÀ-ÿ]/.test(caractere);
}

function normalizarContexto(palavra: string): string {
  return palavra
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function formatarRomano(numero: number): string {
  let restante = numero;
  let resultado = '';
  for (const [valor, simbolo] of TABELA_ROMANOS) {
    while (restante >= valor) {
      resultado += simbolo;
      restante -= valor;
    }
  }
  return resultado;
}

/**
 * Converte um numeral romano canônico em maiúsculas (1 a 3999) para inteiro.
 */
export function converterRomanoParaArabico(texto: string): number | null {
  if (!texto) return null;

  let total = 0;
  for (let i = 0; i < texto.length; i += 1) {
    const atual = VALORES_ROMANOS[texto[i]!];
    if (!atual) return null;
    const proximo = VALORES_ROMANOS[texto[i + 1] ?? ''] ?? 0;
    total += atual < proximo ? -atual : atual;
  }

  if (total > 3999 || formatarRomano(total) !== texto) {
    return null;
  }
  return total;
}

function ehAbreviacaoCompostaPonto(
  paragrafo: string,
  indicePonto: number,
  palavra: string
): boolean {
  const apos = paragrafo.slice(indicePonto + 1).toLowerCase();
  if (palavra === 'p' && apos.trimStart().startsWith('ex.')) return true;
  if (apos.length >= 2 && apos[1] === '.' && PARES_PONTO_COMPOSTO.has(`${palavra}.${apos[0]}`)) {
    return true;
  }

  const antes = paragrafo.slice(Math.max(0, indicePonto - 3), indicePonto).toLowerCase();
  return PARES_PONTO_COMPOSTO.has(antes);
}

/**
 * Indica se o ponto na posição informada pertence a uma abreviação conhecida
 * e não deve dividir a frase ao segmentar o texto para leitura.
 */
export function ehPontoDeAbreviacao(paragrafo: string, indicePonto: number): boolean {
  if (paragrafo[indicePonto] !== '.' || paragrafo[indicePonto + 1] === '.') {
    return false;
  }

  let inicio = indicePonto;
  while (inicio > 0 && ehLetra(paragrafo[inicio - 1])) {
    inicio -= 1;
  }
  const palavra = paragrafo.slice(inicio, indicePonto).toLowerCase();
  if (!palavra) return false;
  if (TODAS_ABREVIACOES_PONTO.has(palavra)) return true;
  return ehAbreviacaoCompostaPonto(paragrafo, indicePonto, palavra);
}

function tentarAbreviacaoComposta(
  texto: string,
  indice: number,
  compostas: readonly (readonly [string, string])[]
): { readonly tamanho: number; readonly expansao: string } | null {
  for (const [padrao, expansao] of compostas) {
    const fim = indice + padrao.length;
    if (
      texto.slice(indice, fim).toLowerCase() === padrao &&
      !ehLetra(texto[fim])
    ) {
      return { tamanho: padrao.length, expansao };
    }
  }
  return null;
}

function lerFimPalavra(texto: string, inicio: number): number {
  let fim = inicio;
  while (fim < texto.length && ehLetra(texto[fim])) {
    fim += 1;
  }
  return fim;
}

interface ResultadoTokenFala {
  readonly proximoIndice: number;
  readonly textoEmitido: string;
  readonly substituido: boolean;
  readonly proximoContextoRomano: boolean;
}

function resolverTokenPalavra(
  texto: string,
  inicio: number,
  abreviacoes: Readonly<Record<string, string>>,
  compostas: readonly (readonly [string, string])[],
  ultimaPalavraContexto: boolean
): ResultadoTokenFala {
  const composta = tentarAbreviacaoComposta(texto, inicio, compostas);
  if (composta) {
    return {
      proximoIndice: inicio + composta.tamanho,
      textoEmitido: composta.expansao,
      substituido: true,
      proximoContextoRomano: false
    };
  }

  const fimPalavra = lerFimPalavra(texto, inicio);
  const palavra = texto.slice(inicio, fimPalavra);
  const temPontoSimples =
    texto[fimPalavra] === '.' &&
    texto[fimPalavra + 1] !== '.' &&
    !ehLetra(texto[fimPalavra + 1]);
  const expansao = temPontoSimples ? abreviacoes[palavra.toLowerCase()] : undefined;

  if (expansao) {
    return {
      proximoIndice: fimPalavra + 1,
      textoEmitido: expansao,
      substituido: true,
      proximoContextoRomano: CONTEXTO_ROMANO.has(normalizarContexto(expansao))
    };
  }

  const romano =
    ultimaPalavraContexto && palavra === palavra.toUpperCase()
      ? converterRomanoParaArabico(palavra)
      : null;

  if (romano !== null) {
    return {
      proximoIndice: fimPalavra,
      textoEmitido: String(romano),
      substituido: true,
      proximoContextoRomano: false
    };
  }

  return {
    proximoIndice: fimPalavra,
    textoEmitido: palavra,
    substituido: false,
    proximoContextoRomano: CONTEXTO_ROMANO.has(normalizarContexto(palavra))
  };
}

/**
 * Normaliza abreviações e numerais romanos contextuais apenas para a fala do TTS,
 * devolvendo o texto falado e o mapa de substituições para manter o destaque sincronizado.
 */
export function prepararFalaComMapa(
  texto: string,
  idioma: ReadingLanguageCode
): TextoFalaPreparado {
  const abreviacoes = ABREVIACOES_POR_IDIOMA[idioma] ?? {};
  const compostas = ABREVIACOES_COMPOSTAS[idioma] ?? [];
  const substituicoes: SubstituicaoFala[] = [];
  let resultado = '';
  let ultimaPalavraContexto = false;
  let i = 0;

  while (i < texto.length) {
    if (!ehLetra(texto[i])) {
      const ch = texto[i]!;
      resultado += ch;
      if (ch !== ' ' && ch !== '\t') {
        ultimaPalavraContexto = false;
      }
      i += 1;
      continue;
    }

    const token = resolverTokenPalavra(texto, i, abreviacoes, compostas, ultimaPalavraContexto);
    const inicioFala = resultado.length;
    resultado += token.textoEmitido;

    if (token.substituido) {
      substituicoes.push({
        inicioOrig: i,
        fimOrig: token.proximoIndice,
        inicioFala,
        fimFala: resultado.length
      });
    }

    ultimaPalavraContexto = token.proximoContextoRomano;
    i = token.proximoIndice;
  }

  if (resultado.endsWith('.') && !resultado.endsWith('..')) {
    resultado = resultado.slice(0, -1);
  }

  return { texto: resultado, substituicoes };
}

/**
 * Normaliza abreviações e numerais romanos contextuais apenas para a pronúncia do TTS.
 */
export function prepararTextoParaFala(texto: string, idioma: ReadingLanguageCode): string {
  return prepararFalaComMapa(texto, idioma).texto;
}

/**
 * Converte um intervalo `[inicioFala, inicioFala + tamanhoFala]` no texto falado
 * de volta para os índices correspondentes no segmento original exibido no editor.
 */
export function mapearIntervaloFala(
  inicioFala: number,
  tamanhoFala: number,
  substituicoes: readonly SubstituicaoFala[],
  tamanhoOriginal: number
): IntervaloTexto | null {
  const fimFala = inicioFala + tamanhoFala;
  let deslocamento = 0;

  for (const sub of substituicoes) {
    if (fimFala <= sub.inicioFala) break;
    if (inicioFala >= sub.fimFala) {
      deslocamento += sub.fimOrig - sub.inicioOrig - (sub.fimFala - sub.inicioFala);
      continue;
    }
    return { inicio: sub.inicioOrig, fim: sub.fimOrig };
  }

  const inicio = Math.max(0, Math.min(tamanhoOriginal, inicioFala + deslocamento));
  const fim = Math.max(inicio, Math.min(tamanhoOriginal, fimFala + deslocamento));
  return fim > inicio ? { inicio, fim } : null;
}
