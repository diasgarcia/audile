import { describe, expect, it, vi } from 'vitest';
import {
  calcularEstatisticas,
  dividirEmFrases,
  dividirEmSegmentos,
  ehArquivoMarkdown,
  ehArquivoTexto,
  ehIdiomaValido,
  ehLayoutValido,
  ehVelocidadeValida,
  formatarNomeVoz,
  formatarTituloAba,
  lerTextoArquivo,
  limparMarkdown,
  obterConfigIdioma,
  tratarTexto
} from './text.util';

describe('text.util', () => {
  describe('ehVelocidadeValida', () => {
    it('deve aceitar velocidades permitidas e rejeitar valores inválidos', () => {
      const validas = [1, 1.25, 1.5, 1.75, 2];
      const invalidas = [0, 0.5, 1.1, 3, Number.NaN];

      const resultadosValidos = validas.map((v) => ehVelocidadeValida(v));
      const resultadosInvalidos = invalidas.map((v) => ehVelocidadeValida(v));

      expect(resultadosValidos.every(Boolean)).toBe(true);
      expect(resultadosInvalidos.every((r) => !r)).toBe(true);
    });
  });

  describe('idiomas', () => {
    it('deve validar códigos de idioma e retornar configuração correspondente', () => {
      expect(ehIdiomaValido('pt-BR')).toBe(true);
      expect(ehIdiomaValido('en-US')).toBe(true);
      expect(ehIdiomaValido('jp-JP')).toBe(false);

      const en = obterConfigIdioma('en-US');
      expect(en.sigla).toBe('EN');
      expect(en.prefixoBcp47).toBe('en');

      expect(ehLayoutValido('scroll')).toBe(true);
      expect(ehLayoutValido('paged')).toBe(true);
      expect(ehLayoutValido('grid')).toBe(false);
    });
  });

  describe('tratarTexto', () => {
    it('deve retornar string vazia quando entrada for vazia', () => {
      const entrada = '';

      const resultado = tratarTexto(entrada);

      expect(resultado).toBe('');
    });

    it('deve juntar palavras hifenizadas, remover número de página isolado e preservar parágrafos', () => {
      const bruto =
        'Primeira linha com pa-\nlavra quebrada.\r\nSegunda linha do segundo parágrafo.\r\n42\r\nTerceira\nlinha junta.';

      const resultado = tratarTexto(bruto);

      expect(resultado).toBe(
        'Primeira linha com palavra quebrada.\n\nSegunda linha do segundo parágrafo.\n\nTerceira linha junta.'
      );
    });

    it('deve substituir ligaduras comuns, remover hífen suave e normalizar espaços', () => {
      const bruto = 'O ﬁlme ﬂuiu com ﬀ, ﬃ e ﬄ\u00ADsem hífen\u00A0suave.\u0000';

      const resultado = tratarTexto(bruto);

      expect(resultado).toBe('O filme fluiu com ff, ffi e fflsem hífen suave.');
    });

    it('deve remover espaços sobrando antes de pontuação e dentro de parênteses/colchetes', () => {
      const bruto = 'Texto com espaço , antes da vírgula ; e ( parênteses ) [ colchetes ] !';

      const resultado = tratarTexto(bruto);

      expect(resultado).toBe('Texto com espaço, antes da vírgula; e (parênteses) [colchetes]!');
    });

    it('deve preservar número isolado quando não houver texto multilinha com letras', () => {
      const apenasNumero = '42';
      const multilinhaSemLetras = '10\n20';

      const resNumero = tratarTexto(apenasNumero);
      const resMultilinha = tratarTexto(multilinhaSemLetras);

      expect(resNumero).toBe('42');
      expect(resMultilinha).toBe('10 20');
    });
  });

  describe('calcularEstatisticas', () => {
    it('deve retornar estatísticas zeradas para texto vazio ou apenas espaços', () => {
      const entrada = '   \n\t  ';

      const stats = calcularEstatisticas(entrada);

      expect(stats).toEqual({
        palavras: 0,
        totalSegundos: 0,
        textoFormatado: ''
      });
    });

    it('deve estimar tempo considerando caracteres, pontuação, parágrafos e velocidade', () => {
      const umaPalavra = 'Olá';
      const curtas = 'um '.repeat(15).trim();
      const longasComPausas = 'desenvolvimento, multiplataforma; (computacional).\n\n'
        .repeat(5)
        .trim();
      const textoLongo = Array.from(
        { length: 4 },
        () => 'Implementação multiplataforma avançada, com sincronização contínua (neural)!'
      ).join('\n\n')
        .repeat(3);

      const statsUma = calcularEstatisticas(umaPalavra);
      const statsCurtas = calcularEstatisticas(curtas, 1);
      const statsLongas = calcularEstatisticas(longasComPausas, 1);
      const stats1x = calcularEstatisticas(textoLongo, 1);
      const stats2x = calcularEstatisticas(textoLongo, 2);
      const statsZero = calcularEstatisticas(textoLongo, 0);
      const statsNaN = calcularEstatisticas(textoLongo, Number.NaN);

      expect(statsUma).toEqual({
        palavras: 1,
        totalSegundos: 1,
        textoFormatado: '1 palavra • ~1s'
      });
      expect(statsLongas.palavras).toBe(statsCurtas.palavras);
      expect(statsLongas.totalSegundos).toBeGreaterThan(statsCurtas.totalSegundos);
      expect(stats1x.totalSegundos).toBeGreaterThanOrEqual(60);
      expect(stats1x.textoFormatado).toMatch(/^\d+ palavras • ~\d+m \d+s$/);
      expect(stats2x.totalSegundos).toBeLessThan(stats1x.totalSegundos);
      expect(statsZero).toEqual(stats1x);
      expect(statsNaN).toEqual(stats1x);
    });
  });

  describe('dividirEmFrases', () => {
    it('deve retornar lista vazia para texto em branco', () => {
      const entrada = '   ';

      const frases = dividirEmFrases(entrada);

      expect(frases).toEqual([]);
    });

    it('deve dividir por parágrafos, pontuações e respeitar limite máximo quebrando por vírgula ou espaço', () => {
      const texto = [
        'Primeira frase. Segunda frase!',
        '...',
        'Trecho inicial curto, seguido de continuação bem longa para testar a quebra por vírgula e depois por espaço sem perder conteúdo.',
        'palavra_gigante_sem_espaco_para_forcar_corte_direto_no_limite_maximo'
      ].join('\n\n');

      const frases = dividirEmFrases(texto, 35);

      expect(frases[0]).toBe('Primeira frase.');
      expect(frases[1]).toBe('Segunda frase!');
      expect(frases[2]).toBe('...');
      expect(frases.some((f) => f === 'Trecho inicial curto,')).toBe(true);
      expect(frases.every((f) => f.length <= 35)).toBe(true);

      const segmentos = dividirEmSegmentos('  "Olá mundo."   \n   \n   Fim sem ponto  ');
      expect(segmentos).toEqual([
        { texto: '"Olá mundo."', inicio: 2, fim: 14 },
        { texto: 'Fim sem ponto', inicio: 25, fim: 38 }
      ]);
    });

    it('deve manter abreviações conhecidas na mesma frase ao segmentar', () => {
      const texto = 'Veja a fig. 3 no cap. II, p. ex. na pág. 12. Fim.';

      const frases = dividirEmFrases(texto);

      expect(frases).toEqual(['Veja a fig. 3 no cap. II, p. ex. na pág. 12.', 'Fim.']);
    });
  });

  describe('formatarNomeVoz', () => {
    it('deve remover prefixo Microsoft e sufixos técnicos preservando nome legível', () => {
      const neural = formatarNomeVoz('Microsoft Francisca Online (Natural) - Portuguese (Brazil)');
      const google = formatarNomeVoz('Google português do Brasil');
      const apenasSufixo = formatarNomeVoz(' - Portuguese');

      expect(neural).toBe('Francisca');
      expect(google).toBe('Google português do Brasil');
      expect(apenasSufixo).toBe('- Portuguese');
    });
  });

  describe('arquivos de texto e Markdown', () => {
    it('deve identificar arquivos .txt e .md por MIME type ou extensão', () => {
      const txtMime = new File(['oi'], 'notas', { type: 'text/plain' });
      const txtExt = new File(['oi'], 'notas.TXT', { type: '' });
      const mdMime = new File(['# oi'], 'doc', { type: 'text/markdown' });
      const mdXMime = new File(['# oi'], 'doc', { type: 'text/x-markdown' });
      const mdExt = new File(['# oi'], 'guia.md', { type: '' });
      const zip = new File(['pk'], 'arquivo.zip', { type: 'application/zip' });

      const resultadosTexto = [txtMime, txtExt, mdMime, mdXMime, mdExt, zip].map(ehArquivoTexto);
      const resultadosMd = [txtMime, mdMime, mdXMime, mdExt, zip].map(ehArquivoMarkdown);

      expect(resultadosTexto).toEqual([true, true, true, true, true, false]);
      expect(resultadosMd).toEqual([false, true, true, true, false]);
    });

    it('deve limpar marcações básicas de Markdown preservando o texto legível e colchetes literais', () => {
      const md = [
        '# Título Principal',
        'Texto com **negrito**, __forte__, *itálico*, _ênfase_, ~~riscado~~ e `código`.',
        'Veja [o guia](https://exemplo.com), ![capa](img.png), [nota literal] (sem url) e [quebrado](sem-fechar.',
        '> > Citação em bloco.',
        '- Item de lista.',
        '---',
        '***',
        '___',
        '```ts',
        'const x = 1;',
        '```',
        '~~~',
        'Fim.'
      ].join('\r\n');

      const resultado = tratarTexto(limparMarkdown(md));

      expect(resultado).toBe(
        [
          'Título Principal',
          'Texto com negrito, forte, itálico, ênfase, riscado e código.',
          'Veja o guia, capa, [nota literal] (sem url) e [quebrado](sem-fechar.',
          'Citação em bloco.',
          'Item de lista.',
          'const x = 1;',
          'Fim.'
        ].join('\n\n')
      );
    });

    it('deve ler conteúdo via arquivo.text quando disponível e usar FileReader como fallback', async () => {
      const arquivoComText = {
        text: vi.fn(async () => 'Via text()')
      } as unknown as File;
      const arquivoSemText = new File(['Via FileReader'], 'nota.txt', { type: 'text/plain' });

      const textoDireto = await lerTextoArquivo(arquivoComText);
      const textoFallback = await lerTextoArquivo(arquivoSemText);

      expect(textoDireto).toBe('Via text()');
      expect(textoFallback).toBe('Via FileReader');
    });

    it('deve rejeitar leitura quando FileReader falhar no fallback', async () => {
      const arquivo = new File(['x'], 'erro.txt', { type: 'text/plain' });
      const fileReaderOriginal = globalThis.FileReader;
      class FileReaderErroMock {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        result: string | null = null;

        readAsText(): void {
          this.onerror?.();
        }
      }
      (globalThis as { FileReader: typeof FileReader }).FileReader =
        FileReaderErroMock as unknown as typeof FileReader;

      try {
        const promessa = lerTextoArquivo(arquivo);

        await expect(promessa).rejects.toThrow('Erro ao ler o arquivo.');
      } finally {
        (globalThis as { FileReader: typeof FileReader }).FileReader = fileReaderOriginal;
      }
    });
  });

  describe('formatarTituloAba', () => {
    it('deve retornar Audile quando vazio e prefixar o início do primeiro parágrafo quando preenchido', () => {
      const textoCurto = '\n\n  Capítulo 1   —   Introdução\nSegundo parágrafo.';
      const textoLongo =
        'Dizem que em Náucratis, no Egito, existiu um antigo deus ligado à ave sagrada Íbis.';
      const palavraGigante = 'a'.repeat(60);

      const tituloVazio = formatarTituloAba('');
      const tituloEspacos = formatarTituloAba('   \n\t  ');
      const tituloCurto = formatarTituloAba(textoCurto);
      const tituloLongo = formatarTituloAba(textoLongo);
      const tituloPalavraGigante = formatarTituloAba(palavraGigante);

      expect(tituloVazio).toBe('Audile');
      expect(tituloEspacos).toBe('Audile');
      expect(tituloCurto).toBe('Audile | Capítulo 1 — Introdução');
      expect(tituloLongo).toBe('Audile | Dizem que em Náucratis, no Egito, existiu um…');
      expect(tituloPalavraGigante).toBe(`Audile | ${'a'.repeat(48)}…`);
    });
  });
});
