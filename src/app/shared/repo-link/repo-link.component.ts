import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-repo-link',
  imports: [IconComponent],
  templateUrl: './repo-link.component.html',
  styleUrl: './repo-link.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RepoLinkComponent {
  readonly href = input('https://github.com/diasgarcia/audile');
}
