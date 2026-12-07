import { Routes } from '@angular/router';
import { EditView } from './views/edit';
import { LibraryView } from './views/library';
import { NextView } from './views/next';
import { ProblemsView } from './views/problems';

export const routes: Routes = [
  { path: '', component: LibraryView, title: 'Video Saver' },
  { path: 'next', component: NextView, title: 'Watch next · Video Saver' },
  { path: 'problems', component: ProblemsView, title: 'Needs a decision · Video Saver' },
  { path: 'new', component: EditView, title: 'Save a video · Video Saver' },
  { path: 'videos/:id', component: EditView, title: 'Video · Video Saver' },
  { path: '**', redirectTo: '' },
];
