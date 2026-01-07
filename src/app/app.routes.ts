import { Routes } from '@angular/router';
import { HomeComponent } from './home/home';

export const routes: Routes = [
  {
    path: '',
    component: HomeComponent
  },
  {
    path: 'drhp',
    loadComponent: () => import('./drhp/drhp.component').then(m => m.DrhpComponent),
    loadChildren: () => import('./drhp/drhp.routes').then(m => m.routes)
  },
  {
    path: 'fund',
    loadComponent: () => import('./fund/fund.component').then(m => m.FundComponent),
    loadChildren: () => import('./fund/fund.routes').then(m => m.routes)
  }
];
