import { inject, Injectable } from '@angular/core';
import { ReadingSpeed } from '../models/reading.model';
import { LOCAL_STORAGE_TOKEN } from '../tokens/browser.tokens';
import { ehVelocidadeValida } from '../utils/text.util';

const STORAGE_TEXT_KEY = 'audile:texto';
const STORAGE_SPEED_KEY = 'audile:velocidade';

@Injectable({ providedIn: 'root' })
export class StorageService {
  private readonly storage = inject(LOCAL_STORAGE_TOKEN);

  carregarTexto(): string {
    if (!this.storage) return '';
    try {
      return this.storage.getItem(STORAGE_TEXT_KEY) ?? '';
    } catch {
      return '';
    }
  }

  salvarTexto(texto: string): void {
    if (!this.storage) return;
    try {
      if (texto.trim()) {
        this.storage.setItem(STORAGE_TEXT_KEY, texto);
      } else {
        this.storage.removeItem(STORAGE_TEXT_KEY);
      }
    } catch {
      // Ignora falhas de storage em modo privado restrito.
    }
  }

  carregarVelocidade(): ReadingSpeed {
    if (!this.storage) return 1;
    try {
      const salvo = Number(this.storage.getItem(STORAGE_SPEED_KEY));
      return ehVelocidadeValida(salvo) ? salvo : 1;
    } catch {
      return 1;
    }
  }

  salvarVelocidade(velocidade: ReadingSpeed): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_SPEED_KEY, String(velocidade));
    } catch {
      // Ignora falhas de storage em modo privado restrito.
    }
  }
}
