import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let msg = 'Something went wrong while loading FORGE.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed?.error) {
        if (parsed.error.includes('Missing or insufficient permissions')) {
          msg = `Access denied for ${parsed.operationType || 'request'}${parsed.path ? ` (${parsed.path})` : ''}. Please sign in with an authorized account.`;
        } else {
          msg = parsed.error;
        }
      }
    } catch {
      if (error.message) msg = error.message;
    }
    return { hasError: true, message: msg };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('FORGE ErrorBoundary:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#09090B] text-zinc-100 p-6">
        <div className="max-w-md w-full bg-[#141416] border border-white/[0.08] rounded-3xl p-7 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-red-400/15 border border-red-400/30 grid place-items-center text-red-300">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="font-display text-3xl mt-4 tracking-wide">ACCESS ISSUE</h1>
          <p className="text-sm text-zinc-400 mt-2 leading-relaxed">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-6 w-full py-3 rounded-xl bg-[#C6FF3E] text-black font-extrabold text-sm hover:bg-[#D4FF6B] flex items-center justify-center gap-2 transition"
          >
            <RotateCcw className="w-4 h-4" /> Try Again
          </button>
        </div>
      </div>
    );
  }
}
