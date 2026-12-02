import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './style.css';

class AppErrorBoundary extends React.Component<
  React.PropsWithChildren,
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('LIFEVERSE React render failed:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="boot-error">
        <strong>LIFEVERSE gagal dimuat</strong>
        <span>{this.state.error.message}</span>
        <button type="button" onClick={() => window.location.reload()}>
          Muat ulang
        </button>
      </main>
    );
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
);
