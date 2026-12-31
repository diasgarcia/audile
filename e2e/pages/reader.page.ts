import { expect, Locator, Page } from '@playwright/test';
import { CropperModalSection } from '../sections/reader/cropper-modal.section';
import { EditorSection } from '../sections/reader/editor.section';
import { PdfRangeModalSection } from '../sections/reader/pdf-range-modal.section';
import { SettingsSection } from '../sections/reader/settings.section';
import { StatusBarSection } from '../sections/reader/status-bar.section';
import { ToolbarSection } from '../sections/reader/toolbar.section';

interface SpeechRecord {
  readonly text: string;
  readonly lang: string;
  readonly rate: number;
  readonly voiceName: string;
}

interface AudileSpeechMockWindow extends Window {
  __audileSpeechMock?: {
    finishCurrent: () => void;
    getActive: () => SpeechRecord | null;
    getHistory: () => SpeechRecord[];
  };
}

export class ReaderPage {
  readonly editor: EditorSection;
  readonly toolbar: ToolbarSection;
  readonly settings: SettingsSection;
  readonly statusBar: StatusBarSection;
  readonly cropper: CropperModalSection;
  readonly pdfRange: PdfRangeModalSection;
  readonly repoLink: Locator;

  constructor(private readonly page: Page) {
    this.editor = new EditorSection(page);
    this.toolbar = new ToolbarSection(page);
    this.settings = new SettingsSection(page);
    this.statusBar = new StatusBarSection(page);
    this.cropper = new CropperModalSection(page);
    this.pdfRange = new PdfRangeModalSection(page);
    this.repoLink = page.getByTestId('repo-link');
  }

  async goto(path = '/'): Promise<void> {
    await this.page.goto(path);
  }

  async reload(): Promise<void> {
    await this.page.reload();
  }

  async pressKey(key: string): Promise<void> {
    await this.page.keyboard.press(key);
  }

  async finishCurrentSentence(): Promise<void> {
    await this.page.evaluate(() => {
      (window as AudileSpeechMockWindow).__audileSpeechMock?.finishCurrent();
    });
  }

  async shareAndOpenCopiedLink(expectedCopiedToast: string, expectedHashPrefix: string): Promise<void> {
    await this.toolbar.share();
    await this.statusBar.expectToast(expectedCopiedToast);
    const copiedLink = await this.page.evaluate(() => navigator.clipboard.readText());
    expect(copiedLink).toContain(expectedHashPrefix);
    await this.toolbar.clear();
    await this.editor.expectEmpty();
    await this.page.goto(copiedLink);
    await expect.poll(() => new URL(this.page.url()).hash).toBe('');
  }

  async shareLongTextExpectTxtDownload(
    expectedFilename: string,
    expectedToast: string
  ): Promise<void> {
    const downloadPromise = this.page.waitForEvent('download');
    await this.toolbar.share();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(expectedFilename);
    await this.statusBar.expectToast(expectedToast);
  }

  async expectLoaded(): Promise<void> {
    await expect(this.editor.input).toBeVisible();
    await expect(this.toolbar.root).toBeVisible();
    await expect(this.repoLink).toBeVisible();
  }

  async expectTitle(expected: string | RegExp): Promise<void> {
    await expect(this.page).toHaveTitle(expected);
  }

  async expectNoHorizontalOverflow(): Promise<void> {
    const overflow = await this.page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  }

  async expectActiveSpeech(
    expectedText: string,
    expectedRate?: number,
    expectedLang?: string
  ): Promise<void> {
    await expect
      .poll(() =>
        this.page.evaluate(
          () => (window as AudileSpeechMockWindow).__audileSpeechMock?.getActive()?.text ?? null
        )
      )
      .toBe(expectedText);

    if (expectedRate !== undefined) {
      await expect
        .poll(() =>
          this.page.evaluate(
            () => (window as AudileSpeechMockWindow).__audileSpeechMock?.getActive()?.rate ?? null
          )
        )
        .toBe(expectedRate);
    }

    if (expectedLang !== undefined) {
      await expect
        .poll(() =>
          this.page.evaluate(
            () => (window as AudileSpeechMockWindow).__audileSpeechMock?.getActive()?.lang ?? null
          )
        )
        .toBe(expectedLang);
    }
  }

  async expectSavedPositionPositive(positive: boolean): Promise<void> {
    await expect
      .poll(() =>
        this.page.evaluate(() => Number(window.localStorage.getItem('audile:posicao') || '0') > 0)
      )
      .toBe(positive);
  }
}
