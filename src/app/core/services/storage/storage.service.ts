import { inject, Injectable } from '@angular/core';
import {
  AppTheme,
  FontSizePreset,
  IDIOMA_PADRAO,
  LAYOUT_PADRAO,
  ReadingLanguageCode,
  ReadingLayout,
  ReadingSpeed,
  TAMANHO_FONTE_PADRAO
} from '../../models/reading.model';
import { LOCAL_STORAGE_TOKEN } from '../../tokens/browser.tokens';
import {
  ehIdiomaValido,
  ehLayoutValido,
  ehTamanhoFonteValido,
  ehTemaValido,
  ehVelocidadeValida
} from '../../utils/text/text.util';

const STORAGE_TEXT_KEY = 'audile:texto';
const STORAGE_POSITION_KEY = 'audile:posicao';
const STORAGE_SPEED_KEY = 'audile:velocidade';
const STORAGE_LANG_KEY = 'audile:idioma';
const STORAGE_VOICE_PREFIX = 'audile:voz:';
const STORAGE_THEME_KEY = 'audile:tema';
const STORAGE_FONT_KEY = 'audile:fonte';
const STORAGE_LAYOUT_KEY = 'audile:layout';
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

  carregarPosicao(): number {
    if (!this.storage) return 0;
    try {
      const salvo = Number(this.storage.getItem(STORAGE_POSITION_KEY));
      return Number.isInteger(salvo) && salvo > 0 ? salvo : 0;
    } catch {
      return 0;
    }
  }

  salvarPosicao(offset: number): void {
    if (!this.storage) return;
    try {
      const normalizado = Number.isFinite(offset) ? Math.floor(offset) : 0;
      if (normalizado > 0) {
        this.storage.setItem(STORAGE_POSITION_KEY, String(normalizado));
      } else {
        this.storage.removeItem(STORAGE_POSITION_KEY);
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

  carregarVoz(idioma: ReadingLanguageCode): string | null {
    if (!this.storage) return null;
    try {
      const salvo = this.storage.getItem(`${STORAGE_VOICE_PREFIX}${idioma}`);
      return salvo?.trim() ? salvo : null;
    } catch {
      return null;
    }
  }

  salvarVoz(idioma: ReadingLanguageCode, voiceURI: string | null): void {
    if (!this.storage) return;
    try {
      const chave = `${STORAGE_VOICE_PREFIX}${idioma}`;
      if (voiceURI?.trim()) {
        this.storage.setItem(chave, voiceURI);
      } else {
        this.storage.removeItem(chave);
      }
    } catch {
      // Ignora falhas de storage em modo privado restrito.
    }
  }

  carregarTema(padrao: AppTheme = 'dark'): AppTheme {
    if (!this.storage) return padrao;
    try {
      const salvo = this.storage.getItem(STORAGE_THEME_KEY) ?? '';
      return ehTemaValido(salvo) ? salvo : padrao;
    } catch {
      return padrao;
    }
  }

  salvarTema(tema: AppTheme): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_THEME_KEY, tema);
    } catch {
      // Ignora falhas de storage em modo privado restrito.
    }
  }

  carregarTamanhoFonte(): FontSizePreset {
    if (!this.storage) return TAMANHO_FONTE_PADRAO;
    try {
      const salvo = this.storage.getItem(STORAGE_FONT_KEY) ?? '';
      return ehTamanhoFonteValido(salvo) ? salvo : TAMANHO_FONTE_PADRAO;
    } catch {
      return TAMANHO_FONTE_PADRAO;
    }
  }

  salvarTamanhoFonte(tamanho: FontSizePreset): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_FONT_KEY, tamanho);
    } catch {
      // Ignora falhas de storage em modo privado restrito.
    }
  }

  carregarLayout(): ReadingLayout {
    if (!this.storage) return LAYOUT_PADRAO;
    try {
      const salvo = this.storage.getItem(STORAGE_LAYOUT_KEY) ?? '';
      return ehLayoutValido(salvo) ? salvo : LAYOUT_PADRAO;
    } catch {
      return LAYOUT_PADRAO;
    }
  }

  salvarLayout(layout: ReadingLayout): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_LAYOUT_KEY, layout);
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
