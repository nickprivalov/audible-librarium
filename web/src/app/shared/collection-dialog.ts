import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { firstValueFrom } from 'rxjs';

export interface CollectionDialogData {
  title: string;
  name?: string;
  description?: string;
  isOrdered?: boolean;
}
export interface CollectionDialogResult {
  name: string;
  description: string;
  isOrdered: boolean;
}

@Component({
  selector: 'app-collection-dialog',
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSlideToggleModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <form mat-dialog-content (ngSubmit)="save()" id="collection-form">
      <mat-form-field appearance="outline" class="full">
        <mat-label>Name</mat-label>
        <input matInput name="name" [(ngModel)]="name" required cdkFocusInitial />
      </mat-form-field>
      <mat-form-field appearance="outline" class="full">
        <mat-label>Description</mat-label>
        <textarea matInput name="description" [(ngModel)]="description" rows="3"></textarea>
      </mat-form-field>
      <mat-slide-toggle name="ordered" [(ngModel)]="isOrdered">Ordered sequence</mat-slide-toggle>
      <p class="muted hint">{{ isOrdered ? 'Entries are read in the listed order.' : 'Entries can be read in any order.' }}</p>
    </form>
    <div mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancel</button>
      <button mat-flat-button type="submit" form="collection-form" [disabled]="!name.trim()">Save</button>
    </div>
  `,
  styles: `.full { width: 100%; } form { min-width: min(420px, 80vw); padding-top: 8px !important; } .hint { margin: 6px 0 0; }`,
})
export class CollectionDialog {
  protected data = inject<CollectionDialogData>(MAT_DIALOG_DATA);
  private ref = inject(MatDialogRef<CollectionDialog, CollectionDialogResult>);
  protected name = this.data.name ?? '';
  protected description = this.data.description ?? '';
  protected isOrdered = this.data.isOrdered ?? true;

  save() {
    if (!this.name.trim()) return;
    this.ref.close({ name: this.name.trim(), description: this.description, isOrdered: this.isOrdered });
  }

  static open(dialog: MatDialog, data: CollectionDialogData) {
    return firstValueFrom(dialog.open(CollectionDialog, { data }).afterClosed()) as Promise<CollectionDialogResult | undefined>;
  }
}
