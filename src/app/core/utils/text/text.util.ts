import { ehPontoDeAbreviacao } from '../speech-text/speech-text.util';
import {
  AppTheme,
  FontSizePreset,
  IDIOMAS_LEITURA,
  ReadingLanguage,
  ReadingLanguageCode,
  ReadingSpeed,
  SpeechSegment,
  TAMANHOS_FONTE,
  TextStats,
  VELOCIDADES_LEITURA
} from '../../models/reading.model';

const LIGADURAS: Readonly<Record<string, string>> = {
  'ﬁ': 'fi',
  'ﬂ': 'fl',
  'ﬀ': 'ff',
  'ﬃ': 'ffi',
  'ﬄ': 'ffl'
};

const CARACTERES_POR_SEGUNDO_BASE = 13.5;
const PAUSA_FIM_FRASE_SEG = 0.45;
const PAUSA_CURTA_SEG = 0.2;
const PAUSA_PARAGRAFO_SEG = 0.6;
const MARCADOR_PARAGRAFO = '\uE000';
const PONTUACAO_FIM_FRASE = new Set(['.', '!', '?', '…']);
const FECHAMENTO_FRASE = new Set(['"', '”', '»', ')', ']']);

export function ehVelocidadeValida(valor: number): valor is ReadingSpeed {
  return (VELOCIDADES_LEITURA as readonly number[]).includes(valor);
}

export function ehIdiomaValido(valor: string): valor is ReadingLanguageCode {
  return IDIOMAS_LEITURA.some((item) => item.codigo === valor);
}

export function ehTemaValido(valor: string): valor is AppTheme {
  return valor === 'dark' || valor === 'light';
}

export function ehTamanhoFonteValido(valor: string): valor is FontSizePreset {
  return (TAMANHOS_FONTE as readonly string[]).includes(valor);
}

export function formatarNomeVoz(nome: string): string {
  let limpo = nome.split(' - ')[0]!.trim();
  if (limpo.toLowerCase().startsWith('microsoft ')) {
    limpo = limpo.slice('microsoft '.length).trim();
  }
  for (const sufixo of [' (natural)', ' online']) {
    if (limpo.toLowerCase().endsWith(sufixo)) {
      limpo = limpo.slice(0, -sufixo.length).trim();
    }
  }
  return limpo || nome.trim();
}

export function obterConfigIdioma(codigo: ReadingLanguageCode): ReadingLanguage {
  return IDIOMAS_LEITURA.find((item) => item.codigo === codigo)!;
}

/**
 * Limpa ruídos comuns de OCR/PDF preservando quebras de parágrafo naturais.
 */
export function tratarTexto(bruto: string): string {
  if (!bruto) return '';

  let texto = bruto
    .replaceAll('\0', '')
    .replaceAll(MARCADOR_PARAGRAFO, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ﬁﬂﬀﬃﬄ]/g, (match) => LIGADURAS[match]!)
    .replaceAll('\u00AD', '')
    .replaceAll('\u00A0', ' ');

  if (texto.includes('\n') && /[A-Za-zÀ-ÿ]/.test(texto)) {
    texto = texto.replace(/^[ \t]*(?:[-–—]\s*)?\d{1,4}(?:\s*[-–—])?[ \t]*$/gm, '');
  }

  return texto
    .replace(/([A-Za-zÀ-ÿ])-[ \t]*\n[ \t]*([A-Za-zÀ-ÿ])/g, '$1$2')
    .replace(/\n[ \t]*\n+/g, MARCADOR_PARAGRAFO)
    .replace(/([.!?…:]["”»)\]]?)[ \t]*\n[ \t]*/g, `$1${MARCADOR_PARAGRAFO}`)
    .replaceAll('\n', ' ')
    .replaceAll(MARCADOR_PARAGRAFO, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/ ([,.;!?…:])/g, '$1')
    .replace(/([(\[]) /g, '$1')
    .replace(/ ([)\]])/g, '$1')
    .trim();
}

/**
 * Calcula contagem de palavras e tempo estimado de leitura com base no volume
 * de caracteres, pausas de pontuação/parágrafos e velocidade configurada.
 */
export function calcularEstatisticas(texto: string, velocidade = 1): TextStats {
  const limpo = texto.trim();
  if (!limpo) {
    return {
      palavras: 0,
      totalSegundos: 0,
      textoFormatado: ''
    };
  }

  const fator = Number.isFinite(velocidade) && velocidade > 0 ? velocidade : 1;
  const palavras = limpo.split(/\s+/).length;
  const caracteres = limpo.length;
  const finsDeFrase = limpo.match(/[.!?…]+/g)?.length ?? 0;
  const pausasCurtas = limpo.match(/[,;:()]/g)?.length ?? 0;
  const quebrasParagrafo = limpo.split(/\n+/).length - 1;

  const segundosFala = caracteres / (CARACTERES_POR_SEGUNDO_BASE * fator);
  const segundosPausas =
    (finsDeFrase * PAUSA_FIM_FRASE_SEG +
      pausasCurtas * PAUSA_CURTA_SEG +
      quebrasParagrafo * PAUSA_PARAGRAFO_SEG) /
    Math.sqrt(fator);
  const totalSegundos = Math.max(1, Math.round(segundosFala + segundosPausas));

  const min = Math.floor(totalSegundos / 60);
  const seg = totalSegundos % 60;
  const tempo = min > 0 ? `${min}m ${seg}s` : `${seg}s`;
  const rotuloPalavra = palavras === 1 ? 'palavra' : 'palavras';

  return {
    palavras,
    totalSegundos,
    textoFormatado: `${palavras} ${rotuloPalavra} • ~${tempo}`
  };
}

function quebrarSegmentoLongo(
  textoOriginal: string,
  inicio: number,
  fim: number,
  maxCaracteres: number
): SpeechSegment[] {
  const segmentos: SpeechSegment[] = [];
  let cursor = inicio;

  while (cursor < fim) {
    while (cursor < fim && /\s/.test(textoOriginal[cursor]!)) {
      cursor += 1;
    }
    let limiteFim = fim;
    while (limiteFim > cursor && /\s/.test(textoOriginal[limiteFim - 1]!)) {
      limiteFim -= 1;
    }
    if (cursor >= limiteFim) {
      break;
    }

    if (limiteFim - cursor <= maxCaracteres) {
      segmentos.push({
        texto: textoOriginal.slice(cursor, limiteFim),
        inicio: cursor,
        fim: limiteFim
      });
      break;
    }

    const janela = textoOriginal.slice(cursor, cursor + maxCaracteres + 1);
    let pontoCorte = Math.max(janela.lastIndexOf('; '), janela.lastIndexOf(', '));

    if (pontoCorte > Math.floor(maxCaracteres * 0.4)) {
      pontoCorte += 1;
    } else {
      pontoCorte = janela.lastIndexOf(' ');
    }

    if (pontoCorte <= 0) {
      pontoCorte = maxCaracteres;
    }

    const fimTrecho = cursor + pontoCorte;
    const trecho = textoOriginal.slice(cursor, fimTrecho).trimEnd();
    segmentos.push({
      texto: trecho,
      inicio: cursor,
      fim: cursor + trecho.length
    });
    cursor = fimTrecho;
  }

  return segmentos;
}

function extrairIntervalosFrases(paragrafo: string): [number, number][] {
  const intervalos: [number, number][] = [];
  const len = paragrafo.length;
  let i = 0;

  while (i < len) {
    const inicio = i;
    while (
      i < len &&
      (!PONTUACAO_FIM_FRASE.has(paragrafo[i]!) || ehPontoDeAbreviacao(paragrafo, i))
    ) {
      i += 1;
    }
    while (i < len && PONTUACAO_FIM_FRASE.has(paragrafo[i]!)) {
      i += 1;
    }
    while (i < len && FECHAMENTO_FRASE.has(paragrafo[i]!)) {
      i += 1;
    }
    intervalos.push([inicio, i]);
  }

  return intervalos;
}

/**
 * Divide o texto em segmentos curtos com índices exatos `[inicio, fim]` no texto original,
 * evitando cortes na Web Speech API e permitindo destaque sincronizado no editor.
 */
export function dividirEmSegmentos(texto: string, maxCaracteres = 240): SpeechSegment[] {
  if (!texto.trim()) return [];

  const resultado: SpeechSegment[] = [];
  const regexParagrafo = /[^\n]+/g;
  let matchParagrafo = regexParagrafo.exec(texto);

  while (matchParagrafo) {
    const paragrafo = matchParagrafo[0];
    const baseParagrafo = matchParagrafo.index;

    for (const [inicioRel, fimRel] of extrairIntervalosFrases(paragrafo)) {
      resultado.push(
        ...quebrarSegmentoLongo(
          texto,
          baseParagrafo + inicioRel,
          baseParagrafo + fimRel,
          maxCaracteres
        )
      );
    }

    matchParagrafo = regexParagrafo.exec(texto);
  }

  return resultado;
}

/**
 * Divide o texto em frases curtas para evitar cortes na Web Speech API.
 */
export function dividirEmFrases(texto: string, maxCaracteres = 240): string[] {
  return dividirEmSegmentos(texto, maxCaracteres).map((segmento) => segmento.texto);
}
