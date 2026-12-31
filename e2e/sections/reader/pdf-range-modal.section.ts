import { expect, Locator, Page } from '@playwright/test';

export class PdfRangeModalSection {
  readonly modal: Locator;
  readonly title: Locator;
  readonly startInput: Locator;
  readonly endInput: Locator;
  readonly cancelButton: Locator;
  readonly confirmButton: Locator;

  constructor(page: Page) {
    this.modal = page.getByTestId('pdf-range-modal');
    this.title = page.getByTestId('pdf-range-title');
    this.startInput = page.getByTestId('pdf-range-start-input');
    this.endInput = page.getByTestId('pdf-range-end-input');
    this.cancelButton = page.getByTestId('pdf-range-cancel-button');
    this.confirmButton = page.getByTestId('pdf-range-confirm-button');
  }

  async expectOpen(pageCount: number): Promise<void> {
    await expect(this.modal).toBeVisible();
    await expect(this.title).toContainText(`${pageCount} páginas`);
  }

  async selectRangeAndConfirm(start: number, end: number): Promise<void> {
    await this.startInput.fill(String(start));
    await this.endInput.fill(String(end));
    await this.confirmButton.click();
    await expect(this.modal).toHaveCount(0);
  }
}
