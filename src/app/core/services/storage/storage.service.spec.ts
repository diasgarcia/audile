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

    expect(service.carregarPosicao()).toBe(0);
    service.salvarPosicao(142.8);
    expect(service.carregarPosicao()).toBe(142);
    dados.set('audile:posicao', 'abc');
    expect(service.carregarPosicao()).toBe(0);
    dados.set('audile:posicao', '-5');
    expect(service.carregarPosicao()).toBe(0);
    service.salvarPosicao(Number.NaN);
    expect(service.carregarPosicao()).toBe(0);
    service.salvarPosicao(80);
    service.salvarPosicao(0);
    expect(service.carregarPosicao()).toBe(0);

    service.salvarVelocidade(1.5);
    expect(service.carregarVelocidade()).toBe(1.5);

    dados.set('audile:velocidade', '9');
    expect(service.carregarVelocidade()).toBe(1);

    service.salvarIdioma('en-US');
    expect(service.carregarIdioma()).toBe('en-US');

    dados.set('audile:idioma', 'xx-XX');
    expect(service.carregarIdioma()).toBe('pt-BR');

    expect(service.carregarVoz('pt-BR')).toBeNull();
    service.salvarVoz('pt-BR', 'uri-francisca');
    expect(service.carregarVoz('pt-BR')).toBe('uri-francisca');
    service.salvarVoz('pt-BR', null);
    expect(service.carregarVoz('pt-BR')).toBeNull();

    expect(service.carregarTema()).toBe('dark');
    expect(service.carregarTema('light')).toBe('light');
    service.salvarTema('light');
    expect(service.carregarTema('dark')).toBe('light');
    dados.set('audile:tema', 'sepia');
    expect(service.carregarTema('dark')).toBe('dark');

    expect(service.carregarTamanhoFonte()).toBe('md');
    service.salvarTamanhoFonte('lg');
    expect(service.carregarTamanhoFonte()).toBe('lg');
    dados.set('audile:fonte', 'xl');
    expect(service.carregarTamanhoFonte()).toBe('md');

    expect(service.carregarLayout()).toBe('scroll');
    service.salvarLayout('paged');
    expect(service.carregarLayout()).toBe('paged');
    dados.set('audile:layout', 'grid');
    expect(service.carregarLayout()).toBe('scroll');
  });

  it('deve operar sem falhar quando storage for nulo ou lançar exceção', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_TOKEN, useValue: null }]
    });
    const serviceSemStorage = TestBed.inject(StorageService);

    serviceSemStorage.salvarTexto('abc');
    serviceSemStorage.salvarPosicao(40);
    serviceSemStorage.salvarVelocidade(2);
    serviceSemStorage.salvarIdioma('es-ES');
    serviceSemStorage.salvarVoz('es-ES', 'uri-elvira');
    serviceSemStorage.salvarTema('light');
    serviceSemStorage.salvarTamanhoFonte('sm');
    serviceSemStorage.salvarLayout('paged');
    expect(serviceSemStorage.carregarTexto()).toBe('');
    expect(serviceSemStorage.carregarPosicao()).toBe(0);
    expect(serviceSemStorage.carregarVelocidade()).toBe(1);
    expect(serviceSemStorage.carregarIdioma()).toBe('pt-BR');
    expect(serviceSemStorage.carregarVoz('es-ES')).toBeNull();
    expect(serviceSemStorage.carregarTema('light')).toBe('light');
    expect(serviceSemStorage.carregarTamanhoFonte()).toBe('md');
    expect(serviceSemStorage.carregarLayout()).toBe('scroll');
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
    expect(() => serviceComErro.salvarPosicao(40)).not.toThrow();
    expect(() => serviceComErro.salvarVelocidade(1.25)).not.toThrow();
    expect(() => serviceComErro.salvarIdioma('fr-FR')).not.toThrow();
    expect(() => serviceComErro.salvarVoz('fr-FR', 'uri-denise')).not.toThrow();
    expect(() => serviceComErro.salvarTema('light')).not.toThrow();
    expect(() => serviceComErro.salvarTamanhoFonte('lg')).not.toThrow();
    expect(() => serviceComErro.salvarLayout('paged')).not.toThrow();
    expect(serviceComErro.carregarTexto()).toBe('');
    expect(serviceComErro.carregarPosicao()).toBe(0);
    expect(serviceComErro.carregarVelocidade()).toBe(1);
    expect(serviceComErro.carregarIdioma()).toBe('pt-BR');
    expect(serviceComErro.carregarVoz('fr-FR')).toBeNull();
    expect(serviceComErro.carregarTema()).toBe('dark');
    expect(serviceComErro.carregarTamanhoFonte()).toBe('md');
    expect(serviceComErro.carregarLayout()).toBe('scroll');
    expect(serviceComErro.ehPrimeiraVisita()).toBe(false);
  });
});
