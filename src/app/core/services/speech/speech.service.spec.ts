import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  MediaMetadataInitLike,
  MediaSessionActionName,
  MediaSessionApi,
  MediaSessionPlaybackStateLike,
  WakeLockApi,
  WakeLockSentinelLike
} from '../../models/reading.model';
import {
  MEDIA_SESSION_TOKEN,
  SPEECH_SYNTHESIS_TOKEN,
  WAKE_LOCK_TOKEN,
  WINDOW_TOKEN
} from '../../tokens/browser.tokens';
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

function criarMockSpeechEnv(
  vozesIniciais: Partial<SpeechSynthesisVoice>[] = [],
  wakeLock: WakeLockApi | null = null,
  mediaSession: MediaSessionApi | null = null,
  mediaMetadataCtor?: new (init: MediaMetadataInitLike) => unknown
) {
  const utterances: MockUtteranceInstance[] = [];
  const synthListeners = new Map<string, Set<EventListener>>();
  const winListeners = new Map<string, Set<EventListener>>();
  const docListeners = new Map<string, Set<EventListener>>();
  let vozes = vozesIniciais as SpeechSynthesisVoice[];
  let visibilityState: DocumentVisibilityState = 'visible';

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
    MediaMetadata: mediaMetadataCtor,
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

  const doc = {
    get visibilityState(): DocumentVisibilityState {
      return visibilityState;
    },
    addEventListener: vi.fn((tipo: string, cb: EventListener) => {
      if (!docListeners.has(tipo)) docListeners.set(tipo, new Set());
      docListeners.get(tipo)!.add(cb);
    }),
    removeEventListener: vi.fn((tipo: string, cb: EventListener) => {
      docListeners.get(tipo)?.delete(cb);
    }),
    dispararVisibilityChange: (novoEstado: DocumentVisibilityState) => {
      visibilityState = novoEstado;
      for (const cb of docListeners.get('visibilitychange') ?? []) {
        cb(new Event('visibilitychange'));
      }
    }
  } as unknown as Document & {
    dispararVisibilityChange: (novoEstado: DocumentVisibilityState) => void;
  };

  TestBed.configureTestingModule({
    providers: [
      { provide: SPEECH_SYNTHESIS_TOKEN, useValue: synth },
      { provide: WAKE_LOCK_TOKEN, useValue: wakeLock },
      { provide: MEDIA_SESSION_TOKEN, useValue: mediaSession },
      { provide: DOCUMENT, useValue: doc },
      { provide: WINDOW_TOKEN, useValue: win }
    ]
  });

  const service = TestBed.inject(SpeechService);
  return { service, synth, win, doc, utterances };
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
    const voz = service.definirVoz('uri-x');
    service.parar();
    service.ngOnDestroy();

    expect(service.suportado).toBe(false);
    expect(iniciou).toBe(false);
    expect(onError).toHaveBeenCalledWith('Leitura nativa indisponível neste navegador.');
    expect(estadoPause).toBe('idle');
    expect(vel).toBe(1.5);
    expect(idioma).toBe('en-US');
    expect(voz).toBeNull();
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
    expect(service.navegarSegmento(1)).toBe(false);

    service.iniciar('Primeira frase. Segunda frase. Terceira frase.');
    expect(service.estado()).toBe('playing');
    expect(service.fraseAtual()?.texto).toBe('Primeira frase.');
    expect(service.segmentoAtual()).toBeNull();
    // Pré-enfileira 2 frases no buffer (omite ponto final simples para evitar pausa dupla)
    expect(utterances).toHaveLength(2);
    expect(utterances[0]?.text).toBe('Primeira frase');
    expect(utterances[1]?.text).toBe('Segunda frase');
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
    expect(utterances[6]?.text).toBe('Primeira frase');

    // Callbacks obsoletos de sessões anteriores devem ser ignorados
    utterances[0]?.onstart?.();
    utterances[0]?.onboundary?.({ name: 'word', charIndex: 0, charLength: 8 } as SpeechSynthesisEvent);
    utterances[0]?.onend?.();
    expect(utterances).toHaveLength(8);

    // Destaque por palavra via onboundary (com charLength, sem charLength e eventos ignorados)
    utterances[6]?.onstart?.();
    utterances[6]?.onboundary?.({ name: 'sentence', charIndex: 0, charLength: 5 } as SpeechSynthesisEvent);
    expect(service.fraseAtual()?.texto).toBe('Primeira frase.');
    expect(service.segmentoAtual()).toBeNull();

    utterances[6]?.onboundary?.({ name: 'word', charIndex: 0, charLength: 8 } as SpeechSynthesisEvent);
    expect(service.segmentoAtual()).toEqual({ texto: 'Primeira', inicio: 0, fim: 8 });
    expect(service.fraseAtual()?.texto).toBe('Primeira frase.');

    utterances[6]?.onboundary?.({ name: 'word', charIndex: 9, charLength: 0 } as SpeechSynthesisEvent);
    expect(service.segmentoAtual()).toEqual({ texto: 'frase', inicio: 9, fim: 14 });

    // Pontuação isolada (tamanho 0) mantém o destaque anterior
    utterances[6]?.onboundary?.({ name: 'word', charIndex: 14 } as SpeechSynthesisEvent);
    expect(service.segmentoAtual()).toEqual({ texto: 'frase', inicio: 9, fim: 14 });

    // Avança da primeira para a segunda (pré-enfileirando a terceira)
    utterances[6]?.onend?.();
    expect(service.fraseAtual()?.texto).toBe('Segunda frase.');
    expect(service.segmentoAtual()).toBeNull();
    expect(utterances).toHaveLength(9);
    expect(utterances[8]?.text).toBe('Terceira frase');

    // Pula direto para o final (limita ao último segmento) e depois para o início
    expect(service.pularParaOffset(999)).toBe(true);
    expect(service.fraseAtual()?.texto).toBe('Terceira frase.');
    expect(service.pularParaOffset(0)).toBe(true);
    expect(service.fraseAtual()?.texto).toBe('Primeira frase.');

    // Inicia a partir de um offset no meio do texto e outro além do fim
    expect(service.iniciar('Primeira frase. Segunda frase.', undefined, 18)).toBe(true);
    expect(service.fraseAtual()?.texto).toBe('Segunda frase.');
    expect(service.leiturasConcluidas()).toBe(0);
    utterances.at(-1)?.onend?.();
    expect(service.estado()).toBe('idle');
    expect(service.fraseAtual()).toBeNull();
    expect(service.segmentoAtual()).toBeNull();
    expect(service.leiturasConcluidas()).toBe(1);

    expect(service.iniciar('Primeira frase. Segunda frase.', undefined, 999)).toBe(true);
    service.parar();
    expect(service.leiturasConcluidas()).toBe(1);
    expect(service.iniciar('Primeira frase. Segunda frase.', undefined, 999)).toBe(true);
    expect(service.fraseAtual()?.texto).toBe('Primeira frase.');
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

  it('deve adquirir wake lock ao iniciar leitura e liberar ao pausar, retomar e finalizar', async () => {
    const release = vi.fn(async () => undefined);
    const sentinel: WakeLockSentinelLike = { release };
    const request = vi.fn(async () => sentinel);
    const { service, doc, utterances } = criarMockSpeechEnv([], { request });

    service.iniciar('Frase única.');
    await Promise.resolve();
    service.pausarOuRetomar();
    service.pausarOuRetomar();
    await Promise.resolve();
    doc.dispararVisibilityChange('hidden');
    doc.dispararVisibilityChange('visible');
    await Promise.resolve();
    utterances.at(-1)?.onend?.();

    expect(request).toHaveBeenCalledTimes(3);
    expect(request).toHaveBeenCalledWith('screen');
    expect(release).toHaveBeenCalledTimes(2);
  });

  it('deve liberar wake lock pendente se leitura parar antes de resolver e ignorar falhas da API', async () => {
    let resolverRequest!: (s: WakeLockSentinelLike) => void;
    const releasePendente = vi.fn(async () => {
      throw new Error('Já liberado');
    });
    const request = vi.fn(
      () =>
        new Promise<WakeLockSentinelLike>((resolve) => {
          resolverRequest = resolve;
        })
    );
    const { service } = criarMockSpeechEnv([], { request });

    service.iniciar('Frase para cancelar rápido.');
    service.parar();
    resolverRequest({ release: releasePendente });
    await Promise.resolve();

    request.mockRejectedValueOnce(new Error('Bateria fraca'));
    service.iniciar('Frase com falha no wake lock.');
    await Promise.resolve();

    expect(releasePendente).toHaveBeenCalledTimes(1);
    expect(service.estado()).toBe('playing');
  });

  it('deve ignorar erro ao liberar wake lock ativo no beforeunload e remover listener no destroy', async () => {
    const release = vi.fn(async () => {
      throw new Error('Erro ao liberar');
    });
    const request = vi.fn(async () => ({ release }));
    const { service, win, doc } = criarMockSpeechEnv([], { request });

    service.iniciar('Leitura ativa.');
    await Promise.resolve();
    win.dispararBeforeUnload();
    service.ngOnDestroy();

    expect(release).toHaveBeenCalledTimes(1);
    expect(doc.removeEventListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  });

  it('deve navegar para a frase anterior e próxima respeitando os limites do texto', () => {
    const { service } = criarMockSpeechEnv([{ lang: 'pt-BR', name: 'Francisca' }]);
    service.iniciar('Primeira frase. Segunda frase. Terceira frase.');

    const inicioLimitado = service.navegarSegmento(-1);
    const segInicio = service.fraseAtual()?.texto;
    const avancou = service.navegarSegmento(1);
    const segMeio = service.fraseAtual()?.texto;
    service.pausarOuRetomar();
    const avancouPausado = service.navegarSegmento(1);
    const segFim = service.fraseAtual()?.texto;
    const estadoAposPausa = service.estado();
    const fimLimitado = service.navegarSegmento(1);
    const segFimLimitado = service.fraseAtual()?.texto;
    const voltou = service.navegarSegmento(-1);
    const segVoltou = service.fraseAtual()?.texto;

    expect(inicioLimitado).toBe(true);
    expect(segInicio).toBe('Primeira frase.');
    expect(avancou).toBe(true);
    expect(segMeio).toBe('Segunda frase.');
    expect(avancouPausado).toBe(true);
    expect(segFim).toBe('Terceira frase.');
    expect(estadoAposPausa).toBe('playing');
    expect(fimLimitado).toBe(true);
    expect(segFimLimitado).toBe('Terceira frase.');
    expect(voltou).toBe(true);
    expect(segVoltou).toBe('Segunda frase.');
  });

  it('deve preservar reticências e interrogação ao enviar frases ao sintetizador', () => {
    const { service, utterances } = criarMockSpeechEnv([{ lang: 'pt-BR', name: 'Francisca' }]);

    service.iniciar('Qual dos deuses? Peste cruel...');

    expect(utterances[0]?.text).toBe('Qual dos deuses?');
    expect(utterances[1]?.text).toBe('Peste cruel...');
  });

  it('deve listar vozes do idioma atual, trocar voz manualmente ao vivo e fazer fallback quando inexistente', () => {
    const { service, utterances } = criarMockSpeechEnv([
      { lang: 'en-US', name: 'Aria', voiceURI: 'uri-aria' },
      { lang: 'pt-BR', name: 'Microsoft Francisca Online', voiceURI: 'uri-francisca' },
      { lang: 'pt-BR', name: 'Microsoft Antonio Online', voiceURI: 'uri-antonio' },
      { lang: 'pt-PT', name: 'Raquel' }
    ]);

    const disponiveis = service.vozesDisponiveis();
    const inicial = service.vozAtiva();
    const escolhidaParado = service.definirVoz('Raquel');
    service.iniciar('Primeira frase.');
    const escolhidaAoVivo = service.definirVoz('uri-antonio');
    const fallbackInexistente = service.definirVoz('uri-removida');

    expect(disponiveis).toHaveLength(3);
    expect(inicial?.voiceURI).toBe('uri-francisca');
    expect(escolhidaParado?.name).toBe('Raquel');
    expect(escolhidaAoVivo?.voiceURI).toBe('uri-antonio');
    expect(utterances.at(-2)?.voice?.voiceURI).toBe('uri-antonio');
    expect(fallbackInexistente?.voiceURI).toBe('uri-francisca');
    expect(utterances.at(-1)?.voice?.voiceURI).toBe('uri-francisca');
  });

  it('deve normalizar abreviações e romanos só na fala mantendo o destaque sincronizado no original', () => {
    const { service, utterances } = criarMockSpeechEnv([{ lang: 'pt-BR', name: 'Francisca' }]);
    const texto = 'Veja a fig. 3 no cap. II, p. ex. fim.';

    service.iniciar(texto);
    const fala = utterances[0]!;
    fala.onstart?.();

    fala.onboundary?.({
      name: 'word',
      charIndex: fala.text.indexOf('figura'),
      charLength: 'figura'.length
    } as SpeechSynthesisEvent);
    const destaqueFig = service.segmentoAtual();

    fala.onboundary?.({
      name: 'word',
      charIndex: fala.text.indexOf('exemplo'),
      charLength: 'exemplo'.length
    } as SpeechSynthesisEvent);
    const destaqueEx = service.segmentoAtual();

    fala.onboundary?.({
      name: 'word',
      charIndex: fala.text.indexOf('fim'),
      charLength: 'fim'.length
    } as SpeechSynthesisEvent);
    const destaqueFim = service.segmentoAtual();

    fala.onboundary?.({
      name: 'word',
      charIndex: 999,
      charLength: 3
    } as SpeechSynthesisEvent);
    const destaqueForaLimite = service.segmentoAtual();

    expect(fala.text).toBe('Veja a figura 3 no capítulo 2, por exemplo fim');
    expect(service.fraseAtual()?.texto).toBe(texto);
    expect(destaqueFig).toEqual({
      texto: 'fig.',
      inicio: texto.indexOf('fig.'),
      fim: texto.indexOf('fig.') + 'fig.'.length
    });
    expect(destaqueEx).toEqual({
      texto: 'p. ex.',
      inicio: texto.indexOf('p. ex.'),
      fim: texto.indexOf('p. ex.') + 'p. ex.'.length
    });
    expect(destaqueFim).toEqual({
      texto: 'fim',
      inicio: texto.indexOf('fim'),
      fim: texto.indexOf('fim') + 'fim'.length
    });
    expect(destaqueForaLimite).toEqual(destaqueFim);
  });

  it('deve integrar Media Session API com metadados, estado de reprodução e handlers de mídia', () => {
    const handlers = new Map<MediaSessionActionName, (() => void) | null>();
    const mediaSessionMock: MediaSessionApi = {
      metadata: null,
      playbackState: 'none' as MediaSessionPlaybackStateLike,
      setActionHandler: vi.fn((acao: MediaSessionActionName, handler: (() => void) | null) => {
        handlers.set(acao, handler);
      })
    };
    class MediaMetadataMock {
      constructor(public readonly init: MediaMetadataInitLike) {}
    }
    const fraseLonga =
      'Esta frase inicial propositalmente ultrapassa oitenta caracteres para validar o truncamento no cartão de mídia.';
    const { service } = criarMockSpeechEnv(
      [{ lang: 'pt-BR', name: 'Francisca' }],
      null,
      mediaSessionMock,
      MediaMetadataMock
    );

    service.iniciar(`${fraseLonga} Segunda frase.`);
    const metaInicial = mediaSessionMock.metadata as MediaMetadataMock;
    const estadoInicial = mediaSessionMock.playbackState;
    handlers.get('play')?.();
    const estadoPlayRepetido = service.estado();
    handlers.get('pause')?.();
    const estadoAposPause = mediaSessionMock.playbackState;
    handlers.get('pause')?.();
    handlers.get('play')?.();
    const estadoAposPlay = mediaSessionMock.playbackState;
    handlers.get('nexttrack')?.();
    const metaSegunda = mediaSessionMock.metadata as MediaMetadataMock;
    handlers.get('previoustrack')?.();
    const metaVoltou = mediaSessionMock.metadata as MediaMetadataMock;
    handlers.get('stop')?.();

    expect(estadoInicial).toBe('playing');
    expect(metaInicial).toBeInstanceOf(MediaMetadataMock);
    expect(metaInicial.init.title).toBe('audile');
    expect(metaInicial.init.artist).toBe('Frase 1 de 2');
    expect(metaInicial.init.album?.endsWith('…')).toBe(true);
    expect(estadoPlayRepetido).toBe('playing');
    expect(estadoAposPause).toBe('paused');
    expect(estadoAposPlay).toBe('playing');
    expect(metaSegunda.init).toEqual({
      title: 'audile',
      artist: 'Frase 2 de 2',
      album: 'Segunda frase.'
    });
    expect(metaVoltou.init.artist).toBe('Frase 1 de 2');
    expect(service.estado()).toBe('idle');
    expect(mediaSessionMock.playbackState).toBe('none');
    expect(mediaSessionMock.metadata).toBeNull();
    expect(Array.from(handlers.values())).toEqual([null, null, null, null, null]);
  });

  it('deve ignorar ações não suportadas na Media Session e usar metadados simples sem MediaMetadata global', () => {
    const mediaSessionMock: MediaSessionApi = {
      metadata: null,
      playbackState: 'none',
      setActionHandler: vi.fn((acao: MediaSessionActionName) => {
        if (acao === 'stop') {
          throw new TypeError('Ação não suportada');
        }
      })
    };
    const { service, win } = criarMockSpeechEnv(
      [{ lang: 'pt-BR', name: 'Francisca' }],
      null,
      mediaSessionMock
    );

    service.iniciar('Frase curta.');
    const metaObjeto = mediaSessionMock.metadata;
    win.dispararBeforeUnload();
    const estadoAposUnload = mediaSessionMock.playbackState;

    expect(metaObjeto).toEqual({
      title: 'audile',
      artist: 'Frase 1 de 1',
      album: 'Frase curta.'
    });
    expect(estadoAposUnload).toBe('none');
    expect(mediaSessionMock.metadata).toBeNull();
  });
});
