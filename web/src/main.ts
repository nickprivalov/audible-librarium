import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { setCoverResolver } from './app/core/api';
import { environment } from './environments/environment';

async function main() {
  if (environment.demo) {
    const { demoBackend } = await import('./app/demo/demo-backend');
    setCoverResolver((id) => demoBackend.cover(id));
  }
  await bootstrapApplication(App, appConfig);
}

main().catch((err) => console.error(err));
