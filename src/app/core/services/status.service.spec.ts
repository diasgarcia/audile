import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StatusService } from './status.service';

describe('StatusService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('deve exibir mensagem persistente quando duracaoMs não for informada', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(StatusService);

    service.mostrar('Carregando OCR…');
    vi.advanceTimersByTime(10000);

    expect(service.mensagem()).toBe('Carregando OCR…');
  });

  it('deve limpar mensagem automaticamente após duracaoMs e reiniciar timer ao mostrar nova mensagem', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(StatusService);

    service.mostrar('Primeira', 2000);
    vi.advanceTimersByTime(1500);
    service.mostrar('Segunda', 2000);
    vi.advanceTimersByTime(1500);

    expect(service.mensagem()).toBe('Segunda');

    vi.advanceTimersByTime(500);

    expect(service.mensagem()).toBe('');
  });

  it('deve limpar mensagem manualmente e cancelar timer pendente ao destruir', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(StatusService);

    service.mostrar('Temporária', 3000);
    service.limpar();

    expect(service.mensagem()).toBe('');

    service.mostrar('Antes de destruir', 3000);
    service.ngOnDestroy();
    vi.advanceTimersByTime(3000);

    expect(service.mensagem()).toBe('Antes de destruir');
  });
});
