import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked
} from '@angular/core';
import {
  IDIOMAS_LEITURA,
  IDIOMAS_TRADUCAO_ORIGEM,
  ReadingLanguageCode,
  TranslationRequest
} from '../../../../core/models/reading.model';
import { IconComponent } from '../../../../shared/icon/icon.component';

type CampoTraducao = 'origem' | 'destino';

@Component({
  selector: 'app-toolbar-translate',
  imports: [IconComponent],
  templateUrl: './toolbar-translate.component.html',
  styleUrl: './toolbar-translate.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolbarTranslateComponent {
  readonly aberto = input.required<boolean>();
  readonly idiomaAtual = input.required<ReadingLanguageCode>();
  readonly traduzindo = input(false);

  readonly traduzir = output<TranslationRequest>();

  protected readonly idiomas = IDIOMAS_LEITURA;
  protected readonly idiomasOrigem = IDIOMAS_TRADUCAO_ORIGEM;
  protected readonly listaAberta = signal<CampoTraducao | null>(null);
  protected readonly origem = signal('en');
  protected readonly destino = signal<ReadingLanguageCode>('pt-BR');

  private readonly sincronizarAbertura = effect(() => {
    if (this.aberto()) {
      this.destino.set(untracked(() => this.idiomaAtual()));
    } else {
      this.listaAberta.set(null);
    }
  });

  protected readonly nomeOrigem = computed(() => {
    const codigo = this.origem();
    return this.idiomasOrigem.find((item) => item.codigo === codigo)?.nome ?? codigo;
  });

  protected readonly nomeDestino = computed(() => {
    const codigo = this.destino();
    return this.idiomas.find((item) => item.codigo === codigo)!.nome;
  });

  protected readonly podeTraduzir = computed(
    () => !this.traduzindo() && this.origem() !== this.destino().split('-')[0]
  );

  protected alternarLista(campo: CampoTraducao): void {
    this.listaAberta.update((atual) => (atual === campo ? null : campo));
  }

  protected selecionarOrigem(codigo: string): void {
    this.origem.set(codigo);
    this.listaAberta.set(null);
  }

  protected selecionarDestino(codigo: ReadingLanguageCode): void {
    this.destino.set(codigo);
    this.listaAberta.set(null);
  }

  protected confirmar(): void {
    if (!this.podeTraduzir()) return;
    this.traduzir.emit({
      origem: this.origem(),
      destino: this.destino()
    });
  }
}
