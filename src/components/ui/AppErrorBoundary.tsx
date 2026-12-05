import React from 'react';
import { RotateCcw, Home, AlertTriangle } from 'lucide-react';
import { TactileCard } from './TactileCard';
import { TactileButton } from './TactileButton';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * Captura erros inesperados de renderização em qualquer rota do Voe Junto,
 * exibindo uma tela amigável de recuperação em vez de tela branca.
 */
export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: null,
    };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado na tela.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Voe Junto] Erro capturado pelo AppErrorBoundary:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, errorMessage: null });
    window.location.assign('/');
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div role="alert" className="min-h-[100dvh] flex items-center justify-center px-4 py-8">
        <TactileCard className="p-6 sm:p-8 max-w-md w-full flex flex-col items-center text-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-rebel-coral-soft border-[1.5px] border-rebel-coral/40 flex items-center justify-center text-rebel-coral">
            <AlertTriangle size={28} />
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display font-extrabold text-xl text-ink">
              Ops! Um galho quebrou por aqui
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">
              Aconteceu um imprevisto nesta tela, mas sua sala e seu placar continuam salvos.
            </p>
          </div>

          <div className="w-full flex flex-col sm:flex-row gap-2.5 pt-1">
            <TactileButton
              type="button"
              variant="primary"
              className="flex-1"
              onClick={this.handleReload}
            >
              <RotateCcw size={16} />
              Recarregar
            </TactileButton>
            <TactileButton
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={this.handleGoHome}
            >
              <Home size={16} />
              Ir ao início
            </TactileButton>
          </div>
        </TactileCard>
      </div>
    );
  }
}
