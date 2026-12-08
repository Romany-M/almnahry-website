import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import AdminApp from './admin/AdminApp.tsx';
import { SiteDataProvider } from './lib/SiteDataContext.tsx';
import './index.css';

const isAdmin = window.location.pathname.replace(/\/+$/, '').startsWith('/admin');

createRoot(document.getElementById('root')!).render(
  isAdmin ? (
    <AdminApp />
  ) : (
    <SiteDataProvider>
      <App />
    </SiteDataProvider>
  ),
);
