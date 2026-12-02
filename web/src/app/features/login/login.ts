import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { errorMessage } from '../../core/api';
import { Auth } from '../../core/auth';

@Component({
  selector: 'app-login',
  imports: [FormsModule, MatCardModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule],
  template: `
    <mat-card appearance="outlined">
      <mat-card-header>
        <mat-icon mat-card-avatar class="logo">auto_stories</mat-icon>
        <mat-card-title>Audible Librarium</mat-card-title>
        <mat-card-subtitle>The archive awaits authentication</mat-card-subtitle>
      </mat-card-header>
      <form (ngSubmit)="submit()">
        <mat-card-content>
          <mat-form-field appearance="outline" class="full">
            <mat-label>Password</mat-label>
            <input matInput type="password" name="password" [(ngModel)]="password" autocomplete="current-password" required autofocus />
          </mat-form-field>
          @if (error()) { <p class="error">{{ error() }}</p> }
        </mat-card-content>
        <mat-card-actions align="end">
          <button mat-flat-button type="submit" [disabled]="busy() || !password">Enter</button>
        </mat-card-actions>
      </form>
    </mat-card>
  `,
  styles: `
    :host { display: grid; place-items: center; min-height: 100vh; padding: 16px; box-sizing: border-box; }
    mat-card { width: min(400px, 100%); }
    .logo { color: var(--mat-sys-primary); font-size: 40px; width: 40px; height: 40px; }
    .full { width: 100%; margin-top: 16px; }
    .error { color: var(--mat-sys-error); margin: 0; }
  `,
})
export class LoginPage {
  private auth = inject(Auth);
  private router = inject(Router);
  protected password = '';
  protected busy = signal(false);
  protected error = signal('');

  async submit() {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.login(this.password);
      this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
