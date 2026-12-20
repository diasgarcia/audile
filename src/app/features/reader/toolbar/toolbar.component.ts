import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import {
  AppTheme,
  FontSizePreset,
  IDIOMAS_LEITURA,
  IDIOMAS_TRADUCAO_ORIGEM,
  ReadingLanguageCode,
  ReadingSpeed,
  SpeechState,
  TAMANHOS_FONTE,
  TranslationRequest
} from '../../../core/models/reading.model';
import { formatarNomeVoz } from '../../../core/utils/text/text.util';

const ROTULOS_FONTE: Readonly<Record<FontSizePreset, string>> = {
  sm: 'A-',
  md: 'A',
  lg: 'A+'
};

type CampoTraducao = 'origem' | 'destino';

@Component({
  selector: 'app-toolbar',
  standalone: true,
  templateUrl: './toolbar.component.html',
  styleUrl: './toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'aoClicarNoDocumento($event)'
  }
})
export class ToolbarComponent {
  private readonly hostEl = inject(ElementRef<HTMLElement>);

  readonly speechSuportado = input.required<boolean>();
  readonly estadoLeitura = input.required<SpeechState>();
  readonly velocidade = input.required<ReadingSpeed>();
  readonly idioma = input.required<ReadingLanguageCode>();
  readonly vozesDisponiveis = input<readonly SpeechSynthesisVoice[]>([]);
  readonly vozAtiva = input<SpeechSynthesisVoice | null>(null);
  readonly tema = input.required<AppTheme>();
  readonly tamanhoFonte = input.required<FontSizePreset>();
  readonly mostrarCamera = input.required<boolean>();
  readonly traduzindo = input(false);

  readonly alternarLeitura = output<void>();
  readonly pararLeitura = output<void>();
  readonly alternarVelocidade = output<void>();
  readonly idiomaAlterado = output<ReadingLanguageCode>();
  readonly vozAlterada = output<string>();
  readonly alternarTema = output<void>();
  readonly tamanhoFonteAlterado = output<FontSizePreset>();
  readonly traduzirTexto = output<TranslationRequest>();
  readonly colar = output<void>();
  readonly arquivosSelecionados = output<readonly File[]>();
  readonly compartilhar = output<void>();
  readonly limpar = output<void>();

  protected readonly idiomas = IDIOMAS_LEITURA;
  protected readonly idiomasOrigem = IDIOMAS_TRADUCAO_ORIGEM;
  protected readonly menuAberto = signal(false);
  protected readonly menuPreferenciasAberto = signal(false);
  protected readonly listaVozesAberta = signal(false);
  protected readonly painelTraducaoAberto = signal(false);
  protected readonly listaTraducaoAberta = signal<CampoTraducao | null>(null);
  protected readonly origemTraducao = signal('en');
  protected readonly destinoTraducao = signal<ReadingLanguageCode>('pt-BR');

  protected readonly estaLendo = computed(() => this.estadoLeitura() === 'playing');
  protected readonly leituraAtiva = computed(() => this.estadoLeitura() !== 'idle');
  protected readonly labelVelocidade = computed(() => `${this.velocidade()}x`);
  protected readonly labelFonte = computed(() => ROTULOS_FONTE[this.tamanhoFonte()]);
  protected readonly mostrarSeletorVoz = computed(() => this.vozesDisponiveis().length > 1);
  protected readonly nomeVozAtiva = computed(() => {
    const voz = this.vozAtiva();
    return voz ? formatarNomeVoz(voz.name) : '';
  });
  protected readonly contadorVoz = computed(() => {
    const vozes = this.vozesDisponiveis();
    const ativa = this.vozAtiva();
    const idx = ativa ? vozes.indexOf(ativa) : 0;
    return `${Math.max(1, idx + 1)}/${vozes.length}`;
  });
  protected readonly nomeOrigemTraducao = computed(() => {
    const codigo = this.origemTraducao();
    return this.idiomasOrigem.find((item) => item.codigo === codigo)?.nome ?? codigo;
  });
  protected readonly nomeDestinoTraducao = computed(() => {
    const codigo = this.destinoTraducao();
    return this.idiomas.find((item) => item.codigo === codigo)!.nome;
  });
  protected readonly podeTraduzir = computed(
    () => !this.traduzindo() && this.origemTraducao() !== this.destinoTraducao().split('-')[0]
  );
  protected readonly tooltipTema = computed(() =>
    this.tema() === 'dark' ? 'Tema claro' : 'Tema escuro'
  );
  protected readonly tooltipPlay = computed(() => {
    const estado = this.estadoLeitura();
    if (estado === 'playing') return 'Pausar';
    if (estado === 'paused') return 'Retomar';
    return 'Ler agora';
  });

  protected abrirMenu(): void {
    this.menuAberto.set(true);
    this.fecharPreferencias();
  }

  protected alternarMenuPreferencias(): void {
    this.menuPreferenciasAberto.update((aberto) => {
      if (aberto) {
        this.fecharSubpaineis();
      }
      return !aberto;
    });
  }

  protected ciclarTamanhoFonte(): void {
    const indiceAtual = TAMANHOS_FONTE.indexOf(this.tamanhoFonte());
    const proximo = TAMANHOS_FONTE[(indiceAtual + 1) % TAMANHOS_FONTE.length]!;
    this.tamanhoFonteAlterado.emit(proximo);
  }

  protected alternarPainelTraducao(): void {
    this.painelTraducaoAberto.update((aberto) => {
      if (aberto) {
        this.listaTraducaoAberta.set(null);
        return false;
      }
      this.listaVozesAberta.set(false);
      this.destinoTraducao.set(this.idioma());
      return true;
    });
  }

  protected alternarListaTraducao(campo: CampoTraducao): void {
    this.listaTraducaoAberta.update((atual) => (atual === campo ? null : campo));
  }

  protected selecionarOrigemTraducao(codigo: string): void {
    this.origemTraducao.set(codigo);
    this.listaTraducaoAberta.set(null);
  }

  protected selecionarDestinoTraducao(codigo: ReadingLanguageCode): void {
    this.destinoTraducao.set(codigo);
    this.listaTraducaoAberta.set(null);
  }

  protected confirmarTraducao(): void {
    if (!this.podeTraduzir()) return;
    const pedido: TranslationRequest = {
      origem: this.origemTraducao(),
      destino: this.destinoTraducao()
    };
    this.fecharTudo();
    this.traduzirTexto.emit(pedido);
  }

  protected alternarListaVozes(): void {
    this.listaVozesAberta.update((aberta) => {
      if (!aberta) {
        this.painelTraducaoAberto.set(false);
        this.listaTraducaoAberta.set(null);
      }
      return !aberta;
    });
  }

  protected selecionarIdioma(codigo: ReadingLanguageCode): void {
    this.listaVozesAberta.set(false);
    this.idiomaAlterado.emit(codigo);
  }

  protected selecionarVoz(voz: SpeechSynthesisVoice): void {
    this.vozAlterada.emit(voz.voiceURI || voz.name);
  }

  protected formatarVoz(voz: SpeechSynthesisVoice): string {
    return formatarNomeVoz(voz.name);
  }

  protected ehVozAtiva(voz: SpeechSynthesisVoice): boolean {
    const ativa = this.vozAtiva();
    return Boolean(ativa && (ativa.voiceURI || ativa.name) === (voz.voiceURI || voz.name));
  }

  protected acionarColar(): void {
    this.fecharTudo();
    this.colar.emit();
  }

  protected acionarCompartilhar(): void {
    this.fecharTudo();
    this.compartilhar.emit();
  }

  protected acionarLimpar(): void {
    this.fecharTudo();
    this.limpar.emit();
  }

  protected acionarSeletorArquivo(input: HTMLInputElement): void {
    this.fecharTudo();
    input.click();
  }

  protected aoClicarNoDocumento(event: MouseEvent): void {
    if (!this.menuAberto() || this.hostEl.nativeElement.contains(event.target as Node | null)) {
      return;
    }
    this.fecharTudo();
  }

  protected aoSelecionarArquivos(event: Event): void {
    const input = event.target as HTMLInputElement;
    const arquivos = input.files ? Array.from(input.files) : [];
    if (arquivos.length > 0) {
      this.arquivosSelecionados.emit(arquivos);
    }
    input.value = '';
  }

  private fecharSubpaineis(): void {
    this.listaVozesAberta.set(false);
    this.painelTraducaoAberto.set(false);
    this.listaTraducaoAberta.set(null);
  }

  private fecharPreferencias(): void {
    this.menuPreferenciasAberto.set(false);
    this.fecharSubpaineis();
  }

  private fecharTudo(): void {
    this.menuAberto.set(false);
    this.fecharPreferencias();
  }
}
