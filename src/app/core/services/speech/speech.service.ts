import { DOCUMENT } from '@angular/common';
import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import {
  IDIOMA_PADRAO,
  MediaMetadataInitLike,
  MediaSessionActionName,
  MediaSessionPlaybackStateLike,
  ReadingLanguageCode,
  ReadingSpeed,
  SpeechSegment,
  SpeechState,
  WakeLockSentinelLike
} from '../../models/reading.model';
import {
  MEDIA_SESSION_TOKEN,
  SPEECH_SYNTHESIS_TOKEN,
  WAKE_LOCK_TOKEN,
  WINDOW_TOKEN
} from '../../tokens/browser.tokens';
import {
  mapearIntervaloFala,
  prepararFalaComMapa
} from '../../utils/speech-text/speech-text.util';
import { dividirEmSegmentos, obterConfigIdioma } from '../../utils/text/text.util';

const BUFFER_PRE_ENFILEIRAMENTO = 2;
const LIMITE_TRECHO_MEDIA = 80;
const ACOES_MEDIA_SESSION: readonly MediaSessionActionName[] = [
  'play',
  'pause',
  'stop',
  'previoustrack',
  'nexttrack'
];

function calcularTamanhoPalavra(texto: string, inicio: number): number {
  const trecho = texto.slice(inicio);
  const match = /^[^\s.,;:!?…"'()[\]«»—–-]+/.exec(trecho);
  return match ? match[0].length : 0;
}

function formatarTrechoMedia(texto: string): string {
  return texto.length > LIMITE_TRECHO_MEDIA
    ? `${texto.slice(0, LIMITE_TRECHO_MEDIA - 1).trimEnd()}…`
    : texto;
}

type WindowComUtterance = Window & {
  readonly SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance;
  readonly MediaMetadata?: new (init: MediaMetadataInitLike) => unknown;
};

@Injectable({ providedIn: 'root' })
export class SpeechService implements OnDestroy {
  private readonly win = inject(WINDOW_TOKEN) as WindowComUtterance;
  private readonly doc = inject(DOCUMENT);
  private readonly synth = inject(SPEECH_SYNTHESIS_TOKEN);
  private readonly wakeLock = inject(WAKE_LOCK_TOKEN);
  private readonly mediaSession = inject(MEDIA_SESSION_TOKEN);

  private readonly _estado = signal<SpeechState>('idle');
  private readonly _velocidade = signal<ReadingSpeed>(1);
  private readonly _idioma = signal<ReadingLanguageCode>(IDIOMA_PADRAO);
  private readonly _segmentoAtual = signal<SpeechSegment | null>(null);
  private readonly _fraseAtual = signal<SpeechSegment | null>(null);
  private readonly _vozesDisponiveis = signal<readonly SpeechSynthesisVoice[]>([]);
  private readonly _vozAtiva = signal<SpeechSynthesisVoice | null>(null);
  private readonly _leiturasConcluidas = signal(0);

  private filasSegmentos: SpeechSegment[] = [];
  private indiceAtual = 0;
  private indiceProximoEnfileirado = 0;
  private sessaoId = 0;
  private vozSelecionada: SpeechSynthesisVoice | null = null;
  private voiceUriPreferida: string | null = null;
  private onErrorCallback: ((mensagem: string) => void) | null = null;
  private sentinelTela: WakeLockSentinelLike | null = null;

  private readonly aoMudarVozes = (): void => {
    this.atualizarVoz();
  };

  private readonly aoMudarVisibilidade = (): void => {
    if (this.doc.visibilityState === 'visible' && this._estado() === 'playing') {
      this.sentinelTela = null;
      void this.manterTelaAcesa();
    }
  };

  private readonly aoSairDaPagina = (): void => {
    this.liberarTelaAcesa();
    this.limparMediaSession();
    this.synth?.cancel();
  };

  readonly estado = this._estado.asReadonly();
  readonly velocidade = this._velocidade.asReadonly();
  readonly idioma = this._idioma.asReadonly();
  readonly segmentoAtual = this._segmentoAtual.asReadonly();
  readonly fraseAtual = this._fraseAtual.asReadonly();
  readonly vozesDisponiveis = this._vozesDisponiveis.asReadonly();
  readonly vozAtiva = this._vozAtiva.asReadonly();
  readonly leiturasConcluidas = this._leiturasConcluidas.asReadonly();
  private readonly UtteranceCtor = this.win.SpeechSynthesisUtterance;
  readonly suportado = Boolean(this.synth && typeof this.UtteranceCtor === 'function');

  constructor() {
    if (this.suportado && this.synth) {
      this.atualizarVoz();
      this.synth.addEventListener('voiceschanged', this.aoMudarVozes);
      this.doc.addEventListener('visibilitychange', this.aoMudarVisibilidade);
      this.win.addEventListener('beforeunload', this.aoSairDaPagina);
    }
  }

  iniciar(texto: string, onError?: (mensagem: string) => void, offsetInicial = 0): boolean {
    if (!this.suportado || !this.synth) {
      onError?.('Leitura nativa indisponível neste navegador.');
      return false;
    }

    const segmentos = dividirEmSegmentos(texto);
    if (segmentos.length === 0) return false;

    this.parar();
    this.onErrorCallback = onError ?? null;
    this.filasSegmentos = segmentos;
    this.indiceAtual = this.encontrarIndicePorOffset(offsetInicial, false);
    this.indiceProximoEnfileirado = this.indiceAtual;
    this._estado.set('playing');
    this._fraseAtual.set(this.filasSegmentos[this.indiceAtual]!);
    this._segmentoAtual.set(null);
    this.registrarHandlersMediaSession();
    this.atualizarMediaSession('playing');
    void this.manterTelaAcesa();
    this.enfileirarBuffer(this.sessaoId);
    return true;
  }

  pularParaOffset(offset: number): boolean {
    if (!this.suportado || !this.synth || this.filasSegmentos.length === 0) {
      return false;
    }

    return this.irParaIndice(this.encontrarIndicePorOffset(offset, true));
  }

  navegarSegmento(delta: -1 | 1): boolean {
    if (!this.suportado || !this.synth || this.filasSegmentos.length === 0) {
      return false;
    }

    const proximo = Math.max(
      0,
      Math.min(this.filasSegmentos.length - 1, this.indiceAtual + delta)
    );
    return this.irParaIndice(proximo);
  }

  pausarOuRetomar(): SpeechState {
    if (!this.suportado || !this.synth || this._estado() === 'idle') {
      return this._estado();
    }

    if (this._estado() === 'playing') {
      this.sessaoId += 1;
      this.synth.cancel();
      this._estado.set('paused');
      this.atualizarMediaSession('paused');
      this.liberarTelaAcesa();
    } else {
      this.indiceProximoEnfileirado = this.indiceAtual;
      this._estado.set('playing');
      this._fraseAtual.set(this.filasSegmentos[this.indiceAtual]!);
      this._segmentoAtual.set(null);
      this.atualizarMediaSession('playing');
      void this.manterTelaAcesa();
      this.enfileirarBuffer(this.sessaoId);
    }

    return this._estado();
  }

  definirVelocidade(novaVelocidade: ReadingSpeed): ReadingSpeed {
    this._velocidade.set(novaVelocidade);

    if (this.suportado && this.synth && this._estado() === 'playing') {
      this.reiniciarFilaAtual();
    }

    return novaVelocidade;
  }

  definirIdioma(
    novoIdioma: ReadingLanguageCode,
    voiceUriPreferida: string | null = null
  ): ReadingLanguageCode {
    this._idioma.set(novoIdioma);
    this.voiceUriPreferida = voiceUriPreferida;

    if (this.suportado && this.synth) {
      this.atualizarVoz();
      if (this._estado() === 'playing') {
        this.reiniciarFilaAtual();
      }
    }

    return novoIdioma;
  }

  definirVoz(voiceURI: string | null): SpeechSynthesisVoice | null {
    this.voiceUriPreferida = voiceURI;

    if (this.suportado && this.synth) {
      this.atualizarVoz();
      if (this._estado() === 'playing') {
        this.reiniciarFilaAtual();
      }
    }

    return this.vozSelecionada;
  }

  parar(): void {
    this.sessaoId += 1;
    this.synth?.cancel();
    this.finalizarLeitura();
  }

  ngOnDestroy(): void {
    this.parar();
    if (this.suportado && this.synth) {
      this.synth.removeEventListener('voiceschanged', this.aoMudarVozes);
      this.doc.removeEventListener('visibilitychange', this.aoMudarVisibilidade);
      this.win.removeEventListener('beforeunload', this.aoSairDaPagina);
    }
  }

  private finalizarLeitura(): void {
    this.filasSegmentos = [];
    this.indiceAtual = 0;
    this.indiceProximoEnfileirado = 0;
    this._estado.set('idle');
    this._fraseAtual.set(null);
    this._segmentoAtual.set(null);
    this.limparMediaSession();
    this.liberarTelaAcesa();
  }

  private registrarHandlersMediaSession(): void {
    if (!this.mediaSession) return;

    this.definirHandlerMediaSession('play', () => {
      if (this._estado() === 'paused') {
        this.pausarOuRetomar();
      }
    });
    this.definirHandlerMediaSession('pause', () => {
      if (this._estado() === 'playing') {
        this.pausarOuRetomar();
      }
    });
    this.definirHandlerMediaSession('stop', () => {
      this.parar();
    });
    this.definirHandlerMediaSession('previoustrack', () => {
      this.navegarSegmento(-1);
    });
    this.definirHandlerMediaSession('nexttrack', () => {
      this.navegarSegmento(1);
    });
  }

  private atualizarMediaSession(estado: MediaSessionPlaybackStateLike): void {
    if (!this.mediaSession) return;

    this.mediaSession.playbackState = estado;
    const segmento = this.filasSegmentos[this.indiceAtual]!;
    const dados: MediaMetadataInitLike = {
      title: 'audile',
      artist: `Frase ${this.indiceAtual + 1} de ${this.filasSegmentos.length}`,
      album: formatarTrechoMedia(segmento.texto)
    };
    this.mediaSession.metadata =
      typeof this.win.MediaMetadata === 'function' ? new this.win.MediaMetadata(dados) : dados;
  }

  private limparMediaSession(): void {
    if (!this.mediaSession) return;

    this.mediaSession.playbackState = 'none';
    this.mediaSession.metadata = null;
    for (const acao of ACOES_MEDIA_SESSION) {
      this.definirHandlerMediaSession(acao, null);
    }
  }

  private definirHandlerMediaSession(
    acao: MediaSessionActionName,
    handler: (() => void) | null
  ): void {
    try {
      this.mediaSession!.setActionHandler(acao, handler);
    } catch {
      // Ignora ações não suportadas pelo navegador atual.
    }
  }

  private async manterTelaAcesa(): Promise<void> {
    if (!this.wakeLock || this.sentinelTela) return;

    try {
      const sentinel = await this.wakeLock.request('screen');
      if (this._estado() !== 'playing') {
        await sentinel.release().catch(() => undefined);
        return;
      }
      this.sentinelTela = sentinel;
    } catch {
      // Ignora falhas de permissão, bateria crítica ou falta de suporte.
    }
  }

  private liberarTelaAcesa(): void {
    const sentinel = this.sentinelTela;
    this.sentinelTela = null;
    if (sentinel) {
      void sentinel.release().catch(() => undefined);
    }
  }

  private irParaIndice(indice: number): boolean {
    this.sessaoId += 1;
    this.synth!.cancel();
    this.indiceAtual = indice;
    this.indiceProximoEnfileirado = indice;
    this._estado.set('playing');
    this._fraseAtual.set(this.filasSegmentos[indice]!);
    this._segmentoAtual.set(null);
    this.atualizarMediaSession('playing');
    void this.manterTelaAcesa();
    this.enfileirarBuffer(this.sessaoId);
    return true;
  }

  private reiniciarFilaAtual(): void {
    this.sessaoId += 1;
    this.synth!.cancel();
    this.indiceProximoEnfileirado = this.indiceAtual;
    this.enfileirarBuffer(this.sessaoId);
  }

  private encontrarIndicePorOffset(offset: number, limitarAoUltimo: boolean): number {
    if (offset <= 0) return 0;
    const encontrado = this.filasSegmentos.findIndex((seg) => seg.fim > offset);
    if (encontrado !== -1) return encontrado;
    return limitarAoUltimo ? this.filasSegmentos.length - 1 : 0;
  }

  private atualizarVoz(): SpeechSynthesisVoice | null {
    const config = obterConfigIdioma(this._idioma());
    const vozes = this.synth!.getVoices();
    const codigoNormalizado = config.codigo.toLowerCase();
    const ehExato = (v: SpeechSynthesisVoice): boolean =>
      v.lang.replace('_', '-').toLowerCase() === codigoNormalizado;
    const ehPrefixo = (v: SpeechSynthesisVoice): boolean =>
      new RegExp(`^${config.prefixoBcp47}\\b`, 'i').test(v.lang);
    const ehPreferida = (v: SpeechSynthesisVoice): boolean => {
      const nome = v.name.toLowerCase();
      return config.vozesPreferidas.some((preferida) => nome.includes(preferida));
    };
    const ehNeural = (v: SpeechSynthesisVoice): boolean =>
      /natural|online|neural|google/i.test(v.name);

    const vozesDoIdioma = vozes.filter((v) => ehExato(v) || ehPrefixo(v));
    this._vozesDisponiveis.set(vozesDoIdioma);

    const vozPreferida = this.voiceUriPreferida
      ? vozesDoIdioma.find((v) => (v.voiceURI || v.name) === this.voiceUriPreferida)
      : undefined;

    this.vozSelecionada =
      vozPreferida ??
      vozesDoIdioma.find((v) => ehExato(v) && ehPreferida(v)) ??
      vozesDoIdioma.find((v) => ehPrefixo(v) && ehPreferida(v)) ??
      vozesDoIdioma.find((v) => ehExato(v) && ehNeural(v)) ??
      vozesDoIdioma.find((v) => ehPrefixo(v) && ehNeural(v)) ??
      vozesDoIdioma.find((v) => ehExato(v)) ??
      vozesDoIdioma.find((v) => ehPrefixo(v)) ??
      null;
    this._vozAtiva.set(this.vozSelecionada);

    return this.vozSelecionada;
  }

  private enfileirarBuffer(idSessao: number): void {
    const limite = Math.min(
      this.filasSegmentos.length,
      this.indiceAtual + BUFFER_PRE_ENFILEIRAMENTO
    );

    while (this.indiceProximoEnfileirado < limite) {
      const indice = this.indiceProximoEnfileirado;
      this.indiceProximoEnfileirado += 1;
      this.falarSegmento(idSessao, indice);
    }
  }

  private falarSegmento(idSessao: number, indice: number): void {
    const segmento = this.filasSegmentos[indice]!;
    const UtteranceCtor = this.UtteranceCtor!;
    const fala = prepararFalaComMapa(segmento.texto, this._idioma());
    const utterance = new UtteranceCtor(fala.texto);
    const voz = this.vozSelecionada ?? this.atualizarVoz();

    if (voz) {
      utterance.voice = voz;
      utterance.lang = voz.lang;
    } else {
      utterance.lang = obterConfigIdioma(this._idioma()).codigo;
    }
    utterance.rate = this._velocidade();

    utterance.onstart = (): void => {
      if (idSessao !== this.sessaoId) return;
      this.indiceAtual = indice;
      this._fraseAtual.set(segmento);
      this._segmentoAtual.set(null);
      this.atualizarMediaSession('playing');
    };

    utterance.onboundary = (event: SpeechSynthesisEvent): void => {
      if (idSessao !== this.sessaoId || event.name !== 'word') return;
      const inicioRel = event.charIndex;
      const tamanho =
        typeof event.charLength === 'number' && event.charLength > 0
          ? event.charLength
          : calcularTamanhoPalavra(fala.texto, inicioRel);
      if (tamanho <= 0) return;
      const intervalo = mapearIntervaloFala(
        inicioRel,
        tamanho,
        fala.substituicoes,
        segmento.texto.length
      );
      if (!intervalo) return;
      this._segmentoAtual.set({
        texto: segmento.texto.slice(intervalo.inicio, intervalo.fim),
        inicio: segmento.inicio + intervalo.inicio,
        fim: segmento.inicio + intervalo.fim
      });
    };

    utterance.onend = (): void => {
      if (idSessao !== this.sessaoId) return;
      const proximo = indice + 1;
      if (proximo >= this.filasSegmentos.length) {
        this.finalizarLeitura();
        this._leiturasConcluidas.update((total) => total + 1);
        return;
      }
      this.indiceAtual = proximo;
      this._fraseAtual.set(this.filasSegmentos[proximo]!);
      this._segmentoAtual.set(null);
      this.atualizarMediaSession('playing');
      this.enfileirarBuffer(idSessao);
    };

    utterance.onerror = (event: SpeechSynthesisErrorEvent): void => {
      if (idSessao !== this.sessaoId) return;
      if (event.error === 'canceled' || event.error === 'interrupted') {
        return;
      }
      this.finalizarLeitura();
      this.onErrorCallback?.('Erro ao reproduzir áudio neste navegador.');
    };

    this.synth!.speak(utterance);
  }
}
