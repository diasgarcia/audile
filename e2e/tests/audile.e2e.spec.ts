import { test } from '../fixtures/e2e.fixture';

test.describe('audile', () => {
  test(
    'should handle reading flow, reload resume, shortcuts and empty placeholder in dark theme',
    { tag: ['@e2e', '@reading'] },
    async ({ readerPage, readingData }) => {
      await readerPage.goto(readingData.homeRoute);
      await readerPage.expectLoaded();
      await readerPage.expectNoHorizontalOverflow();
      await readerPage.toolbar.expectNoDomTextNodes();
      await readerPage.settings.expectTheme(readingData.defaultTheme);
      await readerPage.expectTitle(readingData.titles.filled);

      await readerPage.editor.replaceContent(readingData.fullText);
      await readerPage.expectTitle(readingData.titles.shortText);
      await readerPage.statusBar.expectStatsContain(readingData.wordsLabel);

      await readerPage.toolbar.playOrPause();
      await readerPage.editor.expectReadingMode(true);
      await readerPage.toolbar.expectStopVisible(true);
      await readerPage.expectActiveSpeech(
        readingData.firstSentence,
        readingData.normalSpeed.value,
        readingData.defaultLanguage
      );

      await readerPage.toolbar.cycleSpeed();
      await readerPage.toolbar.expectSpeedLabel(readingData.fastSpeed.label);
      await readerPage.expectActiveSpeech(
        readingData.firstSentence,
        readingData.fastSpeed.value,
        readingData.defaultLanguage
      );

      await readerPage.pressKey(readingData.keys.nextSentence);
      await readerPage.expectActiveSpeech(
        readingData.resumedSentence,
        readingData.fastSpeed.value,
        readingData.defaultLanguage
      );
      await readerPage.expectSavedPositionPositive(true);

      await readerPage.pressKey(readingData.keys.pauseToggle);
      await readerPage.editor.expectReadingMode(true);
      await readerPage.pressKey(readingData.keys.pauseToggle);
      await readerPage.expectActiveSpeech(
        readingData.resumedSentence,
        readingData.fastSpeed.value,
        readingData.defaultLanguage
      );

      await readerPage.reload();
      await readerPage.expectLoaded();
      await readerPage.editor.expectText(readingData.fullText);
      await readerPage.editor.expectBookmarkHighlight(true);
      await readerPage.expectSavedPositionPositive(true);

      await readerPage.editor.clickAtStart();
      await readerPage.toolbar.playOrPause();
      await readerPage.statusBar.expectToast(readingData.messages.resuming);
      await readerPage.expectActiveSpeech(
        readingData.resumedSentence,
        readingData.fastSpeed.value,
        readingData.defaultLanguage
      );

      await readerPage.pressKey(readingData.keys.escape);
      await readerPage.editor.expectReadingMode(false);
      await readerPage.editor.expectBookmarkHighlight(true);

      await readerPage.editor.selectPrefix(readingData.selectionPrefixLength);
      await readerPage.toolbar.playOrPause();
      await readerPage.expectActiveSpeech(
        readingData.firstSentence,
        readingData.fastSpeed.value,
        readingData.defaultLanguage
      );

      await readerPage.pressKey(readingData.keys.nextSentence);
      await readerPage.pressKey(readingData.keys.nextSentence);
      await readerPage.expectActiveSpeech(
        readingData.finalSentence,
        readingData.fastSpeed.value,
        readingData.defaultLanguage
      );
      await readerPage.finishCurrentSentence();
      await readerPage.editor.expectReadingMode(false);
      await readerPage.expectSavedPositionPositive(false);

      await readerPage.toolbar.playOrPause();
      await readerPage.pressKey(readingData.keys.nextSentence);
      await readerPage.expectSavedPositionPositive(true);
      await readerPage.pressKey(readingData.keys.escape);
      await readerPage.pressKey(readingData.keys.escape);
      await readerPage.statusBar.expectToast(readingData.messages.positionReset);
      await readerPage.expectSavedPositionPositive(false);
      await readerPage.editor.expectText(readingData.fullText);

      await readerPage.pressKey(readingData.keys.escape);
      await readerPage.editor.expectEmpty();
      await readerPage.expectTitle(readingData.titles.empty);
      await readerPage.statusBar.expectStatsEmpty();
      await readerPage.editor.expectPlaceholderVisible(true);

      await readerPage.editor.clickEmptyToHidePlaceholder();
      await readerPage.editor.expectPlaceholderVisible(false);
      await readerPage.editor.blurEditor();
      await readerPage.editor.expectPlaceholderVisible(true);
    }
  );

  test(
    'should handle paged mode, scrubber, persisted preferences and locked pagination while speaking',
    { tag: ['@e2e', '@pagination', '@preferences'] },
    async ({ readerPage, paginationData }) => {
      await readerPage.goto(paginationData.homeRoute);
      await readerPage.expectLoaded();
      await readerPage.editor.replaceContent(paginationData.longText);

      await readerPage.toolbar.toggleSettings();
      await readerPage.settings.expectOpen();
      await readerPage.settings.toggleLayout();
      await readerPage.settings.toggleTheme();
      await readerPage.settings.cycleFontSize();
      await readerPage.settings.selectLanguage(paginationData.englishLanguage);
      await readerPage.settings.selectVoiceByIndex(paginationData.secondaryVoice.index);

      await readerPage.editor.expectPagedMode(true);
      await readerPage.settings.expectTheme(paginationData.lightTheme);
      await readerPage.settings.expectFontLabel(paginationData.largeFont);
      await readerPage.settings.expectLanguage(paginationData.englishLanguage);
      await readerPage.settings.expectActiveVoiceContains(paginationData.secondaryVoice.displayName);
      await readerPage.expectNoHorizontalOverflow();

      await readerPage.reload();
      await readerPage.expectLoaded();
      await readerPage.editor.expectPagedMode(true);
      await readerPage.settings.expectTheme(paginationData.lightTheme);
      await readerPage.statusBar.expectStatsContain(paginationData.pagePrefix);
      await readerPage.statusBar.expectStatsUnoccluded();
      await readerPage.editor.expectScrubberVisible();

      await readerPage.toolbar.toggleSettings();
      await readerPage.settings.expectFontLabel(paginationData.largeFont);
      await readerPage.settings.expectLanguage(paginationData.englishLanguage);
      await readerPage.settings.expectActiveVoiceContains(paginationData.secondaryVoice.displayName);
      await readerPage.toolbar.toggleSettings();

      await readerPage.pressKey(paginationData.keys.nextPage);
      await readerPage.editor.scrubToRatio(paginationData.scrubRatio);
      await readerPage.editor.expectScrubberLabelNot(paginationData.singlePageLabel);

      await readerPage.toolbar.playOrPause();
      await readerPage.editor.expectPaginationLocked(true);
      await readerPage.pressKey(paginationData.keys.nextSentence);
      await readerPage.expectSavedPositionPositive(true);

      await readerPage.reload();
      await readerPage.expectLoaded();
      await readerPage.editor.expectPagedMode(true);
      await readerPage.editor.expectBookmarkHighlight(true);
      await readerPage.expectNoHorizontalOverflow();
    }
  );

  test(
    'should import markdown, handle image cropper queue, extract PDF page range and validate translate drawer',
    { tag: ['@e2e', '@import', '@translation'] },
    async ({ readerPage, importData }) => {
      await readerPage.goto(importData.homeRoute);
      await readerPage.expectLoaded();
      await readerPage.toolbar.clear();
      await readerPage.editor.expectEmpty();

      await readerPage.toolbar.uploadFile(
        importData.markdown.filename,
        importData.markdown.mimeType,
        importData.markdown.content
      );
      await readerPage.editor.expectText(importData.markdown.expectedCleanedText);
      await readerPage.expectTitle(importData.markdown.expectedTabTitle);

      await readerPage.toolbar.uploadFilePaths([...importData.cropper.imagePaths]);
      await readerPage.cropper.expectOpenWithQueue(importData.cropper.queueSize);
      await readerPage.cropper.selectQueueItem(importData.cropper.secondItemIndex);
      await readerPage.cropper.rotate();
      await readerPage.cropper.cancel();
      await readerPage.editor.expectText(importData.markdown.expectedCleanedText);

      await readerPage.toolbar.clear();
      await readerPage.toolbar.uploadFilePaths(importData.pdf.filePath);
      await readerPage.pdfRange.expectOpen(importData.pdf.totalPages);
      await readerPage.pdfRange.selectRangeAndConfirm(
        importData.pdf.rangeStart,
        importData.pdf.rangeEnd
      );
      await readerPage.editor.expectContainsText(importData.pdf.expectedPage2);
      await readerPage.editor.expectContainsText(importData.pdf.expectedPage3);

      await readerPage.toolbar.toggleSettings();
      await readerPage.settings.expectOpen();
      await readerPage.settings.toggleTranslateDrawer();
      await readerPage.settings.selectTranslateSource(importData.translation.sourceEnglish);
      await readerPage.settings.selectTranslateTarget(importData.translation.targetPortuguese);
      await readerPage.settings.expectTranslateConfirmEnabled(true);
      await readerPage.settings.selectTranslateSource(importData.translation.sourcePortuguese);
      await readerPage.settings.expectTranslateConfirmEnabled(false);
    }
  );

  test(
    'should share short text via hash link and long text via txt download',
    { tag: ['@e2e', '@share'] },
    async ({ readerPage, shareData }) => {
      await readerPage.goto(shareData.homeRoute);
      await readerPage.expectLoaded();

      await readerPage.editor.replaceContent(shareData.shortText);
      await readerPage.shareAndOpenCopiedLink(
        shareData.messages.linkCopied,
        shareData.hashPrefix
      );
      await readerPage.statusBar.expectToast(shareData.messages.receivedViaLink);
      await readerPage.editor.expectText(shareData.shortText);
      await readerPage.expectSavedPositionPositive(false);

      await readerPage.editor.replaceContent(shareData.longText);
      await readerPage.shareLongTextExpectTxtDownload(
        shareData.txtFilename,
        shareData.messages.txtDownloaded
      );
    }
  );
});
