import {
  IDIOMAS_LEITURA,
  ReadingLanguage,
  ReadingLanguageCode,
  ReadingSpeed,
  TextStats,
  VELOCIDADES_LEITURA
} from '../models/reading.model';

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

export function ehVelocidadeValida(valor: number): valor is ReadingSpeed {
  return (VELOCIDADES_LEITURA as readonly number[]).includes(valor);
}

export function ehIdiomaValido(valor: string): valor is ReadingLanguageCode {
  return IDIOMAS_LEITURA.some((item) => item.codigo === valor);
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
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ﬁﬂﬀﬃﬄ]/g, (match) => LIGADURAS[match]!)
    .replace(/\u00AD/g, '')
    .replace(/\u00A0/g, ' ');

  if (texto.includes('\n') && /[A-Za-zÀ-ÿ]/.test(texto)) {
    texto = texto.replace(/^[ \t]*(?:[-–—]\s*)?\d{1,4}(?:\s*[-–—])?[ \t]*$/gm, '');
  }

  return texto
    .replace(/([A-Za-zÀ-ÿ])-[ \t]*\n[ \t]*([A-Za-zÀ-ÿ])/g, '$1$2')
    .replace(/\n[ \t]*\n+/g, '\u0000')
    .replace(/([.!?…:]["”»)\]]?)[ \t]*\n[ \t]*/g, '$1\u0000')
    .replace(/\n/g, ' ')
    .replace(/\u0000/g, '\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.;!?…:])/g, '$1')
    .replace(/([(\[])[ \t]+/g, '$1')
    .replace(/[ \t]+([)\]])/g, '$1')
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

function quebrarTrechoLongo(trecho: string, maxCaracteres: number): string[] {
  if (trecho.length <= maxCaracteres) return [trecho];

  const partes: string[] = [];
  let restante = trecho;

  while (restante.length > maxCaracteres) {
    const janela = restante.slice(0, maxCaracteres + 1);
    let pontoCorte = Math.max(janela.lastIndexOf('; '), janela.lastIndexOf(', '));

    if (pontoCorte > Math.floor(maxCaracteres * 0.4)) {
      pontoCorte += 1;
    } else {
      pontoCorte = janela.lastIndexOf(' ');
    }

    if (pontoCorte <= 0) {
      pontoCorte = maxCaracteres;
    }

    partes.push(restante.slice(0, pontoCorte).trim());
    restante = restante.slice(pontoCorte).trim();
  }

  partes.push(restante);
  return partes;
}

/**
 * Divide o texto em frases curtas para evitar cortes na Web Speech API.
 */
export function dividirEmFrases(texto: string, maxCaracteres = 240): string[] {
  const limpo = texto.trim();
  if (!limpo) return [];

  const paragrafos = limpo.split(/\n+/);
  const resultado: string[] = [];

  for (const paragrafo of paragrafos) {
    const frases = paragrafo.match(/[^.!?…]+(?:[.!?…]+["”»)\]]*|$)/g) ?? [paragrafo];
    for (const frase of frases) {
      resultado.push(...quebrarTrechoLongo(frase.trim(), maxCaracteres));
    }
  }

  return resultado;
}
