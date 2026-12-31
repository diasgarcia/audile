import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal
} from '@angular/core';
import { PdfInfo, PdfPageRange } from '../../../core/models/reading.model';
import { MAX_PAGINAS_OCR_PDF } from '../../../core/services/pdf/pdf.service';
import { IconComponent } from '../../../shared/icon/icon.component';

@Component({
  selector: 'app-pdf-range',
  imports: [IconComponent],
  templateUrl: './pdf-range.component.html',
  styleUrl: './pdf-range.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'aoPressionarTecla($event)'
  }
})
export class PdfRangeComponent {
  readonly info = input.required<PdfInfo>();
  readonly confirmado = output<PdfPageRange>();
  readonly cancelado = output<void>();

  protected readonly maxOcr = MAX_PAGINAS_OCR_PDF;
  protected readonly inicio = signal(1);
  protected readonly fim = signal(1);

  private readonly sincronizarInfo = effect(() => {
    const { totalPaginas, escaneado } = this.info();
    this.inicio.set(1);
    this.fim.set(escaneado ? Math.min(totalPaginas, MAX_PAGINAS_OCR_PDF) : totalPaginas);
  });

  protected readonly resumo = computed(() => {
    const { totalPaginas, escaneado } = this.info();
    return escaneado ? `PDF escaneado · ${totalPaginas} páginas` : `PDF · ${totalPaginas} páginas`;
  });

  protected readonly valido = computed(() => {
    const i = this.inicio();
    const f = this.fim();
    const { totalPaginas, escaneado } = this.info();
    const limite = escaneado ? MAX_PAGINAS_OCR_PDF : totalPaginas;
    return (
      Number.isInteger(i) &&
      Number.isInteger(f) &&
      i >= 1 &&
      f >= i &&
      f <= totalPaginas &&
      f - i + 1 <= limite
    );
  });

  protected aoAlterarInicio(valor: string): void {
    this.inicio.set(Number(valor));
  }

  protected aoAlterarFim(valor: string): void {
    this.fim.set(Number(valor));
  }

  protected confirmar(): void {
    if (!this.valido()) return;
    this.confirmado.emit({ inicio: this.inicio(), fim: this.fim() });
  }

  protected aoPressionarTecla(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelado.emit();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.confirmar();
    }
  }
}
