import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Prevent a late asynchronous data update from leaving production users with
 * an empty document. React only recovers render errors through an error
 * boundary, so keep this at the application root.
 */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Munshi.ai render error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="min-h-screen bg-slate-950 px-6 py-16 text-white">
          <section className="mx-auto max-w-lg rounded-2xl border border-amber-400/30 bg-slate-900 p-8 shadow-2xl">
            <p className="text-sm font-semibold uppercase tracking-widest text-amber-300">Munshi.ai</p>
            <h1 className="mt-3 text-2xl font-bold">App ko dobara load karein</h1>
            <p className="mt-3 text-slate-300">
              Data sync ke dauran ek masla aaya hai. Aapka data delete nahi hua.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-lg bg-emerald-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Reload app
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
