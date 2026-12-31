import { expect, Locator, Page } from '@playwright/test';

export class StatusBarSection {
  readonly toast: Locator;
  readonly stats: Locator;

  constructor(page: Page) {
    this.toast = page.getByTestId('status-toast');
    this.stats = page.getByTestId('reading-stats');
  }

  async expectToast(expected: string | RegExp, timeout?: number): Promise<void> {
    await expect(this.toast).toHaveText(expected, timeout ? { timeout } : undefined);
  }

  async expectStatsContain(fragment: string | RegExp): Promise<void> {
    await expect(this.stats).toContainText(fragment);
  }

  async expectStatsEmpty(): Promise<void> {
    await expect(this.stats).toHaveText('');
  }
}
