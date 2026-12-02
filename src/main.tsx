import React from 'react';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    registerSW({immediate: true});
  } catch {
    // Ignore SW registration issues in restricted mobile browsers
  }
}

class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  {errorMessage: string | null}
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {errorMessage: null};
  }

  static getDerivedStateFromError(error: Error) {
    return {errorMessage: error?.message || 'Erreur inattendue lors du chargement 3D.'};
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-[#061826] text-slate-100 p-6">
          <div className="max-w-md rounded-2xl border border-amber-400/40 bg-[#092136] p-6 space-y-3 text-center">
            <h1 className="font-display text-xl font-bold text-amber-300">
              TÒTINAV 6.6.6 — Compatibilité Navigateur
            </h1>
            <p className="text-sm text-slate-200">
              Impossible de démarrer le rendu 3D sur cet appareil ({this.state.errorMessage}).
            </p>
            <p className="text-xs text-slate-400">
              Essayez d’ouvrir le jeu dans Chrome ou Safari récent avec WebGL activé.
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
