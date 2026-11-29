import { describe, expect, it, vi } from 'vitest';
import { OcrTextBox } from '../models/reading.model';
import {
  calcularDimensoesDet,
  criarTensorDet,
  criarTensorRec,
  decodificarCtc,
  extrairCaixasTexto,
  extrairPixelsRedimensionados,
  montarTextoDeLinhas,
  ordenarCaixasLeitura,
  parsearDicionarioPaddle
} from './paddle-ocr.util';

describe('paddle-ocr.util', () => {
  it('deve parsear dicionário adicionando blank no índice 0 e espaço ao final', () => {
    const dict = parsearDicionarioPaddle('a\r\nb\n\nc\n');
    expect(dict).toEqual(['', 'a', 'b', 'c', ' ']);
  });

  it('deve calcular dimensões múltiplas de 32 respeitando maxSide e mínimo 32', () => {
    expect(calcularDimensoesDet(640, 480)).toEqual({ largura: 640, altura: 480 });
    expect(calcularDimensoesDet(1920, 960)).toEqual({ largura: 960, altura: 480 });
    expect(calcularDimensoesDet(10, 12)).toEqual({ largura: 32, altura: 32 });
    expect(calcularDimensoesDet(100, 100, 64)).toEqual({ largura: 64, altura: 64 });
  });

  it('deve montar tensores CHW BGR normalizados para det e rec', () => {
    // 2 pixels: [R=255, G=0, B=128, A=255] e [R=0, G=255, B=0, A=255]
    const rgba = new Uint8ClampedArray([255, 0, 128, 255, 0, 255, 0, 255]);

    const det = criarTensorDet(rgba, 2, 1);
    expect(det.length).toBe(6);
    expect(det[0]).toBeCloseTo((128 / 255 - 0.485) / 0.229, 4); // B pixel 0
    expect(det[1]).toBeCloseTo((0 - 0.485) / 0.229, 4); // B pixel 1
    expect(det[2]).toBeCloseTo((0 - 0.456) / 0.224, 4); // G pixel 0
    expect(det[3]).toBeCloseTo((1 - 0.456) / 0.224, 4); // G pixel 1
    expect(det[4]).toBeCloseTo((1 - 0.406) / 0.225, 4); // R pixel 0
    expect(det[5]).toBeCloseTo((0 - 0.406) / 0.225, 4); // R pixel 1

    const rec = criarTensorRec(rgba, 2, 1);
    expect(rec.length).toBe(6);
    expect(rec[0]).toBeCloseTo((128 / 255 - 0.5) / 0.5, 4); // B pixel 0
    expect(rec[3]).toBeCloseTo(1, 4); // G pixel 1
    expect(rec[4]).toBeCloseTo(1, 4); // R pixel 0
    expect(rec[5]).toBeCloseTo(-1, 4); // R pixel 1
  });

  it('deve extrair caixas conexas do mapa DBNet, ignorar ruídos e aplicar unclip', () => {
    const detW = 32;
    const detH = 32;
    const probMap = new Float32Array(detW * detH);

    // Ruído pequeno (2x2 -> ignorado por cont < 6 / boxW < 3)
    for (let y = 0; y < 2; y += 1) {
      for (let x = 0; x < 2; x += 1) {
        probMap[y * detW + x] = 0.9;
      }
    }

    // Bloco com score baixo (0.35 < 0.5 -> ignorado)
    for (let y = 2; y < 6; y += 1) {
      for (let x = 20; x < 26; x += 1) {
        probMap[y * detW + x] = 0.35;
      }
    }

    // Caixa válida em formato de U para exercitar expansão nos 4 vizinhos (esq, dir, cima, baixo)
    // Inclui píxeis na borda inferior/direita para exercitar limites do mapa
    for (let y = 12; y < 18; y += 1) {
      for (let x = 4; x < 16; x += 1) {
        if (y < 16 && x > 6 && x < 13) continue; // cria concavidade para visitar vizinhos para cima e esquerda
        probMap[y * detW + x] = 0.85;
      }
    }

    // Caixa encostada nas bordas direita e inferior (x=28..31, y=28..31)
    for (let y = 28; y < 32; y += 1) {
      for (let x = 28; x < 32; x += 1) {
        probMap[y * detW + x] = 0.9;
      }
    }

    const caixas = extrairCaixasTexto(probMap, detW, detH, 64, 64);

    expect(caixas.length).toBe(2);
    expect(caixas[0]!.x0).toBeLessThan(8);
    expect(caixas[0]!.y0).toBeLessThan(24);
    expect(caixas[0]!.x1).toBeGreaterThan(32);
    expect(caixas[0]!.y1).toBeGreaterThan(36);
    expect(caixas[0]!.score).toBeCloseTo(0.85, 2);

    expect(caixas[1]!.x1).toBe(64);
    expect(caixas[1]!.y1).toBe(64);
  });

  it('deve ordenar caixas em linhas visuais da esquerda para a direita e tratar lista vazia', () => {
    expect(ordenarCaixasLeitura([])).toEqual([]);

    const caixas: OcrTextBox[] = [
      { x0: 120, y0: 50, x1: 200, y1: 70, score: 0.9 },
      { x0: 20, y0: 10, x1: 90, y1: 30, score: 0.9 },
      { x0: 110, y0: 12, x1: 180, y1: 32, score: 0.9 },
      { x0: 10, y0: 52, x1: 90, y1: 72, score: 0.9 }
    ];

    const linhas = ordenarCaixasLeitura(caixas);

    expect(linhas.length).toBe(2);
    expect(linhas[0]!.map((c) => c.x0)).toEqual([20, 110]);
    expect(linhas[1]!.map((c) => c.x0)).toEqual([10, 120]);
  });

  it('deve decodificar saída CTC colapsando repetições, blanks e índices fora do dicionário', () => {
    const dict = ['', 'O', 'l', 'á', ' '];
    const numClasses = 6; // inclui índice 5 fora do dicionário para testar guarda
    // Sequência: [blank, O, O, blank, l, á, índice5(inexistente)]
    const seqLen = 7;
    const dados = new Float32Array(seqLen * numClasses);

    const definir = (t: number, c: number, prob: number) => {
      dados[t * numClasses + c] = prob;
    };

    definir(0, 0, 0.99);
    definir(1, 1, 0.9);
    definir(2, 1, 0.85);
    definir(3, 0, 0.95);
    definir(4, 2, 0.8);
    definir(5, 3, 0.7);
    definir(6, 5, 0.99);

    const res = decodificarCtc(dados, seqLen, numClasses, dict);
    expect(res.texto).toBe('Olá');
    expect(res.confianca).toBeCloseTo((0.9 + 0.8 + 0.7) / 3, 4);

    // Somente blanks -> texto vazio e confiança 0
    const apenasBlanks = new Float32Array(2 * numClasses);
    apenasBlanks[0] = 1;
    apenasBlanks[numClasses] = 1;
    expect(decodificarCtc(apenasBlanks, 2, numClasses, dict)).toEqual({
      texto: '',
      confianca: 0
    });
  });

  it('deve montar texto de linhas preservando quebras simples e parágrafos', () => {
    expect(montarTextoDeLinhas([])).toBe('');
    expect(montarTextoDeLinhas([{ texto: '', y0: 0, y1: 20 }])).toBe('');

    const texto = montarTextoDeLinhas([
      { texto: 'Primeira linha', y0: 10, y1: 30 },
      { texto: '', y0: 32, y1: 50 },
      { texto: 'Segunda linha', y0: 36, y1: 56 },
      { texto: 'Novo parágrafo', y0: 90, y1: 110 }
    ]);

    expect(texto).toBe('Primeira linha\nSegunda linha\n\nNovo parágrafo');
  });

  it('deve extrair pixels redimensionados liberando o canvas temporário e tratar contexto indisponível', () => {
    const pixels = new Uint8ClampedArray([10, 20, 30, 255]);
    const drawImage = vi.fn();
    const fillRect = vi.fn();
    const getImageData = vi.fn(() => ({ data: pixels }) as unknown as ImageData);
    const ctxMock = {
      fillStyle: '',
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low',
      fillRect,
      drawImage,
      getImageData
    };
    const tempCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ctxMock)
    } as unknown as HTMLCanvasElement;
    const docMock = {
      createElement: vi.fn(() => tempCanvas)
    } as unknown as Document;

    const origem = {} as HTMLCanvasElement;
    const saida = extrairPixelsRedimensionados(origem, 1, 2, 10, 20, 4, 8, docMock);

    expect(saida).toBe(pixels);
    expect(drawImage).toHaveBeenCalledWith(origem, 1, 2, 10, 20, 0, 0, 4, 8);
    expect(tempCanvas.width).toBe(0);
    expect(tempCanvas.height).toBe(0);

    const tempSemCtx = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => null)
    } as unknown as HTMLCanvasElement;
    const docSemCtx = {
      createElement: vi.fn(() => tempSemCtx)
    } as unknown as Document;

    expect(() => extrairPixelsRedimensionados(origem, 0, 0, 10, 10, 4, 4, docSemCtx)).toThrow(
      'Contexto 2D indisponível para OCR.'
    );
    expect(tempSemCtx.width).toBe(0);
    expect(tempSemCtx.height).toBe(0);
  });
});
