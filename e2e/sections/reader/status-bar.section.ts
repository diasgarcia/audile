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

  async expectStatsUnoccluded(): Promise<void> {
    await expect(this.stats).toBeVisible();
    const isAboveOverlays = await this.stats.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;

      const statsZ = Number.parseInt(getComputedStyle(element).zIndex, 10);
      const effectiveStatsZ = Number.isNaN(statsZ) ? 0 : statsZ;
      const overlays = Array.from(document.querySelectorAll<HTMLElement>('.page-fade'));

      return overlays.every((overlay) => {
        const style = getComputedStyle(overlay);
        if (style.display === 'none' || style.visibility === 'hidden') return true;
        const overlayRect = overlay.getBoundingClientRect();
        const intersects =
          rect.left < overlayRect.right &&
          rect.right > overlayRect.left &&
          rect.top < overlayRect.bottom &&
          rect.bottom > overlayRect.top;
        if (!intersects) return true;
        const overlayZ = Number.parseInt(style.zIndex, 10);
        return effectiveStatsZ > (Number.isNaN(overlayZ) ? 0 : overlayZ);
      });
    });

    expect(isAboveOverlays).toBe(true);
  }

  async expectStatsEmpty(): Promise<void> {
    await expect(this.stats).toHaveText('');
  }
}
