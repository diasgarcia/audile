import { test } from '../../fixtures/e2e.fixture';

test.describe('audile — real WASM models', () => {
  test(
    'should extract real text from image using PaddleOCR ONNX in Web Worker',
    { tag: ['@e2e', '@external-dependency', '@wasm', '@ocr'] },
    async ({ readerPage, wasmModelsData }) => {
      await readerPage.goto(wasmModelsData.homeRoute);
      await readerPage.expectLoaded();
      await readerPage.toolbar.clear();
      await readerPage.editor.expectEmpty();

      await readerPage.toolbar.uploadFilePaths(wasmModelsData.ocr.imagePath);
      await readerPage.cropper.expectOpen();
      await readerPage.cropper.confirm();

      await readerPage.editor.expectMatchesText(
        wasmModelsData.ocr.expectedPattern,
        wasmModelsData.inferenceTimeoutMs
      );
    }
  );

  test(
    'should translate real text from English to Portuguese using Bergamot WASM and switch reader language',
    { tag: ['@e2e', '@external-dependency', '@wasm', '@translation'] },
    async ({ readerPage, wasmModelsData }) => {
      await readerPage.goto(wasmModelsData.homeRoute);
      await readerPage.expectLoaded();
      await readerPage.editor.replaceContent(wasmModelsData.translation.englishInput);

      await readerPage.toolbar.toggleSettings();
      await readerPage.settings.expectOpen();
      await readerPage.settings.selectLanguage(wasmModelsData.translation.initialLanguage);
      await readerPage.settings.toggleTranslateDrawer();
      await readerPage.settings.selectTranslateSource(wasmModelsData.translation.source);
      await readerPage.settings.selectTranslateTarget(wasmModelsData.translation.target);
      await readerPage.settings.confirmTranslation();

      await readerPage.statusBar.expectToast(
        wasmModelsData.translation.doneToast,
        wasmModelsData.inferenceTimeoutMs
      );
      await readerPage.editor.expectMatchesText(
        wasmModelsData.translation.expectedPattern,
        wasmModelsData.inferenceTimeoutMs
      );
      await readerPage.settings.expectLanguage(wasmModelsData.translation.target);
    }
  );
});
