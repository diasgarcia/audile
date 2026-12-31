import { test as base } from '@playwright/test';
import { createImportData, type ImportData } from '../data/import.data';
import { createPaginationData, type PaginationData } from '../data/pagination.data';
import { createReadingData, type ReadingData } from '../data/reading.data';
import { createShareData, type ShareData } from '../data/share.data';
import { createWasmModelsData, type WasmModelsData } from '../data/wasm-models.data';
import { ReaderPage } from '../pages/reader.page';
import { SpeechMockService } from '../services/mocks/speech.service';

type E2eFixtures = {
  _e2eConfig: void;
  speechMockService: SpeechMockService;
  readerPage: ReaderPage;
  readingData: ReadingData;
  paginationData: PaginationData;
  importData: ImportData;
  shareData: ShareData;
  wasmModelsData: WasmModelsData;
};

export const test = base.extend<E2eFixtures>({
  _e2eConfig: [
    async ({}, use, testInfo) => {
      if (testInfo.tags.some((tag) => ['@external-dependency', '@wasm'].includes(tag))) {
        testInfo.setTimeout(Math.max(testInfo.timeout, 120_000));
      }
      await use();
    },
    { auto: true }
  ],

  speechMockService: async ({ page }, use) => {
    await use(new SpeechMockService(page));
  },

  page: async ({ page }, use) => {
    const speechMockService = new SpeechMockService(page);
    await speechMockService.install();
    await speechMockService.blockExternalAnalytics();
    await use(page);
  },

  readerPage: async ({ page }, use) => {
    await use(new ReaderPage(page));
  },

  readingData: async ({}, use) => {
    await use(createReadingData());
  },

  paginationData: async ({}, use) => {
    await use(createPaginationData());
  },

  importData: async ({}, use) => {
    await use(createImportData());
  },

  shareData: async ({}, use) => {
    await use(createShareData());
  },

  wasmModelsData: async ({}, use) => {
    await use(createWasmModelsData());
  }
});

export { expect } from '@playwright/test';
