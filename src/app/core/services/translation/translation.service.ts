import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import { ReadingLanguageCode, TranslationWorkerLike } from '../../models/reading.model';
import {
  TRANSLATION_ASSET_FETCHER_TOKEN,
  TRANSLATION_WORKER_FACTORY_TOKEN
} from '../../tokens/browser.tokens';
import {
  obterParesModelo,
  obterUrlsParModelo,
  ParModeloTraducao
} from '../../utils/translation/translation.util';

interface MensagemRespostaWorker {
  readonly id?: number;
  readonly result?: unknown;
  readonly error?: { readonly message?: string };
}

interface ItemRespostaTraducao {
  readonly target: { readonly text: string };
}

interface ChamadaPendente {
  readonly resolve: (valor: unknown) => void;
  readonly reject: (erro: Error) => void;
}

@Injectable({ providedIn: 'root' })
export class TranslationService implements OnDestroy {
  private readonly criarWorker = inject(TRANSLATION_WORKER_FACTORY_TOKEN);
  private readonly buscarAsset = inject(TRANSLATION_ASSET_FETCHER_TOKEN);

  private readonly _traduzindo = signal(false);
  readonly traduzindo = this._traduzindo.asReadonly();

  private worker: TranslationWorkerLike | null = null;
  private workerInicializado = false;
  private readonly modelosCarregados = new Set<string>();
  private readonly pendentes = new Map<number, ChamadaPendente>();
  private proximoId = 1;

  private readonly aoReceberMensagem = (evento: unknown): void => {
    const dados = (evento as MessageEvent<MensagemRespostaWorker>).data;
    if (!dados || typeof dados.id !== 'number') return;

    const pendente = this.pendentes.get(dados.id);
    if (!pendente) return;
    this.pendentes.delete(dados.id);

    if (dados.error) {
      pendente.reject(new Error(dados.error.message || 'Erro ao traduzir texto.'));
      return;
    }
    pendente.resolve(dados.result);
  };

  private readonly aoErroWorker = (): void => {
    this.reiniciarWorker(new Error('Falha no motor de tradução local.'));
  };

  async traduzir(
    texto: string,
    origem: string,
    destino: ReadingLanguageCode,
    aoProgresso?: (mensagem: string) => void
  ): Promise<string> {
    if (!texto.trim()) return texto;

    const pares = obterParesModelo(origem, destino);
    if (pares.length === 0) return texto;

    this._traduzindo.set(true);
    try {
      await this.garantirWorkerInicializado(aoProgresso);

      for (let i = 0; i < pares.length; i += 1) {
        await this.garantirModeloCarregado(pares[i]!, i, pares.length, aoProgresso);
      }

      aoProgresso?.('Traduzindo…');
      return await this.traduzirPreservandoParagrafos(texto, pares);
    } finally {
      this._traduzindo.set(false);
    }
  }

  ngOnDestroy(): void {
    this.reiniciarWorker();
  }

  private async garantirWorkerInicializado(
    aoProgresso?: (mensagem: string) => void
  ): Promise<void> {
    if (this.worker && this.workerInicializado) return;

    const instancia = this.criarWorker();
    if (!instancia) {
      throw new Error('Tradução local indisponível neste navegador.');
    }

    this.worker = instancia;
    instancia.addEventListener('message', this.aoReceberMensagem);
    instancia.addEventListener('error', this.aoErroWorker);

    aoProgresso?.('Carregando tradutor…');
    try {
      await this.chamarWorker('initialize', [{ useNativeIntGemm: false, cacheSize: 0 }]);
      this.workerInicializado = true;
    } catch (erro) {
      this.reiniciarWorker();
      throw erro;
    }
  }

  private async garantirModeloCarregado(
    par: ParModeloTraducao,
    indicePar: number,
    totalPares: number,
    aoProgresso?: (mensagem: string) => void
  ): Promise<void> {
    const chave = `${par.from}-${par.to}`;
    if (this.modelosCarregados.has(chave)) return;

    const urls = obterUrlsParModelo(par);
    const carregados = [0, 0, 0];
    const totais = [20_000_000, 4_000_000, 800_000];

    const reportar = (indiceArquivo: number, bytes: number, total: number): void => {
      carregados[indiceArquivo] = bytes;
      if (total > 0) totais[indiceArquivo] = total;
      const somaCarregados = carregados[0]! + carregados[1]! + carregados[2]!;
      const somaTotais = totais[0]! + totais[1]! + totais[2]!;
      const fracPar = Math.min(1, somaCarregados / somaTotais);
      const pct = Math.round(((indicePar + fracPar) / totalPares) * 100);
      aoProgresso?.(`Baixando tradutor… ${pct}%`);
    };

    const [model, shortlist, vocab] = await Promise.all([
      this.buscarAsset(urls.model, (b, t) => reportar(0, b, t)),
      this.buscarAsset(urls.shortlist, (b, t) => reportar(1, b, t)),
      this.buscarAsset(urls.vocab, (b, t) => reportar(2, b, t))
    ]);

    await this.chamarWorker(
      'loadTranslationModel',
      [par, { model, shortlist, vocabs: [vocab] }],
      [model, shortlist, vocab]
    );
    this.modelosCarregados.add(chave);
  }

  private async traduzirPreservandoParagrafos(
    texto: string,
    pares: readonly ParModeloTraducao[]
  ): Promise<string> {
    const partes = texto.split(/(\n+)/);
    const indicesBlocos: number[] = [];
    const textosParaTraduzir: {
      readonly text: string;
      readonly html: boolean;
      readonly qualityScores: boolean;
    }[] = [];

    for (let i = 0; i < partes.length; i += 1) {
      if (partes[i]!.trim().length > 0) {
        indicesBlocos.push(i);
        textosParaTraduzir.push({ text: partes[i]!, html: false, qualityScores: false });
      }
    }

    const respostas = (await this.chamarWorker('translate', [
      { models: pares, texts: textosParaTraduzir }
    ])) as readonly ItemRespostaTraducao[];

    for (let i = 0; i < indicesBlocos.length; i += 1) {
      partes[indicesBlocos[i]!] = respostas[i]!.target.text.trim();
    }

    return partes.join('');
  }

  private chamarWorker(
    name: string,
    args: readonly unknown[],
    transfer?: Transferable[]
  ): Promise<unknown> {
    const id = this.proximoId;
    this.proximoId += 1;

    return new Promise((resolve, reject) => {
      this.pendentes.set(id, { resolve, reject });
      this.worker!.postMessage({ id, name, args }, transfer);
    });
  }

  private reiniciarWorker(erro?: Error): void {
    const instancia = this.worker;
    this.worker = null;
    this.workerInicializado = false;
    this.modelosCarregados.clear();

    if (instancia) {
      instancia.removeEventListener('message', this.aoReceberMensagem);
      instancia.removeEventListener('error', this.aoErroWorker);
      instancia.terminate();
    }

    if (erro) {
      for (const pendente of this.pendentes.values()) {
        pendente.reject(erro);
      }
    }
    this.pendentes.clear();
  }
}
