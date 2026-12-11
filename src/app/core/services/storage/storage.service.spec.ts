import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LOCAL_STORAGE_TOKEN } from '../../tokens/browser.tokens';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  it('deve carregar, salvar e remover texto e validar velocidade salva', () => {
    const dados = new Map<string, string>();
    const mockStorage = {
      getItem: vi.fn((chave: string) => dados.get(chave) ?? null),
      setItem: vi.fn((chave: string, valor: string) => {
        dados.set(chave, valor);
      }),
      removeItem: vi.fn((chave: string) => {
        dados.delete(chave);
      })
    } as unknown as Storage;

    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_TOKEN, useValue: mockStorage }]
    });
    const service = TestBed.inject(StorageService);

    expect(service.carregarTexto()).toBe('');
    expect(service.carregarVelocidade()).toBe(1);
    expect(service.carregarIdioma()).toBe('pt-BR');
    expect(service.ehPrimeiraVisita()).toBe(true);
    expect(service.ehPrimeiraVisita()).toBe(false);

    service.salvarTexto('Texto salvo');
    expect(service.carregarTexto()).toBe('Texto salvo');

    service.salvarTexto('   ');
    expect(service.carregarTexto()).toBe('');

    service.salvarVelocidade(1.5);
    expect(service.carregarVelocidade()).toBe(1.5);

    dados.set('audile:velocidade', '9');
    expect(service.carregarVelocidade()).toBe(1);

    service.salvarIdioma('en-US');
    expect(service.carregarIdioma()).toBe('en-US');

    dados.set('audile:idioma', 'xx-XX');
    expect(service.carregarIdioma()).toBe('pt-BR');
  });

  it('deve operar sem falhar quando storage for nulo ou lançar exceção', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_TOKEN, useValue: null }]
    });
    const serviceSemStorage = TestBed.inject(StorageService);

    serviceSemStorage.salvarTexto('abc');
    serviceSemStorage.salvarVelocidade(2);
    serviceSemStorage.salvarIdioma('es-ES');
    expect(serviceSemStorage.carregarTexto()).toBe('');
    expect(serviceSemStorage.carregarVelocidade()).toBe(1);
    expect(serviceSemStorage.carregarIdioma()).toBe('pt-BR');
    expect(serviceSemStorage.ehPrimeiraVisita()).toBe(false);

    TestBed.resetTestingModule();
    const storageComErro = {
      getItem: vi.fn(() => {
        throw new Error('QuotaExceeded');
      }),
      setItem: vi.fn(() => {
        throw new Error('QuotaExceeded');
      }),
      removeItem: vi.fn(() => {
        throw new Error('QuotaExceeded');
      })
    } as unknown as Storage;

    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_TOKEN, useValue: storageComErro }]
    });
    const serviceComErro = TestBed.inject(StorageService);

    expect(() => serviceComErro.salvarTexto('abc')).not.toThrow();
    expect(() => serviceComErro.salvarVelocidade(1.25)).not.toThrow();
    expect(() => serviceComErro.salvarIdioma('fr-FR')).not.toThrow();
    expect(serviceComErro.carregarTexto()).toBe('');
    expect(serviceComErro.carregarVelocidade()).toBe(1);
    expect(serviceComErro.carregarIdioma()).toBe('pt-BR');
    expect(serviceComErro.ehPrimeiraVisita()).toBe(false);
  });
});
