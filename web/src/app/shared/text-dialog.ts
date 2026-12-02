import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';

export interface TextDialogData {
  title: string;
  message?: string;
  /** Omit for a plain confirm dialog. */
  value?: string;
  label?: string;
  confirmText?: string;
  danger?: boolean;
}

/** Confirm (no value) or multi-line text prompt. Resolves undefined on cancel. */
@Component({
  selector: 'app-text-dialog',
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <div mat-dialog-content>
      @if (data.message) { <p>{{ data.message }}</p> }
      @if (data.value !== undefined) {
        <mat-form-field appearance="outline" class="full">
          <mat-label>{{ data.label ?? 'Note' }}</mat-label>
          <textarea matInput [(ngModel)]="value" rows="4" cdkFocusInitial></textarea>
        </mat-form-field>
      }
    </div>
    <div mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancel</button>
      <button mat-flat-button [class.danger]="data.danger" (click)="ref.close(value ?? '')">{{ data.confirmText ?? 'Save' }}</button>
    </div>
  `,
  styles: `.full { width: 100%; min-width: min(420px, 80vw); } .danger { --mat-button-filled-container-color: var(--mat-sys-error); --mat-button-filled-label-text-color: var(--mat-sys-on-error); }`,
})
export class TextDialog {
  protected data = inject<TextDialogData>(MAT_DIALOG_DATA);
  protected ref = inject(MatDialogRef<TextDialog, string>);
  protected value = this.data.value;

  static open(dialog: MatDialog, data: TextDialogData) {
    return firstValueFrom(dialog.open(TextDialog, { data }).afterClosed()) as Promise<string | undefined>;
  }
}
