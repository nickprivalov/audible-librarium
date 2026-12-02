import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AUDIBLE_LOCALES, type AudibleLocaleCode, type AudibleStatus, type SyncResult } from '@librarium/shared';
import { Api, errorMessage } from '../../core/api';
import { TextDialog } from '../../shared/text-dialog';
import { environment } from '../../../environments/environment';

const LOCALE_NAMES: Record<AudibleLocaleCode, string> = {
  com: 'United States (audible.com)', 'co.uk': 'United Kingdom', ca: 'Canada', 'com.au': 'Australia', de: 'Germany',
  fr: 'France', it: 'Italy', es: 'Spain', in: 'India', 'co.jp': 'Japan',
};

@Component({
  selector: 'app-settings',
  imports: [
    FormsModule, DatePipe, MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule,
    MatIconModule, MatProgressBarModule,
  ],
  template: `
    <div class="page">
      <div class="page-header"><h1>Audible &amp; sync</h1></div>

      @if (demo) {
        <mat-card appearance="outlined" class="demo">
          <mat-card-header>
            <mat-icon mat-card-avatar>science</mat-icon>
            <mat-card-title>Demo mode</mat-card-title>
            <mat-card-subtitle>Audible connection is disabled here</mat-card-subtitle>
          </mat-card-header>
          <mat-card-content>
            <p>This copy runs entirely in your browser with a sample Horus Heresy library. Nothing is sent anywhere,
              and your edits are saved only in this browser.</p>
            <p>To sync your real Audible library, run your own instance: a Node server plus Postgres, two Docker containers.</p>
          </mat-card-content>
          <mat-card-actions>
            <a mat-flat-button [href]="repoUrl" target="_blank" rel="noopener"><mat-icon>code</mat-icon> Get it on GitHub</a>
          </mat-card-actions>
        </mat-card>
      } @else if (status(); as s) {
        @if (s.connected) {
          <mat-card appearance="outlined">
            <mat-card-header>
              <mat-icon mat-card-avatar class="ok">check_circle</mat-icon>
              <mat-card-title>Connected</mat-card-title>
              <mat-card-subtitle>Marketplace: {{ localeName(s.locale) }}</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              <p>Last sync: {{ s.lastSyncAt ? (s.lastSyncAt | date: 'medium') : 'never' }}</p>
              @if (syncing()) { <mat-progress-bar mode="indeterminate" /> <p class="muted">Consulting the archives… large libraries take a minute.</p> }
              @if (result(); as r) {
                <p>Synced <b>{{ r.total }}</b> books — {{ r.added }} new, {{ r.updated }} updated, {{ r.removed }} no longer owned, progress for {{ r.progressUpdated }}.</p>
              }
            </mat-card-content>
            <mat-card-actions>
              <button mat-flat-button (click)="sync()" [disabled]="syncing()"><mat-icon>sync</mat-icon> Sync library</button>
              <button mat-button (click)="disconnect()" [disabled]="syncing()">Disconnect</button>
            </mat-card-actions>
          </mat-card>
        } @else {
          <mat-card appearance="outlined">
            <mat-card-header>
              <mat-icon mat-card-avatar>link</mat-icon>
              <mat-card-title>Connect your Audible account</mat-card-title>
              <mat-card-subtitle>Your Amazon password never touches this app.</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              <ol class="steps">
                <li>
                  <span>Pick your marketplace and open the Amazon sign-in page.</span>
                  <div class="row wrap">
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Marketplace</mat-label>
                      <mat-select [(ngModel)]="locale">
                        @for (l of locales; track l) { <mat-option [value]="l">{{ localeName(l) }}</mat-option> }
                      </mat-select>
                    </mat-form-field>
                    <button mat-flat-button (click)="start()" [disabled]="busy()"><mat-icon>open_in_new</mat-icon> Open sign-in</button>
                  </div>
                  @if (loginUrl()) {
                    <p class="muted small">If no tab opened, <a [href]="loginUrl()" target="_blank" rel="noopener">click here</a>. Link expires in 10 minutes.</p>
                  }
                </li>
                <li>Sign in (2FA / captcha happen on Amazon). You'll land on a <b>“Page not found”</b> page. That's expected.</li>
                <li>
                  <span>Copy that page's full URL from the address bar and paste it here.</span>
                  <mat-form-field appearance="outline" class="full" subscriptSizing="dynamic">
                    <mat-label>https://www.amazon…/ap/maplanding?…</mat-label>
                    <input matInput [(ngModel)]="redirectUrl" [disabled]="!loginUrl()" />
                  </mat-form-field>
                </li>
              </ol>
              @if (error()) { <p class="error">{{ error() }}</p> }
            </mat-card-content>
            <mat-card-actions align="end">
              <button mat-flat-button (click)="finish()" [disabled]="busy() || !redirectUrl.trim()">Connect</button>
            </mat-card-actions>
          </mat-card>
        }
      }
    </div>
  `,
  styles: `
    mat-card { max-width: 720px; }
    .ok { color: var(--mat-sys-primary); }
    .steps { padding-left: 20px; display: grid; gap: 16px; }
    .steps li > span { display: block; margin-bottom: 8px; }
    .wrap { flex-wrap: wrap; }
    .full { width: 100%; }
    .small { font: var(--mat-sys-body-small); }
    .error { color: var(--mat-sys-error); }
    mat-card-actions button mat-icon { margin-right: 4px; }
  `,
})
export class SettingsPage implements OnInit {
  private api = inject(Api);
  private snack = inject(MatSnackBar);
  private dialog = inject(MatDialog);

  protected demo = environment.demo;
  protected repoUrl = environment.repoUrl;
  protected locales = AUDIBLE_LOCALES;
  protected localeName = (l: AudibleLocaleCode | null) => (l ? LOCALE_NAMES[l] : '');
  protected status = signal<AudibleStatus | null>(null);
  protected result = signal<SyncResult | null>(null);
  protected loginUrl = signal<string | null>(null);
  protected busy = signal(false);
  protected syncing = signal(false);
  protected error = signal('');
  protected locale: AudibleLocaleCode = 'com';
  protected redirectUrl = '';

  async ngOnInit() {
    if (this.demo) return;
    this.status.set(await this.api.audibleStatus());
  }

  async start() {
    this.busy.set(true);
    this.error.set('');
    try {
      const { loginUrl } = await this.api.audibleLoginStart(this.locale);
      this.loginUrl.set(loginUrl);
      window.open(loginUrl, '_blank', 'noopener');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async finish() {
    this.busy.set(true);
    this.error.set('');
    try {
      this.status.set(await this.api.audibleLoginFinish(this.redirectUrl));
      this.redirectUrl = '';
      this.loginUrl.set(null);
      this.snack.open('Audible connected. Running first sync…', undefined, { duration: 3000 });
      await this.sync();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async sync() {
    this.syncing.set(true);
    try {
      this.result.set(await this.api.sync());
      this.status.set(await this.api.audibleStatus());
    } catch (e) {
      this.snack.open(`Sync failed: ${errorMessage(e)}`, 'OK');
    } finally {
      this.syncing.set(false);
    }
  }

  async disconnect() {
    const ok = await TextDialog.open(this.dialog, {
      title: 'Disconnect Audible?',
      message: 'Deregisters this app as a device. Your books, notes and collections stay.',
      confirmText: 'Disconnect',
      danger: true,
    });
    if (ok === undefined) return;
    this.status.set(await this.api.audibleDisconnect());
    this.result.set(null);
  }
}
