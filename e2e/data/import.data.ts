import path from 'node:path';

const DATA_FILES_DIR = path.resolve(process.cwd(), 'e2e', 'data', 'files');

export interface ImportData {
  readonly homeRoute: string;
  readonly markdown: {
    readonly filename: string;
    readonly mimeType: string;
    readonly content: Buffer;
    readonly expectedCleanedText: string;
    readonly expectedTabTitle: string;
  };
  readonly cropper: {
    readonly imagePaths: readonly string[];
    readonly queueSize: number;
    readonly secondItemIndex: number;
  };
  readonly pdf: {
    readonly filePath: string;
    readonly totalPages: number;
    readonly rangeStart: number;
    readonly rangeEnd: number;
    readonly expectedPage2: string;
    readonly expectedPage3: string;
  };
  readonly translation: {
    readonly sourceEnglish: 'en';
    readonly sourcePortuguese: 'pt';
    readonly targetPortuguese: 'pt-BR';
  };
}

export function createImportData(): ImportData {
  const ocrSampleImage = path.join(DATA_FILES_DIR, 'ocr-sample.png');
  const rawMarkdown = [
    '# Título Importado',
    '',
    'Texto com **negrito**, *itálico* e [link limpo](https://audile.diasgarcia.com).'
  ].join('\n');

  return {
    homeRoute: '/',
    markdown: {
      filename: 'nota.md',
      mimeType: 'text/markdown',
      content: Buffer.from(rawMarkdown, 'utf-8'),
      expectedCleanedText: 'Título Importado\n\nTexto com negrito, itálico e link limpo.',
      expectedTabTitle: 'Audile | Título Importado'
    },
    cropper: {
      imagePaths: [ocrSampleImage, ocrSampleImage],
      queueSize: 2,
      secondItemIndex: 1
    },
    pdf: {
      filePath: path.join(DATA_FILES_DIR, 'sample-16-pages.pdf'),
      totalPages: 16,
      rangeStart: 2,
      rangeEnd: 3,
      expectedPage2: 'Pagina 2 do PDF de teste E2E.',
      expectedPage3: 'Pagina 3 do PDF de teste E2E.'
    },
    translation: {
      sourceEnglish: 'en',
      sourcePortuguese: 'pt',
      targetPortuguese: 'pt-BR'
    }
  };
}
