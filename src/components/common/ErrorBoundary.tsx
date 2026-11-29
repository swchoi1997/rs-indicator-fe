import { Component, type ReactNode, type ErrorInfo } from 'react';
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
  public override state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public override render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex flex-col items-center justify-center p-8 m-4 rounded-panel bg-surface border border-hairline shadow-none text-center max-w-md mx-auto">
          <AlertTriangle className="w-8 h-8 text-ink mb-3 stroke-[1.5]" />
          <h3 className="text-base font-medium text-ink mb-1">
            화면을 불러오는 중 오류가 발생했습니다
          </h3>
          <p className="text-xs text-muted mb-5 font-mono max-w-xs break-words">
            {this.state.error?.message || '예기치 않은 문제가 발생했습니다. 페이지를 새로고침해 주세요.'}
          </p>
          <button
            onClick={this.handleReset}
            className="flex items-center gap-1.5 rounded-pill bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 h-9 px-5 text-xs font-mono font-medium transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>새로고침</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
