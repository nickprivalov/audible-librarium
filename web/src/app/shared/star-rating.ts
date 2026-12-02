import { Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-star-rating',
  imports: [MatIconModule],
  template: `
    @for (s of stars; track s) {
      <button type="button" [disabled]="readonly()" (click)="rate(s)" [attr.aria-label]="s + ' stars'">
        <mat-icon [class.on]="(value() ?? 0) >= s">{{ (value() ?? 0) >= s ? 'star' : 'star_border' }}</mat-icon>
      </button>
    }
  `,
  styles: `
    :host { display: inline-flex; }
    button { background: none; border: 0; padding: 0; cursor: pointer; color: var(--mat-sys-on-surface-variant); line-height: 0; }
    button:disabled { cursor: default; }
    mat-icon { font-size: var(--star-size, 22px); width: var(--star-size, 22px); height: var(--star-size, 22px); }
    mat-icon.on { color: var(--mat-sys-tertiary); }
  `,
})
export class StarRating {
  value = input<number | null>(null);
  readonly = input(false);
  changed = output<number | null>();
  protected stars = [1, 2, 3, 4, 5];
  rate(s: number) {
    this.changed.emit(this.value() === s ? null : s); // click same star clears
  }
}
