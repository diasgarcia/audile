import { describe, expect, it } from 'vitest';
import {
  converterRomanoParaArabico,
  ehPontoDeAbreviacao,
  mapearIntervaloFala,
  prepararFalaComMapa,
  prepararTextoParaFala
} from './speech-text.util';

describe('speech-text.util', () => {
  it('deve converter numerais romanos canônicos e rejeitar entradas inválidas', () => {
    const validos = [
      converterRomanoParaArabico('I'),
      converterRomanoParaArabico('IV'),
      converterRomanoParaArabico('XXI'),
      converterRomanoParaArabico('MCMXCIV')
    ];
    const invalidos = [
      converterRomanoParaArabico(''),
      converterRomanoParaArabico('IIII'),
      converterRomanoParaArabico('IC'),
      converterRomanoParaArabico('MMMM'),
      converterRomanoParaArabico('ABC')
    ];

    expect(validos).toEqual([1, 4, 21, 1994]);
    expect(invalidos).toEqual([null, null, null, null, null]);
  });

  it('deve identificar pontos de abreviações simples e compostas sem confundir reticências ou fim de frase', () => {
    const pt = 'Veja a fig. 3, p. ex. na pág. 12. Fim...';
    const en = 'Use e.g. this and i.e. that. End.';

    const resultados = {
      fig: ehPontoDeAbreviacao(pt, pt.indexOf('fig.') + 3),
      pExPrimeiro: ehPontoDeAbreviacao(pt, pt.indexOf('p. ex.') + 1),
      pExSegundo: ehPontoDeAbreviacao(pt, pt.indexOf('ex.') + 2),
      pag: ehPontoDeAbreviacao(pt, pt.indexOf('pág.') + 3),
      numero: ehPontoDeAbreviacao(pt, pt.indexOf('12.') + 2),
      reticencias: ehPontoDeAbreviacao(pt, pt.indexOf('...')),
      naoPonto: ehPontoDeAbreviacao(pt, 0),
      egPrimeiro: ehPontoDeAbreviacao(en, en.indexOf('e.g.') + 1),
      egSegundo: ehPontoDeAbreviacao(en, en.indexOf('e.g.') + 3),
      iePrimeiro: ehPontoDeAbreviacao(en, en.indexOf('i.e.') + 1),
      ieSegundo: ehPontoDeAbreviacao(en, en.indexOf('i.e.') + 3),
      fimEn: ehPontoDeAbreviacao(en, en.indexOf('that.') + 4)
    };

    expect(resultados).toEqual({
      fig: true,
      pExPrimeiro: true,
      pExSegundo: true,
      pag: true,
      numero: false,
      reticencias: false,
      naoPonto: false,
      egPrimeiro: true,
      egSegundo: true,
      iePrimeiro: true,
      ieSegundo: true,
      fimEn: false
    });
  });

  it('deve expandir abreviações e romanos contextuais em pt-BR sem afetar letras isoladas', () => {
    const entrada = 'Veja a fig. 3 no cap. II, p. ex. na pág. 12 do séc. XXI (Canto I).';

    const resultado = prepararTextoParaFala(entrada, 'pt-BR');

    expect(resultado).toBe(
      'Veja a figura 3 no capítulo 2, por exemplo na página 12 do século 21 (Canto 1)'
    );
  });

  it('deve expandir abreviações e romanos contextuais em en-US preservando o pronome I', () => {
    const entrada = 'I read ch. IV, e.g. vs. i.e. on pp. 10...';

    const resultado = prepararTextoParaFala(entrada, 'en-US');

    expect(resultado).toBe('I read chapter 4, for example versus that is on pages 10...');
  });

  it('deve manter texto intacto em idiomas sem tabela de abreviações e ignorar contexto separado por pontuação', () => {
    const semTabela = prepararTextoParaFala('Capítulo IV, fig. 2.', 'es-ES');
    const comPontuacao = prepararTextoParaFala('Capítulo, IV e capítulo iv.', 'pt-BR');
    const abreviacaoSemPontoFinal = prepararTextoParaFala('Veja a fig.a e cap...', 'pt-BR');

    expect(semTabela).toBe('Capítulo 4, fig. 2');
    expect(comPontuacao).toBe('Capítulo, IV e capítulo iv');
    expect(abreviacaoSemPontoFinal).toBe('Veja a fig.a e cap...');
  });

  it('deve mapear intervalos de fala de volta para os índices exatos do texto original', () => {
    const original = 'Veja a fig. 3, p. ex. fim.';
    const fala = prepararFalaComMapa(original, 'pt-BR');

    const antes = mapearIntervaloFala(0, 4, fala.substituicoes, original.length);
    const naAbreviacao = mapearIntervaloFala(
      fala.texto.indexOf('exemplo'),
      'exemplo'.length,
      fala.substituicoes,
      original.length
    );
    const depois = mapearIntervaloFala(
      fala.texto.indexOf('fim'),
      'fim'.length,
      fala.substituicoes,
      original.length
    );
    const foraDoLimite = mapearIntervaloFala(999, 5, fala.substituicoes, original.length);

    expect(original.slice(antes!.inicio, antes!.fim)).toBe('Veja');
    expect(original.slice(naAbreviacao!.inicio, naAbreviacao!.fim)).toBe('p. ex.');
    expect(original.slice(depois!.inicio, depois!.fim)).toBe('fim');
    expect(foraDoLimite).toBeNull();
  });
});
