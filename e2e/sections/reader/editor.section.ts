import { expect, Locator, Page } from '@playwright/test';

export class EditorSection {
  readonly pageContainer: Locator;
  readonly viewport: Locator;
  readonly track: Locator;
  readonly input: Locator;
  readonly prevPageButton: Locator;
  readonly nextPageButton: Locator;
  readonly scrubber: Locator;
  readonly scrubberTrack: Locator;
  readonly scrubberBadge: Locator;

  constructor(private readonly page: Page) {
    this.pageContainer = page.getByTestId('editor-page');
    this.viewport = page.getByTestId('editor-viewport');
    this.track = page.getByTestId('editor-track');
    this.input = page.getByTestId('editor-input');
    this.prevPageButton = page.getByTestId('page-prev-button');
    this.nextPageButton = page.getByTestId('page-next-button');
    this.scrubber = page.getByTestId('page-scrubber');
    this.scrubberTrack = page.getByTestId('page-scrubber-track');
    this.scrubberBadge = page.getByTestId('page-scrubber-badge');
  }

  async replaceContent(text: string): Promise<void> {
    await this.input.evaluate((el: HTMLElement, value: string) => {
      el.focus();
      el.textContent = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);
  }

  async clickAtStart(): Promise<void> {
    await this.input.evaluate((el: HTMLElement) => {
      el.focus();
      const firstNode = el.firstChild;
      if (!firstNode) return;
      const range = document.createRange();
      range.setStart(firstNode, 0);
      range.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    });
  }

  async selectPrefix(length: number): Promise<void> {
    await this.input.evaluate((el: HTMLElement, endOffset: number) => {
      el.focus();
      const firstNode = el.firstChild;
      if (!firstNode) return;
      const range = document.createRange();
      range.setStart(firstNode, 0);
      range.setEnd(firstNode, Math.min(endOffset, firstNode.textContent?.length ?? 0));
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }, length);
  }

  async clickEmptyToHidePlaceholder(): Promise<void> {
    await this.input.click({ position: { x: 24, y: 56 } });
  }

  async blurEditor(): Promise<void> {
    await this.input.evaluate((el: HTMLElement) => el.blur());
  }

  async scrubToRatio(ratio: number): Promise<void> {
    const box = await this.scrubberTrack.boundingBox();
    expect(box).not.toBeNull();
    const targetX = box!.x + box!.width * ratio;
    const targetY = box!.y + box!.height / 2;
    await this.page.mouse.move(targetX, targetY);
    await this.page.mouse.down();
    await this.page.mouse.up();
  }

  async expectText(expected: string): Promise<void> {
    await expect
      .poll(() =>
        this.input.evaluate((el: HTMLElement) =>
          el.innerText.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
        )
      )
      .toBe(expected.trim());
  }

  async expectContainsText(fragment: string): Promise<void> {
    await expect(this.input).toContainText(fragment);
  }

  async expectMatchesText(pattern: RegExp, timeout?: number): Promise<void> {
    await expect(this.input).toHaveText(pattern, timeout ? { timeout } : undefined);
  }

  async expectEmpty(): Promise<void> {
    await expect(this.input).toHaveText('');
  }

  async expectPlaceholderVisible(visible: boolean): Promise<void> {
    if (visible) {
      await expect(this.input).toHaveClass(/\bvazio\b/);
    } else {
      await expect(this.input).not.toHaveClass(/\bvazio\b/);
    }
  }

  async expectReadingMode(active: boolean): Promise<void> {
    await expect(this.input).toHaveAttribute('contenteditable', active ? 'false' : 'true');
  }

  async expectPagedMode(paged: boolean): Promise<void> {
    if (paged) {
      await expect(this.pageContainer).toHaveClass(/\bmodo-paginado\b/);
    } else {
      await expect(this.pageContainer).not.toHaveClass(/\bmodo-paginado\b/);
    }
  }

  async expectPaginationLocked(locked: boolean): Promise<void> {
    if (locked) {
      await expect(this.viewport).toHaveClass(/\bis-locked\b/);
    } else {
      await expect(this.viewport).not.toHaveClass(/\bis-locked\b/);
    }
  }

  async expectScrubberVisible(): Promise<void> {
    await expect(this.scrubber).toBeVisible();
  }

  async expectScrubberLabelNot(label: string): Promise<void> {
    await expect(this.scrubberBadge).not.toHaveAttribute('data-label', label);
  }

  async expectBookmarkHighlight(present: boolean): Promise<void> {
    await expect
      .poll(() =>
        this.page.evaluate(() => {
          const highlights = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
          return Boolean(highlights?.has('audile-marcador'));
        })
      )
      .toBe(present);
  }
}
