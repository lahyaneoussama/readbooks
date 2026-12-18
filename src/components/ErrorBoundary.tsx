import { Component, type ErrorInfo, type ReactNode } from 'react';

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
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF8F4] px-6 text-[#1E1B18]">
          <div className="max-w-md w-full bg-white border border-[#E6E0D4] rounded-2xl p-8 text-center">
            <h2 className="font-display text-2xl font-semibold mb-2">Something interrupted reading</h2>
            <p className="text-sm text-[#6E675F] mb-6 leading-relaxed">
              We hit a temporary issue loading this view. Your saved library and notes remain safe.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Reload R-Books
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
