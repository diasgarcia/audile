import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { OcrAssetProgress, TranslationWorkerLike } from '../../models/reading.model';
import {
  TRANSLATION_ASSET_FETCHER_TOKEN,
  TRANSLATION_WORKER_FACTORY_TOKEN
} from '../../tokens/browser.tokens';
import { TranslationService } from './translation.service';

interface MockTranslationWorker extends TranslationWorkerLike {
  readonly chamadas: { readonly id: number; readonly name: string; readonly args: unknown[] }[];
  readonly terminate: ReturnType<typeof vi.fn<() => void>>;
  dispararMensagem(data: unknown): void;
  dispararErro(): void;
}

function criarWorkerMock(
  responder?: (chamada: { id: number; name: string; args: unknown[] }, worker: MockTranslationWorker) => void
): MockTranslationWorker {
  const listeners: Record<'message' | 'error', Set<(event: unknown) => void>> = {
    message: new Set(),
    error: new Set()
  };

  const worker: MockTranslationWorker = {
    chamadas: [],
    addEventListener: vi.fn((tipo: 'message' | 'error', fn: (event: unknown) => void) => {
      listeners[tipo].add(fn);
    }),
    removeEventListener: vi.fn((tipo: 'message' | 'error', fn: (event: unknown) => void) => {
      listeners[tipo].delete(fn);
    }),
    terminate: vi.fn<() => void>(),
    postMessage: vi.fn((msg: unknown) => {
      const chamada = msg as { id: number; name: string; args: unknown[] };
      worker.chamadas.push(chamada);
      if (responder) {
        responder(chamada, worker);
        return;
      }
      queueMicrotask(() => {
        if (chamada.name === 'translate') {
          const payload = chamada.args[0] as { texts: { text: string }[] };
          worker.dispararMensagem({
            id: chamada.id,
            result: payload.texts.map((item) => ({
              target: { text: ` [PT] ${item.text} ` }
            }))
          });
          return;
        }
        worker.dispararMensagem({ id: chamada.id, result: true });
      });
    }),
    dispararMensagem(data: unknown) {
      for (const fn of listeners.message) fn({ data });
    },
    dispararErro() {
      for (const fn of listeners.error) fn({});
    }
  };

  return worker;
}

describe('TranslationService', () => {
  it('deve retornar texto inalterado quando vazio ou origem igual ao destino sem iniciar worker', async () => {
    const factory = vi.fn(() => criarWorkerMock());
    TestBed.configureTestingModule({
      providers: [
        TranslationService,
        { provide: TRANSLATION_WORKER_FACTORY_TOKEN, useValue: factory },
        { provide: TRANSLATION_ASSET_FETCHER_TOKEN, useValue: vi.fn() }
      ]
    });
    const service = TestBed.inject(TranslationService);

    const vazio = await service.traduzir('   ', 'en', 'pt-BR');
    const mesmoIdioma = await service.traduzir('Olá mundo', 'pt', 'pt-BR');

    expect(vazio).toBe('   ');
    expect(mesmoIdioma).toBe('Olá mundo');
    expect(factory).not.toHaveBeenCalled();
    expect(service.traduzindo()).toBe(false);
  });

  it('deve traduzir preservando parágrafos, reutilizar modelo em cache e usar pivô via inglês', async () => {
    const worker = criarWorkerMock();
    const factory = vi.fn(() => worker);
    const fetcher = vi.fn(async (_url: string, aoProgredir?: OcrAssetProgress) => {
      aoProgredir?.(50, 100);
      aoProgredir?.(100, 0);
      return new Uint8Array([1, 2, 3]).buffer;
    });
    const progressos: string[] = [];

    TestBed.configureTestingModule({
      providers: [
        TranslationService,
        { provide: TRANSLATION_WORKER_FACTORY_TOKEN, useValue: factory },
        { provide: TRANSLATION_ASSET_FETCHER_TOKEN, useValue: fetcher }
      ]
    });
    const service = TestBed.inject(TranslationService);

    const primeiro = await service.traduzir('First line.\n\nSecond line.', 'en', 'pt-BR', (m) =>
      progressos.push(m)
    );
    const segundo = await service.traduzir('Another line.', 'en', 'pt-BR');
    const viaPivo = await service.traduzir('Hola mundo.', 'es', 'pt-BR');

    // Mensagens sem id ou id desconhecido são ignoradas com segurança
    worker.dispararMensagem(null);
    worker.dispararMensagem({ id: 9999, result: true });

    service.ngOnDestroy();

    expect(primeiro).toBe('[PT] First line.\n\n[PT] Second line.');
    expect(segundo).toBe('[PT] Another line.');
    expect(viaPivo).toBe('[PT] Hola mundo.');
    expect(factory).toHaveBeenCalledTimes(1);
    // 3 arquivos para en-pt (cacheado no segundo) + 3 arquivos para es-en (en-pt já estava carregado)
    expect(fetcher).toHaveBeenCalledTimes(6);
    expect(progressos[0]).toBe('Carregando tradutor…');
    expect(progressos.some((m) => m.startsWith('Baixando tradutor… '))).toBe(true);
    expect(progressos.at(-1)).toBe('Traduzindo…');
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('deve tratar ausência de Worker, erro na inicialização, erro do worker e mensagem de erro', async () => {
    TestBed.configureTestingModule({
      providers: [
        TranslationService,
        { provide: TRANSLATION_WORKER_FACTORY_TOKEN, useValue: () => null },
        { provide: TRANSLATION_ASSET_FETCHER_TOKEN, useValue: vi.fn() }
      ]
    });
    const semWorker = TestBed.inject(TranslationService);
    await expect(semWorker.traduzir('Hello', 'en', 'pt-BR')).rejects.toThrow(
      'Tradução local indisponível neste navegador.'
    );
    semWorker.ngOnDestroy();

    TestBed.resetTestingModule();
    let tentativa = 0;
    const workerErroInit = criarWorkerMock((chamada, w) => {
      queueMicrotask(() => w.dispararMensagem({ id: chamada.id, error: {} }));
    });
    const workerCrash = criarWorkerMock((_chamada, w) => {
      queueMicrotask(() => w.dispararErro());
    });
    const workerErroMsg = criarWorkerMock((chamada, w) => {
      queueMicrotask(() => {
        if (chamada.name === 'translate') {
          w.dispararMensagem({ id: chamada.id, error: { message: 'Modelo inválido' } });
          return;
        }
        w.dispararMensagem({ id: chamada.id, result: true });
      });
    });
    const workers = [workerErroInit, workerCrash, workerErroMsg];
    TestBed.configureTestingModule({
      providers: [
        TranslationService,
        { provide: TRANSLATION_WORKER_FACTORY_TOKEN, useValue: () => workers[tentativa++]! },
        {
          provide: TRANSLATION_ASSET_FETCHER_TOKEN,
          useValue: vi.fn(async () => new Uint8Array([1]).buffer)
        }
      ]
    });
    const service = TestBed.inject(TranslationService);

    await expect(service.traduzir('Hello', 'en', 'pt-BR')).rejects.toThrow('Erro ao traduzir texto.');
    await expect(service.traduzir('Hello', 'en', 'pt-BR')).rejects.toThrow(
      'Falha no motor de tradução local.'
    );
    await expect(service.traduzir('Hello', 'en', 'pt-BR')).rejects.toThrow('Modelo inválido');
    expect(service.traduzindo()).toBe(false);
  });
});
