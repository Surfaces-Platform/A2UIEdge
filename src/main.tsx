import { Component, StrictMode, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MessageProcessor, type A2uiClientAction, type A2uiMessage, type SurfaceModel } from '@a2ui/web_core/v0_9';
import { A2uiSurface, basicCatalog, type ReactComponentImplementation } from '@a2ui/react/v0_9';
import { restaurantSurfaceId } from '../shared/a2uiCompiler';
import type { RestaurantUiIntent } from '../shared/restaurantIntent';
import './styles.css';

type GenerateUiResponse = {
  intent: RestaurantUiIntent;
  a2uiMessages: Record<string, unknown>[];
  metrics: {
    latencyMs: number;
    model: string;
  };
};

type Status = 'idle' | 'loading' | 'success' | 'error';

function App() {
  const [prompt, setPrompt] = useState('Book a table for 2 tomorrow at 7 near Italian food.');
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<GenerateUiResponse | null>(null);
  const [surface, setSurface] = useState<SurfaceModel<ReactComponentImplementation> | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [actionLog, setActionLog] = useState<A2uiClientAction[]>([]);

  const processor = useMemo(
    () =>
      new MessageProcessor([basicCatalog], (action) => {
        setActionLog((existing) => [action, ...existing].slice(0, 8));
      }),
    [],
  );

  useEffect(() => {
    const created = processor.onSurfaceCreated((nextSurface) => {
      if (nextSurface.id === restaurantSurfaceId) {
        setSurface(nextSurface);
      }
    });
    const deleted = processor.onSurfaceDeleted((id) => {
      if (id === restaurantSurfaceId) {
        setSurface(null);
      }
    });

    return () => {
      created.unsubscribe();
      deleted.unsubscribe();
    };
  }, [processor]);

  async function generateUi() {
    setStatus('loading');
    setError(null);
    setRenderError(null);
    setSurface(null);
    setResponse(null);

    try {
      const apiResponse = await fetch('/api/generate-ui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const payload = await apiResponse.json();

      if (!apiResponse.ok) {
        throw new Error(payload.error ?? 'The local generator returned an error.');
      }

      const generated = payload as GenerateUiResponse;
      processor.processMessages([
        { version: 'v0.9', deleteSurface: { surfaceId: restaurantSurfaceId } },
        ...generated.a2uiMessages,
      ] as unknown as A2uiMessage[]);
      setResponse(generated);
      setStatus('success');
    } catch (caught) {
      setError((caught as Error).message);
      setStatus('error');
    }
  }

  const schemaState = response ? 'valid intent' : status === 'error' ? 'failed' : 'waiting';
  const renderState = renderError ? 'render failed' : surface ? 'surface ready' : status === 'loading' ? 'rendering' : 'waiting';

  return (
    <main className="app-shell">
      <section className="workspace">
        <div className="composer">
          <label htmlFor="prompt">Restaurant request</label>
          <textarea
            id="prompt"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            rows={4}
          />
          <div className="toolbar">
            <button type="button" onClick={generateUi} disabled={status === 'loading'}>
              {status === 'loading' ? 'Generating...' : 'Generate'}
            </button>
            <span>{response ? `${response.metrics.latencyMs} ms` : 'Local LM Studio'}</span>
          </div>
          {error && <p className="error-text">{error}</p>}
        </div>

        <div className="render-area">
          <div className="surface-frame">
            {surface ? (
              <RenderBoundary resetKey={response?.metrics.latencyMs ?? 0} onError={(message) => setRenderError(message)}>
                <A2uiSurface surface={surface} />
              </RenderBoundary>
            ) : (
              <div className="empty-state">
                <strong>A2UI surface</strong>
                <span>Generate a restaurant booking UI from the local Gemma model.</span>
              </div>
            )}
          </div>

          <section className="action-log" aria-label="Action log">
            <div className="panel-heading">
              <h2>Action Log</h2>
              <span>{actionLog.length} events</span>
            </div>
            {actionLog.length === 0 ? (
              <p className="muted">Click a generated action to capture an A2UI client event.</p>
            ) : (
              <ul>
                {actionLog.map((action) => (
                  <li key={`${action.timestamp}-${action.sourceComponentId}`}>
                    <strong>{action.name}</strong>
                    <code>{action.sourceComponentId}</code>
                    <small>{new Date(action.timestamp).toLocaleTimeString()}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </section>

      <aside className="diagnostics">
        <div className="panel-heading">
          <h2>Diagnostics</h2>
          <span>{status}</span>
        </div>
        <dl>
          <div>
            <dt>Model</dt>
            <dd>{response?.metrics.model ?? 'google/gemma-4-e4b'}</dd>
          </div>
          <div>
            <dt>Schema</dt>
            <dd>{schemaState}</dd>
          </div>
          <div>
            <dt>Render</dt>
            <dd>{renderState}</dd>
          </div>
        </dl>
        <details open>
          <summary>Intent JSON</summary>
          <pre>{JSON.stringify(response?.intent ?? null, null, 2)}</pre>
        </details>
        <details>
          <summary>A2UI messages</summary>
          <pre>{JSON.stringify(response?.a2uiMessages ?? [], null, 2)}</pre>
        </details>
      </aside>
    </main>
  );
}

class RenderBoundary extends Component<
  { children: ReactNode; onError: (message: string) => void; resetKey: number },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error.message);
  }

  componentDidUpdate(previousProps: { resetKey: number }) {
    if (previousProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return <p className="error-text">A2UI render failed: {this.state.error.message}</p>;
    }

    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
