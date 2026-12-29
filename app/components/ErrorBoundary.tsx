'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-[400px] flex items-center justify-center p-8">
          <div className="if-panel rounded-2xl text-center max-w-md p-8 shadow-xl">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/12 text-rose-500 mb-4">
              <AlertTriangle className="h-5 w-5" />
            </div>

            <h2 className="text-sm font-semibold text-[color:var(--fg)] mb-2">
              页面出错了
            </h2>

            <p className="text-xs text-[color:var(--fg-muted)] mb-6 leading-relaxed">
              遇到了一点意外，请刷新页面或重试。
            </p>

            {process.env.NODE_ENV === 'development' && this.state.error && (
              <details className="mb-6 text-left">
                <summary className="cursor-pointer text-xs text-[color:var(--fg-muted)]">
                  错误详情
                </summary>
                <pre className="mt-2 p-3 bg-black/5 dark:bg-black/30 rounded-xl text-xs text-rose-500 overflow-auto">
                  {this.state.error.message}
                  {'\n'}
                  {this.state.error.stack}
                </pre>
              </details>
            )}

            <button
              type="button"
              onClick={this.handleReset}
              className="if-btn-primary inline-flex items-center px-5 py-2 text-xs gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              重试
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
