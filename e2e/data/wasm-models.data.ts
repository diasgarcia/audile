import path from 'node:path';
import {
  E2E_LANGUAGES,
  E2E_TRANSLATE_SOURCES,
  type E2eLanguage,
  type E2eTranslateSource
} from './options.data';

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
    readonly initialLanguage: E2eLanguage;
    readonly source: E2eTranslateSource;
    readonly target: E2eLanguage;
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
      initialLanguage: E2E_LANGUAGES.enUs,
      source: E2E_TRANSLATE_SOURCES.en,
      target: E2E_LANGUAGES.ptBr,
      expectedPattern: /bom dia/i,
      doneToast: 'Traduzido para Português'
    }
  };
}
