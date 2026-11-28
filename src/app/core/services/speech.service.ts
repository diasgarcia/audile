import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import {
  IDIOMA_PADRAO,
  ReadingLanguageCode,
  ReadingSpeed,
  SpeechState
} from '../models/reading.model';
import { SPEECH_SYNTHESIS_TOKEN, WINDOW_TOKEN } from '../tokens/browser.tokens';
import { dividirEmFrases, obterConfigIdioma } from '../utils/text.util';

type WindowComUtterance = Window & {
  readonly SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance;
};

@Injectable({ providedIn: 'root' })
export class SpeechService implements OnDestroy {
  private readonly win = inject(WINDOW_TOKEN) as WindowComUtterance;
  private readonly synth = inject(SPEECH_SYNTHESIS_TOKEN);

  private readonly _estado = signal<SpeechState>('idle');
  private readonly _velocidade = signal<ReadingSpeed>(1);
  private readonly _idioma = signal<ReadingLanguageCode>(IDIOMA_PADRAO);

  private filasFrases: string[] = [];
  private indiceAtual = 0;
  private sessaoId = 0;
  private vozSelecionada: SpeechSynthesisVoice | null = null;
  private onErrorCallback: ((mensagem: string) => void) | null = null;

  private readonly aoMudarVozes = (): void => {
    this.atualizarVoz();
  };

  private readonly aoSairDaPagina = (): void => {
    this.synth?.cancel();
  };

  readonly estado = this._estado.asReadonly();
  readonly velocidade = this._velocidade.asReadonly();
  readonly idioma = this._idioma.asReadonly();
  private readonly UtteranceCtor = this.win.SpeechSynthesisUtterance;
  readonly suportado = Boolean(this.synth && typeof this.UtteranceCtor === 'function');

  constructor() {
    if (this.suportado && this.synth) {
      this.atualizarVoz();
      this.synth.addEventListener('voiceschanged', this.aoMudarVozes);
      this.win.addEventListener('beforeunload', this.aoSairDaPagina);
    }
  }

  iniciar(texto: string, onError?: (mensagem: string) => void): boolean {
    if (!this.suportado || !this.synth) {
      onError?.('Leitura nativa indisponível neste navegador.');
      return false;
    }

    const frases = dividirEmFrases(texto);
    if (frases.length === 0) return false;

    this.parar();
    this.onErrorCallback = onError ?? null;
    this.filasFrases = frases;
    this.indiceAtual = 0;
    this._estado.set('playing');
    this.falarProxima(this.sessaoId);
    return true;
  }

  pausarOuRetomar(): SpeechState {
    if (!this.suportado || !this.synth || this._estado() === 'idle') {
      return this._estado();
    }

    if (this._estado() === 'playing') {
      this.sessaoId += 1;
      this.synth.cancel();
      this._estado.set('paused');
    } else {
      this._estado.set('playing');
      this.falarProxima(this.sessaoId);
    }

    return this._estado();
  }

  definirVelocidade(novaVelocidade: ReadingSpeed): ReadingSpeed {
    this._velocidade.set(novaVelocidade);

    if (this.suportado && this.synth && this._estado() === 'playing') {
      this.sessaoId += 1;
      this.synth.cancel();
      this.falarProxima(this.sessaoId);
    }

    return novaVelocidade;
  }

  definirIdioma(novoIdioma: ReadingLanguageCode): ReadingLanguageCode {
    this._idioma.set(novoIdioma);

    if (this.suportado && this.synth) {
      this.atualizarVoz();
      if (this._estado() === 'playing') {
        this.sessaoId += 1;
        this.synth.cancel();
        this.falarProxima(this.sessaoId);
      }
    }

    return novoIdioma;
  }

  parar(): void {
    this.sessaoId += 1;
    this.filasFrases = [];
    this.indiceAtual = 0;
    this.synth?.cancel();
    this._estado.set('idle');
  }

  ngOnDestroy(): void {
    this.parar();
    if (this.suportado && this.synth) {
      this.synth.removeEventListener('voiceschanged', this.aoMudarVozes);
      this.win.removeEventListener('beforeunload', this.aoSairDaPagina);
    }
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

    this.vozSelecionada =
      vozes.find((v) => ehExato(v) && ehPreferida(v)) ??
      vozes.find((v) => ehPrefixo(v) && ehPreferida(v)) ??
      vozes.find((v) => ehExato(v) && ehNeural(v)) ??
      vozes.find((v) => ehPrefixo(v) && ehNeural(v)) ??
      vozes.find((v) => ehExato(v)) ??
      vozes.find((v) => ehPrefixo(v)) ??
      null;

    return this.vozSelecionada;
  }

  private falarProxima(idSessao: number): void {
    const frase = this.filasFrases[this.indiceAtual];
    if (frase === undefined) {
      this.filasFrases = [];
      this.indiceAtual = 0;
      this._estado.set('idle');
      return;
    }

    const UtteranceCtor = this.UtteranceCtor!;
    const utterance = new UtteranceCtor(frase);
    const voz = this.vozSelecionada ?? this.atualizarVoz();

    if (voz) {
      utterance.voice = voz;
      utterance.lang = voz.lang;
    } else {
      utterance.lang = obterConfigIdioma(this._idioma()).codigo;
    }
    utterance.rate = this._velocidade();

    utterance.onend = (): void => {
      if (idSessao !== this.sessaoId) return;
      this.indiceAtual += 1;
      this.falarProxima(idSessao);
    };

    utterance.onerror = (event: SpeechSynthesisErrorEvent): void => {
      if (idSessao !== this.sessaoId) return;
      if (event.error === 'canceled' || event.error === 'interrupted') {
        return;
      }
      this.filasFrases = [];
      this.indiceAtual = 0;
      this._estado.set('idle');
      this.onErrorCallback?.('Erro ao reproduzir áudio neste navegador.');
    };

    this.synth!.speak(utterance);
  }
}
