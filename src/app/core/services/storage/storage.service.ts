import { inject, Injectable } from '@angular/core';
import { IDIOMA_PADRAO, ReadingLanguageCode, ReadingSpeed } from '../../models/reading.model';
import { LOCAL_STORAGE_TOKEN } from '../../tokens/browser.tokens';
import { ehIdiomaValido, ehVelocidadeValida } from '../../utils/text/text.util';

const STORAGE_TEXT_KEY = 'audile:texto';
const STORAGE_SPEED_KEY = 'audile:velocidade';
const STORAGE_LANG_KEY = 'audile:idioma';
const STORAGE_VISITED_KEY = 'audile:visitado';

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

  carregarIdioma(): ReadingLanguageCode {
    if (!this.storage) return IDIOMA_PADRAO;
    try {
      const salvo = this.storage.getItem(STORAGE_LANG_KEY) ?? '';
      return ehIdiomaValido(salvo) ? salvo : IDIOMA_PADRAO;
    } catch {
      return IDIOMA_PADRAO;
    }
  }

  salvarIdioma(idioma: ReadingLanguageCode): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_LANG_KEY, idioma);
    } catch {
      // Ignora falhas de storage em modo privado restrito.
    }
  }

  ehPrimeiraVisita(): boolean {
    if (!this.storage) return false;
    try {
      if (this.storage.getItem(STORAGE_VISITED_KEY)) {
        return false;
      }
      this.storage.setItem(STORAGE_VISITED_KEY, '1');
      return this.storage.getItem(STORAGE_TEXT_KEY) === null;
    } catch {
      return false;
    }
  }
}
