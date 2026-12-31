import { expect, Locator, Page } from '@playwright/test';

export class ToolbarSection {
  readonly root: Locator;
  readonly playButton: Locator;
  readonly stopButton: Locator;
  readonly moreButton: Locator;
  readonly actionsDrawer: Locator;
  readonly speedButton: Locator;
  readonly settingsButton: Locator;
  readonly pasteButton: Locator;
  readonly fileButton: Locator;
  readonly fileInput: Locator;
  readonly shareButton: Locator;
  readonly clearButton: Locator;

  constructor(private readonly page: Page) {
    this.root = page.getByTestId('toolbar');
    this.playButton = page.getByTestId('play-button');
    this.stopButton = page.getByTestId('stop-button');
    this.moreButton = page.getByTestId('more-button');
    this.actionsDrawer = page.getByTestId('actions-drawer');
    this.speedButton = page.getByTestId('speed-button');
    this.settingsButton = page.getByTestId('settings-button');
    this.pasteButton = page.getByTestId('paste-button');
    this.fileButton = page.getByTestId('file-button');
    this.fileInput = page.getByTestId('file-input');
    this.shareButton = page.getByTestId('share-button');
    this.clearButton = page.getByTestId('clear-button');
  }

  async playOrPause(): Promise<void> {
    await this.playButton.click();
  }

  async stop(): Promise<void> {
    await this.stopButton.click();
  }

  async openActions(): Promise<void> {
    const open = await this.actionsDrawer.evaluate((el) => el.classList.contains('is-open'));
    if (!open) {
      await this.moreButton.click();
      await expect(this.actionsDrawer).toHaveClass(/\bis-open\b/);
    }
  }

  async cycleSpeed(): Promise<void> {
    await this.openActions();
    await this.speedButton.click();
  }

  async toggleSettings(): Promise<void> {
    await this.openActions();
    await this.settingsButton.click();
  }

  async share(): Promise<void> {
    await this.openActions();
    await this.shareButton.click();
  }

  async clear(): Promise<void> {
    await this.openActions();
    await this.clearButton.click();
  }

  async uploadFile(name: string, mimeType: string, buffer: Buffer): Promise<void> {
    await this.fileInput.setInputFiles({ name, mimeType, buffer });
  }

  async uploadFilePaths(filePaths: string | string[]): Promise<void> {
    await this.fileInput.setInputFiles(filePaths);
  }

  async expectSpeedLabel(label: string): Promise<void> {
    await this.openActions();
    await expect(this.speedButton).toHaveAttribute('data-label', label);
  }

  async expectStopVisible(visible: boolean): Promise<void> {
    if (visible) {
      await expect(this.stopButton).toBeVisible();
    } else {
      await expect(this.stopButton).toHaveCount(0);
    }
  }

  async expectNoDomTextNodes(): Promise<void> {
    const textContent = await this.root.evaluate((el) => (el.textContent || '').trim());
    expect(textContent).toBe('');
    await expect(this.root).toHaveAttribute('aria-hidden', 'true');
  }
}
