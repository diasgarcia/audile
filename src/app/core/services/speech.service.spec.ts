import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { SPEECH_SYNTHESIS_TOKEN, WINDOW_TOKEN } from '../tokens/browser.tokens';
import { SpeechService } from './speech.service';

interface MockUtteranceInstance {
  text: string;
  voice: SpeechSynthesisVoice | null;
  lang: string;
  rate: number;
  onend: (() => void) | null;
  onerror: ((event: SpeechSynthesisErrorEvent) => void) | null;
}

function criarMockSpeechEnv(vozesIniciais: Partial<SpeechSynthesisVoice>[] = []) {
  const utterances: MockUtteranceInstance[] = [];
  const synthListeners = new Map<string, Set<EventListener>>();
  const winListeners = new Map<string, Set<EventListener>>();
  let vozes = vozesIniciais as SpeechSynthesisVoice[];

  const synth = {
    getVoices: vi.fn(() => vozes),
    speak: vi.fn((u: MockUtteranceInstance) => {
      utterances.push(u);
    }),
    cancel: vi.fn(),
    addEventListener: vi.fn((tipo: string, cb: EventListener) => {
      if (!synthListeners.has(tipo)) synthListeners.set(tipo, new Set());
      synthListeners.get(tipo)!.add(cb);
    }),
    removeEventListener: vi.fn((tipo: string, cb: EventListener) => {
      synthListeners.get(tipo)?.delete(cb);
    }),
    dispararVoicesChanged: (novasVozes: Partial<SpeechSynthesisVoice>[]) => {
      vozes = novasVozes as SpeechSynthesisVoice[];
      for (const cb of synthListeners.get('voiceschanged') ?? []) {
        cb(new Event('voiceschanged'));
      }
    }
  };

  class MockUtterance implements MockUtteranceInstance {
    voice: SpeechSynthesisVoice | null = null;
    lang = '';
    rate = 1;
    onend: (() => void) | null = null;
    onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;

    constructor(public text: string) {}
  }

  const win = {
    SpeechSynthesisUtterance: MockUtterance,
    addEventListener: vi.fn((tipo: string, cb: EventListener) => {
      if (!winListeners.has(tipo)) winListeners.set(tipo, new Set());
      winListeners.get(tipo)!.add(cb);
    }),
    removeEventListener: vi.fn((tipo: string, cb: EventListener) => {
      winListeners.get(tipo)?.delete(cb);
    }),
    dispararBeforeUnload: () => {
      for (const cb of winListeners.get('beforeunload') ?? []) {
        cb(new Event('beforeunload'));
      }
    }
  } as unknown as Window & { dispararBeforeUnload: () => void };

  TestBed.configureTestingModule({
    providers: [
      { provide: SPEECH_SYNTHESIS_TOKEN, useValue: synth },
      { provide: WINDOW_TOKEN, useValue: win }
    ]
  });

  const service = TestBed.inject(SpeechService);
  return { service, synth, win, utterances };
}

describe('SpeechService', () => {
  it('deve informar indisponibilidade quando SpeechSynthesis não existir', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: SPEECH_SYNTHESIS_TOKEN, useValue: null },
        { provide: WINDOW_TOKEN, useValue: window }
      ]
    });
    const service = TestBed.inject(SpeechService);
    const onError = vi.fn();

    const iniciou = service.iniciar('Olá', onError);
    const estadoPause = service.pausarOuRetomar();
    const vel = service.definirVelocidade(1.5);
    const idioma = service.definirIdioma('en-US');
    service.parar();
    service.ngOnDestroy();

    expect(service.suportado).toBe(false);
    expect(iniciou).toBe(false);
    expect(onError).toHaveBeenCalledWith('Leitura nativa indisponível neste navegador.');
    expect(estadoPause).toBe('idle');
    expect(vel).toBe(1.5);
    expect(idioma).toBe('en-US');
  });

  it('deve priorizar voz da Francisca e alternar fallback quando vozes mudarem', () => {
    const { service, synth, utterances } = criarMockSpeechEnv([
      { lang: 'en-US', name: 'English' },
      { lang: 'pt-PT', name: 'Raquel' },
      { lang: 'pt-BR', name: 'Microsoft Maria' },
      { lang: 'pt-BR', name: 'Google português do Brasil' },
      { lang: 'pt-BR', name: 'Microsoft Francisca Online (Natural)' }
    ]);

    const ok = service.iniciar('Olá mundo.');

    expect(ok).toBe(true);
    expect(utterances[0]?.voice?.name).toContain('Francisca');

    synth.dispararVoicesChanged([
      { lang: 'pt-BR', name: 'Microsoft Antonio Online (Natural)' }
    ]);
    service.iniciar('Segunda fala.');

    expect(utterances[1]?.voice?.name).toContain('Antonio');

    synth.dispararVoicesChanged([{ lang: 'pt-BR', name: 'Maria' }]);
    service.iniciar('Terceira fala.');
    expect(utterances[2]?.voice?.name).toBe('Maria');

    synth.dispararVoicesChanged([{ lang: 'pt-PT', name: 'Duarte' }]);
    service.iniciar('Quarta fala.');
    expect(utterances[3]?.voice?.name).toBe('Duarte');

    synth.dispararVoicesChanged([{ lang: 'en-US', name: 'Aria' }]);
    service.iniciar('Quinta fala.');
    expect(utterances[4]?.voice).toBeNull();
    expect(utterances[4]?.lang).toBe('pt-BR');

    service.parar();
    service.definirIdioma('en-US');
    expect(service.idioma()).toBe('en-US');
    service.iniciar('Hello world.');
    expect(utterances[5]?.voice?.name).toBe('Aria');

    synth.dispararVoicesChanged([{ lang: 'en-GB', name: 'Microsoft Jenny' }]);
    service.iniciar('British Jenny.');
    expect(utterances[6]?.voice?.name).toBe('Microsoft Jenny');

    synth.dispararVoicesChanged([{ lang: 'en-US', name: 'Google US English' }]);
    service.iniciar('US Google.');
    expect(utterances[7]?.voice?.name).toBe('Google US English');

    synth.dispararVoicesChanged([{ lang: 'en-GB', name: 'Google UK English' }]);
    service.iniciar('British Google.');
    expect(utterances[8]?.voice?.name).toBe('Google UK English');

    synth.dispararVoicesChanged([{ lang: 'en-US', name: 'Local US' }]);
    service.iniciar('Local US.');
    expect(utterances[9]?.voice?.name).toBe('Local US');

    synth.dispararVoicesChanged([{ lang: 'en-GB', name: 'Local UK' }]);
    service.iniciar('Local UK.');
    expect(utterances[10]?.voice?.name).toBe('Local UK');
  });

  it('deve reproduzir frases em sequência, pausar, retomar e trocar velocidade e idioma ao vivo', () => {
    const { service, synth, utterances } = criarMockSpeechEnv([
      { lang: 'pt-BR', name: 'Francisca' },
      { lang: 'en-US', name: 'Microsoft Aria Online' }
    ]);

    expect(service.iniciar('   ')).toBe(false);
    expect(service.pausarOuRetomar()).toBe('idle');

    service.iniciar('Primeira frase. Segunda frase.');
    expect(service.estado()).toBe('playing');
    expect(utterances).toHaveLength(1);
    expect(utterances[0]?.rate).toBe(1);

    service.definirVelocidade(1.75);
    expect(service.velocidade()).toBe(1.75);
    expect(utterances).toHaveLength(2);
    expect(utterances[1]?.rate).toBe(1.75);

    service.definirIdioma('en-US');
    expect(utterances).toHaveLength(3);
    expect(utterances[2]?.voice?.name).toBe('Microsoft Aria Online');

    expect(service.pausarOuRetomar()).toBe('paused');
    expect(service.pausarOuRetomar()).toBe('playing');
    expect(utterances).toHaveLength(4);
    expect(utterances[3]?.text).toBe('Primeira frase.');

    utterances[0]?.onend?.();
    expect(utterances).toHaveLength(4);

    utterances[3]?.onend?.();
    expect(utterances).toHaveLength(5);
    expect(utterances[4]?.text).toBe('Segunda frase.');

    utterances[4]?.onend?.();
    expect(service.estado()).toBe('idle');
    expect(synth.cancel).toHaveBeenCalled();
  });

  it('deve tratar erros de fala, cancelamentos e limpeza em beforeunload e ngOnDestroy', () => {
    const { service, synth, win, utterances } = criarMockSpeechEnv();
    const onError = vi.fn();

    service.iniciar('Frase com erro.', onError);
    utterances[0]?.onerror?.({ error: 'canceled' } as SpeechSynthesisErrorEvent);
    expect(service.estado()).toBe('playing');

    utterances[0]?.onerror?.({ error: 'synthesis-failed' } as SpeechSynthesisErrorEvent);

    expect(service.estado()).toBe('idle');
    expect(onError).toHaveBeenCalledWith('Erro ao reproduzir áudio neste navegador.');

    service.iniciar('Nova frase.');
    const antiga = utterances[0]!;
    const atual = utterances[1]!;
    service.parar();
    antiga.onerror?.({ error: 'network' } as SpeechSynthesisErrorEvent);
    atual.onerror?.({ error: 'network' } as SpeechSynthesisErrorEvent);

    win.dispararBeforeUnload();
    service.ngOnDestroy();

    expect(synth.removeEventListener).toHaveBeenCalledTimes(1);
    expect(win.removeEventListener).toHaveBeenCalledTimes(1);
  });
});
