import { Component, computed, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { coverUrl } from '../core/api';

/** Square book cover from the server cache, with icon fallback. */
@Component({
  selector: 'app-cover',
  imports: [MatIconModule],
  template: `
    @if (src() && !failed()) {
      <img [src]="src()" [alt]="alt()" loading="lazy" (error)="failed.set(true)" />
    } @else {
      <mat-icon>menu_book</mat-icon>
    }
  `,
  styles: `
    :host { display: inline-flex; align-items: center; justify-content: center; flex: none; overflow: hidden;
      border-radius: 6px; background: var(--mat-sys-surface-container-highest); aspect-ratio: 1; }
    img { width: 100%; height: 100%; object-fit: cover; display: block; }
    mat-icon { opacity: .5; }
  `,
  host: { '[style.width.px]': 'size()', '[style.height.px]': 'size()' },
})
export class Cover {
  bookId = input.required<string>();
  hasCover = input(true);
  size = input(48);
  alt = input('');
  protected failed = signal(false);
  protected src = computed(() => (this.hasCover() ? coverUrl(this.bookId()) : null));
}
