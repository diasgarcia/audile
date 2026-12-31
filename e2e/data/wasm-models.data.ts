import path from 'node:path';

const DATA_FILES_DIR = path.resolve(process.cwd(), 'e2e', 'data', 'files');

export interface WasmModelsData {
  readonly homeRoute: string;
  readonly inferenceTimeoutMs: number;
  readonly ocr: {
    readonly imagePath: string;
    readonly expectedPattern: RegExp;
  };
  readonly translation: {
    readonly englishInput: string;
    readonly initialLanguage: 'en-US';
    readonly source: 'en';
    readonly target: 'pt-BR';
    readonly expectedPattern: RegExp;
    readonly doneToast: string;
  };
}

export function createWasmModelsData(): WasmModelsData {
  return {
    homeRoute: '/',
    inferenceTimeoutMs: 90_000,
    ocr: {
      imagePath: path.join(DATA_FILES_DIR, 'ocr-sample.png'),
      expectedPattern: /audile.*ocr/i
    },
    translation: {
      englishInput: 'Good morning, welcome to the reading application.',
      initialLanguage: 'en-US',
      source: 'en',
      target: 'pt-BR',
      expectedPattern: /bom dia/i,
      doneToast: 'Traduzido para Português'
    }
  };
}
