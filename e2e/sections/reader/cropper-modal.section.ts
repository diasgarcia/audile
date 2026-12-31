import { expect, Locator, Page } from '@playwright/test';

export class CropperModalSection {
  readonly modal: Locator;
  readonly cropBox: Locator;
  readonly queue: Locator;
  readonly cancelButton: Locator;
  readonly rotateButton: Locator;
  readonly confirmButton: Locator;

  constructor(private readonly page: Page) {
    this.modal = page.getByTestId('cropper-modal');
    this.cropBox = page.getByTestId('cropper-box');
    this.queue = page.getByTestId('cropper-queue');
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
    await expect(this.page.getByTestId(`cropper-queue-item-${count - 1}`)).toBeVisible();
  }

  async selectQueueItem(index: number): Promise<void> {
    await this.page.getByTestId(`cropper-queue-item-${index}`).click();
    await expect(this.page.getByTestId(`cropper-queue-item-${index}`)).toHaveClass(/\bis-active\b/);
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
