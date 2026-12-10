import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: Readonly<ErrorBoundaryProps>;
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'אירעה שגיאה לא צפויה',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen bg-brand-cream flex items-center justify-center p-6 text-right font-sans"
          dir="rtl"
        >
          <div className="bg-white max-w-md w-full rounded-2xl border border-brand-sand shadow-xl p-6 flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center">
              <AlertTriangle size={28} />
            </div>
            <h1 className="font-serif text-xl font-bold text-brand-olive">אופס, משהו השתבש בטעימלי</h1>
            <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed">
              הנתונים שלכם שמורים במכשיר ולא נמחקו. לחצו על רענון כדי להמשיך מהנקודה שבה הפסקתם.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full py-3 bg-brand-sage text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-soft hover:bg-brand-sage/90 transition-all"
            >
              <RotateCcw size={16} />
              רענון האפליקציה
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
