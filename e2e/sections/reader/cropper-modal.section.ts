import { expect, Locator, Page } from '@playwright/test';

export class CropperModalSection {
  readonly modal: Locator;
  readonly cropBox: Locator;
  readonly queue: Locator;
  readonly queueItem: (index: number) => Locator;
  readonly cancelButton: Locator;
  readonly rotateButton: Locator;
  readonly confirmButton: Locator;

  constructor(page: Page) {
    this.modal = page.getByTestId('cropper-modal');
    this.cropBox = page.getByTestId('cropper-box');
    this.queue = page.getByTestId('cropper-queue');
    this.queueItem = (index: number) => this.queue.getByTestId(`cropper-queue-item-${index}`);
    this.cancelButton = page.getByTestId('cropper-cancel-button');
    this.rotateButton = page.getByTestId('cropper-rotate-button');
    this.confirmButton = page.getByTestId('cropper-confirm-button');
  }

  async expectOpen(): Promise<void> {
    await expect(this.modal).toBeVisible();
    await expect(this.cropBox).toBeVisible();
  }

  async expectOpenWithQueue(count: number): Promise<void> {
    await this.expectOpen();
    await expect(this.queue).toBeVisible();
    await expect(this.queueItem(count - 1)).toBeVisible();
  }

  async selectQueueItem(index: number): Promise<void> {
    const item = this.queueItem(index);
    await item.click();
    await expect(item).toHaveClass(/\bis-active\b/);
  }

  async rotate(): Promise<void> {
    await this.rotateButton.click();
  }

  async confirm(): Promise<void> {
    await this.confirmButton.click();
    await expect(this.modal).toHaveCount(0);
  }

  async cancel(): Promise<void> {
    await this.cancelButton.click();
    await expect(this.modal).toHaveCount(0);
  }
}
