import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { SPEECH_SYNTHESIS_TOKEN, WINDOW_TOKEN } from '../tokens/browser.tokens';
import { SpeechService } from './speech.service';

interface MockUtteranceInstance {
  text: string;
  voice: SpeechSynthesisVoice | null;
  lang: string;
  rate: number;
  onstart: (() => void) | null;
  onboundary: ((event: SpeechSynthesisEvent) => void) | null;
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
    onstart: (() => void) | null = null;
    onboundary: ((event: SpeechSynthesisEvent) => void) | null = null;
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
  it('desloca o destaque, limita as extremidades e mantém o estado pausado', () => {
    const { service, synth, utterances } = criarMockSpeechEnv();
    service.navegarSegmento(1);
    expect(service.segmentoAtual()).toBeNull();

    service.iniciar('Primeira frase. Segunda frase. Terceira frase.');
    const chamadasIniciais = synth.cancel.mock.calls.length;
    service.navegarSegmento(-1);
    expect(service.segmentoAtual()?.texto).toBe('Primeira frase.');
    expect(synth.cancel).toHaveBeenCalledTimes(chamadasIniciais);

    service.navegarSegmento(1);
    expect(service.segmentoAtual()?.texto).toBe('Segunda frase.');
    expect(synth.cancel).toHaveBeenCalledTimes(chamadasIniciais + 1);
    expect(utterances[2]?.text).toBe('Segunda frase.');
    utterances[0]?.onstart?.();
    utterances[0]?.onend?.();
    expect(service.segmentoAtual()?.texto).toBe('Segunda frase.');
    expect(service.estado()).toBe('playing');

    service.pausarOuRetomar();
    const tamanhoFila = utterances.length;
    service.navegarSegmento(1);
    service.navegarSegmento(1);
    expect(service.segmentoAtual()?.texto).toBe('Terceira frase.');
    service.navegarSegmento(-1);
    service.navegarSegmento(-1);
    expect(service.segmentoAtual()?.texto).toBe('Primeira frase.');
    expect(service.estado()).toBe('paused');
    expect(utterances).toHaveLength(tamanhoFila);

    service.pausarOuRetomar();
    expect(utterances[tamanhoFila]?.text).toBe('Primeira frase.');
    expect(service.estado()).toBe('playing');
  });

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
    expect(service.pularParaOffset(10)).toBe(false);

    service.iniciar('Primeira frase. Segunda frase. Terceira frase.');
    expect(service.estado()).toBe('playing');
    expect(service.segmentoAtual()?.texto).toBe('Primeira frase.');
    // Pré-enfileira 2 frases no buffer
    expect(utterances).toHaveLength(2);
    expect(utterances[0]?.text).toBe('Primeira frase.');
    expect(utterances[1]?.text).toBe('Segunda frase.');
    expect(utterances[0]?.rate).toBe(1);

    service.definirVelocidade(1.75);
    expect(service.velocidade()).toBe(1.75);
    expect(utterances).toHaveLength(4);
    expect(utterances[2]?.rate).toBe(1.75);

    service.definirIdioma('en-US');
    expect(utterances).toHaveLength(6);
    expect(utterances[4]?.voice?.name).toBe('Microsoft Aria Online');

    expect(service.pausarOuRetomar()).toBe('paused');
    expect(service.pausarOuRetomar()).toBe('playing');
    expect(utterances).toHaveLength(8);
    expect(utterances[6]?.text).toBe('Primeira frase.');

    // Callbacks obsoletos de sessões anteriores devem ser ignorados
    utterances[0]?.onstart?.();
    utterances[0]?.onboundary?.({ name: 'word', charIndex: 0, charLength: 8 } as SpeechSynthesisEvent);
    utterances[0]?.onend?.();
    expect(utterances).toHaveLength(8);

    // Destaque por palavra via onboundary (com charLength, sem charLength e eventos ignorados)
    utterances[6]?.onstart?.();
    utterances[6]?.onboundary?.({ name: 'sentence', charIndex: 0, charLength: 5 } as SpeechSynthesisEvent);
    expect(service.segmentoAtual()?.texto).toBe('Primeira frase.');

    utterances[6]?.onboundary?.({ name: 'word', charIndex: 0, charLength: 8 } as SpeechSynthesisEvent);
    expect(service.segmentoAtual()).toEqual({ texto: 'Primeira', inicio: 0, fim: 8 });

    utterances[6]?.onboundary?.({ name: 'word', charIndex: 9, charLength: 0 } as SpeechSynthesisEvent);
    expect(service.segmentoAtual()).toEqual({ texto: 'frase', inicio: 9, fim: 14 });

    // Pontuação isolada (tamanho 0) mantém o destaque anterior
    utterances[6]?.onboundary?.({ name: 'word', charIndex: 14 } as SpeechSynthesisEvent);
    expect(service.segmentoAtual()).toEqual({ texto: 'frase', inicio: 9, fim: 14 });

    // Avança da primeira para a segunda (pré-enfileirando a terceira)
    utterances[6]?.onend?.();
    expect(service.segmentoAtual()?.texto).toBe('Segunda frase.');
    expect(utterances).toHaveLength(9);
    expect(utterances[8]?.text).toBe('Terceira frase.');

    // Pula direto para o final (limita ao último segmento) e depois para o início
    expect(service.pularParaOffset(999)).toBe(true);
    expect(service.segmentoAtual()?.texto).toBe('Terceira frase.');
    expect(service.pularParaOffset(0)).toBe(true);
    expect(service.segmentoAtual()?.texto).toBe('Primeira frase.');

    // Inicia a partir de um offset no meio do texto e outro além do fim
    expect(service.iniciar('Primeira frase. Segunda frase.', undefined, 18)).toBe(true);
    expect(service.segmentoAtual()?.texto).toBe('Segunda frase.');
    utterances.at(-1)?.onend?.();
    expect(service.estado()).toBe('idle');
    expect(service.segmentoAtual()).toBeNull();

    expect(service.iniciar('Primeira frase. Segunda frase.', undefined, 999)).toBe(true);
    expect(service.segmentoAtual()?.texto).toBe('Primeira frase.');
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
