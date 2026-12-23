import { Component, type ErrorInfo, type ReactNode } from 'react';
import { uiText } from '../config/uiText';

/** Last line of defence: visitors see a gentle message, never a stack trace. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="scene message-scene">
        <div className="message-card" role="alert">
          <h1>{uiText.error.title}</h1>
          <p>{uiText.error.crash}</p>
          <button type="button" className="button button-primary" onClick={() => window.location.reload()}>
            {uiText.error.reload}
          </button>
        </div>
      </main>
    );
  }
}
