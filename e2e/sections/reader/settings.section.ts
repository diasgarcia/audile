import { expect, Locator, Page } from '@playwright/test';
import {
  type E2eFontLabel,
  type E2eLanguage,
  type E2eTheme,
  type E2eTranslateSource
} from '../../data/options.data';

export class SettingsSection {
  readonly htmlRoot: Locator;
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
  readonly languageOption: (code: string) => Locator;
  readonly voiceOption: (index: number) => Locator;
  readonly translateSourceOption: (code: string) => Locator;
  readonly translateTargetOption: (code: string) => Locator;

  constructor(page: Page) {
    this.htmlRoot = page.locator('html');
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
    this.languageOption = (code: string) => this.drawer.getByTestId(`language-option-${code}`);
    this.voiceOption = (index: number) => this.voiceDrawer.getByTestId(`voice-option-${index}`);
    this.translateSourceOption = (code: string) =>
      this.translateDrawer.getByTestId(`translate-source-option-${code}`);
    this.translateTargetOption = (code: string) =>
      this.translateDrawer.getByTestId(`translate-target-option-${code}`);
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

  async selectLanguage(code: E2eLanguage): Promise<void> {
    await this.languageOption(code).click();
  }

  async selectVoiceByIndex(index: number): Promise<void> {
    const open = await this.voiceDrawer.evaluate((el) => el.classList.contains('is-open'));
    if (!open) {
      await this.voiceToggleButton.click();
      await expect(this.voiceDrawer).toHaveClass(/\bis-open\b/);
    }
    await this.voiceOption(index).click();
  }

  async toggleTranslateDrawer(): Promise<void> {
    await this.translateToggleButton.click();
    await expect(this.translateDrawer).toHaveClass(/\bis-open\b/);
  }

  async selectTranslateSource(code: E2eTranslateSource): Promise<void> {
    await this.translateSourceButton.click();
    await this.translateSourceOption(code).click();
  }

  async selectTranslateTarget(code: E2eLanguage): Promise<void> {
    await this.translateTargetButton.click();
    await this.translateTargetOption(code).click();
  }

  async confirmTranslation(): Promise<void> {
    await this.translateConfirmButton.click();
  }

  async expectTheme(theme: E2eTheme): Promise<void> {
    await expect(this.htmlRoot).toHaveAttribute('data-theme', theme);
  }

  async expectLanguage(code: E2eLanguage): Promise<void> {
    await expect(this.htmlRoot).toHaveAttribute('lang', code);
    await expect(this.languageOption(code)).toHaveClass(/\bis-selected\b/);
  }

  async expectFontLabel(label: E2eFontLabel): Promise<void> {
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
