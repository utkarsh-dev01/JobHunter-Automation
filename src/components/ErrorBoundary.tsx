import React from 'react';
import { Icon } from './Icon';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed.error && parsed.operationType) {
          friendlyMessage = `${parsed.error} (${parsed.operationType} on ${parsed.path ?? 'workspace'})`;
        }
      } catch {
        // plain error message
      }

      return (
        <div className="min-h-screen bg-navy-ground text-on-surface flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-card-surface border border-error/50 rounded-md p-6 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded bg-error-container text-on-error-container flex items-center justify-center shrink-0">
                <Icon name="error" className="text-[22px]" />
              </div>
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">
                  Workspace Sync Interrupted
                </h1>
                <p className="font-body text-body-sm text-on-surface-variant">
                  A Firestore or runtime error occurred while loading your data.
                </p>
              </div>
            </div>
            <p className="font-mono text-mono-sm text-on-error-container bg-error-container/40 border border-error/30 rounded p-3 break-words">
              {friendlyMessage}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
              >
                Reload Workspace
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
