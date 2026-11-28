import { Injectable, OnDestroy, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class StatusService implements OnDestroy {
  private readonly _mensagem = signal('');
  private timer: ReturnType<typeof setTimeout> | null = null;

  readonly mensagem = this._mensagem.asReadonly();

  mostrar(mensagem: string, duracaoMs = 0): void {
    this.cancelarTimer();
    this._mensagem.set(mensagem);

    if (mensagem && duracaoMs > 0) {
      this.timer = setTimeout(() => {
        this._mensagem.set('');
        this.timer = null;
      }, duracaoMs);
    }
  }

  limpar(): void {
    this.cancelarTimer();
    this._mensagem.set('');
  }

  ngOnDestroy(): void {
    this.cancelarTimer();
  }

  private cancelarTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
