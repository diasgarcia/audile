import { Page } from '@playwright/test';
import { DEFAULT_MOCK_VOICES, MockVoice } from '../../data/reading.data';

export class SpeechMockService {
  constructor(private readonly page: Page) {}

  async install(voices: readonly MockVoice[] = DEFAULT_MOCK_VOICES): Promise<void> {
    await this.page.addInitScript((mockVoices) => {
      interface MockUtterance {
        text: string;
        lang: string;
        rate: number;
        voice: MockVoice | null;
        onstart: (() => void) | null;
        onboundary: ((event: unknown) => void) | null;
        onend: (() => void) | null;
        onerror: ((event: unknown) => void) | null;
      }

      let queue: MockUtterance[] = [];
      const history: { text: string; lang: string; rate: number; voiceName: string }[] = [];

      class MockSpeechSynthesisUtterance implements MockUtterance {
        lang = 'pt-BR';
        rate = 1;
        voice: MockVoice | null = null;
        onstart: (() => void) | null = null;
        onboundary: ((event: unknown) => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((event: unknown) => void) | null = null;

        constructor(public text: string) {}
      }

      const mockSynth = {
        getVoices: () => mockVoices,
        speak: (utterance: MockUtterance) => {
          queue.push(utterance);
          history.push({
            text: utterance.text,
            lang: utterance.lang,
            rate: utterance.rate,
            voiceName: utterance.voice?.name ?? ''
          });
          if (queue.length === 1) {
            queueMicrotask(() => {
              if (queue[0] === utterance) {
                utterance.onstart?.();
              }
            });
          }
        },
        cancel: () => {
          queue = [];
        },
        addEventListener: () => undefined,
        removeEventListener: () => undefined
      };

      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        configurable: true,
        writable: true,
        value: MockSpeechSynthesisUtterance
      });

      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: mockSynth
      });

      Object.defineProperty(window, '__audileSpeechMock', {
        configurable: true,
        value: {
          finishCurrent: () => {
            const current = queue.shift();
            if (!current) return;
            current.onend?.();
            const next = queue[0];
            if (next) {
              next.onstart?.();
            }
          },
          getActive: () => {
            const current = queue[0];
            if (!current) return null;
            return {
              text: current.text,
              lang: current.lang,
              rate: current.rate,
              voiceName: current.voice?.name ?? ''
            };
          },
          getHistory: () => history
        }
      });
    }, voices);
  }

  async blockExternalAnalytics(): Promise<void> {
    await this.page.route('https://static.cloudflareinsights.com/**', (route) => route.abort());
    await this.page.route('https://cloudflareinsights.com/**', (route) => route.abort());
  }
}
