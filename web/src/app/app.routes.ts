import { Routes } from '@angular/router';
import { authGuard } from './core/auth';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/login/login').then((m) => m.LoginPage) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'library' },
      { path: 'library', loadComponent: () => import('./features/library/library').then((m) => m.LibraryPage) },
      { path: 'books/:id', loadComponent: () => import('./features/book-detail/book-detail').then((m) => m.BookDetailPage) },
      {
        path: 'collections/:id',
        loadComponent: () => import('./features/collections/collection-detail').then((m) => m.CollectionDetailPage),
      },
      {
        path: 'collections/:id/reading-order',
        loadComponent: () => import('./features/reading-order/reading-order').then((m) => m.ReadingOrderPage),
      },
      {
        path: 'collections/:id/flowchart',
        loadComponent: () => import('./features/flowchart/flowchart').then((m) => m.FlowchartPage),
      },
      { path: 'settings', loadComponent: () => import('./features/settings/settings').then((m) => m.SettingsPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
