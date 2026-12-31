import { expect, Locator, Page } from '@playwright/test';

export class SettingsSection {
  readonly drawer: Locator;
  readonly fontSizeButton: Locator;
  readonly translateToggleButton: Locator;
  readonly layoutToggleButton: Locator;
  readonly themeToggleButton: Locator;
  readonly voiceToggleButton: Locator;
  readonly voiceDrawer: Locator;
  readonly translateDrawer: Locator;
  readonly translateSourceButton: Locator;
  readonly translateTargetButton: Locator;
  readonly translateConfirmButton: Locator;

  constructor(private readonly page: Page) {
    this.drawer = page.getByTestId('settings-drawer');
    this.fontSizeButton = page.getByTestId('font-size-button');
    this.translateToggleButton = page.getByTestId('translate-toggle-button');
    this.layoutToggleButton = page.getByTestId('layout-toggle-button');
    this.themeToggleButton = page.getByTestId('theme-toggle-button');
    this.voiceToggleButton = page.getByTestId('voice-toggle-button');
    this.voiceDrawer = page.getByTestId('voice-drawer');
    this.translateDrawer = page.getByTestId('translate-drawer');
    this.translateSourceButton = page.getByTestId('translate-source-button');
    this.translateTargetButton = page.getByTestId('translate-target-button');
    this.translateConfirmButton = page.getByTestId('translate-confirm-button');
  }

  async expectOpen(): Promise<void> {
    await expect(this.drawer).toHaveClass(/\bis-open\b/);
  }

  async toggleTheme(): Promise<void> {
    await this.themeToggleButton.click();
  }

  async toggleLayout(): Promise<void> {
    await this.layoutToggleButton.click();
  }

  async cycleFontSize(): Promise<void> {
    await this.fontSizeButton.click();
  }

  async selectLanguage(code: 'pt-BR' | 'en-US' | 'es-ES' | 'fr-FR' | 'de-DE' | 'it-IT'): Promise<void> {
    await this.page.getByTestId(`language-option-${code}`).click();
  }

  async selectVoiceByIndex(index: number): Promise<void> {
    const open = await this.voiceDrawer.evaluate((el) => el.classList.contains('is-open'));
    if (!open) {
      await this.voiceToggleButton.click();
      await expect(this.voiceDrawer).toHaveClass(/\bis-open\b/);
    }
    await this.page.getByTestId(`voice-option-${index}`).click();
  }

  async toggleTranslateDrawer(): Promise<void> {
    await this.translateToggleButton.click();
    await expect(this.translateDrawer).toHaveClass(/\bis-open\b/);
  }

  async selectTranslateSource(code: string): Promise<void> {
    await this.translateSourceButton.click();
    await this.page.getByTestId(`translate-source-option-${code}`).click();
  }

  async selectTranslateTarget(code: 'pt-BR' | 'en-US' | 'es-ES' | 'fr-FR' | 'de-DE' | 'it-IT'): Promise<void> {
    await this.translateTargetButton.click();
    await this.page.getByTestId(`translate-target-option-${code}`).click();
  }

  async confirmTranslation(): Promise<void> {
    await this.translateConfirmButton.click();
  }

  async expectTheme(theme: 'dark' | 'light'): Promise<void> {
    await expect(this.page.locator('html')).toHaveAttribute('data-theme', theme);
  }

  async expectLanguage(code: 'pt-BR' | 'en-US' | 'es-ES' | 'fr-FR' | 'de-DE' | 'it-IT'): Promise<void> {
    await expect(this.page.locator('html')).toHaveAttribute('lang', code);
    await expect(this.page.getByTestId(`language-option-${code}`)).toHaveClass(/\bis-selected\b/);
  }

  async expectFontLabel(label: 'A-' | 'A' | 'A+'): Promise<void> {
    await expect(this.fontSizeButton).toHaveAttribute('data-label', label);
  }

  async expectActiveVoiceContains(fragment: string): Promise<void> {
    await expect(this.voiceToggleButton).toHaveAttribute('data-name', new RegExp(fragment));
  }

  async expectTranslateConfirmEnabled(enabled: boolean): Promise<void> {
    if (enabled) {
      await expect(this.translateConfirmButton).toBeEnabled();
    } else {
      await expect(this.translateConfirmButton).toBeDisabled();
    }
  }
}
