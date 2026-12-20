import { ExternalLink } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { localModel } from '../lib/engine';
import { openExternal } from '../lib/links';
import { OLLAMA_DOWNLOAD, localStatus, pullModel, type LocalStatus } from '../lib/ollama';

interface Props {
  onReady: (ready: boolean) => void;
}

function gigabytes(bytes: number): string {
  return (bytes / 1e9).toFixed(1);
}

export default function LocalSetup({ onReady }: Props) {
  const model = localModel();
  const [status, setStatus] = useState<LocalStatus | 'checking'>('checking');
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null);
  const [pulling, setPulling] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);

  const check = useCallback(async () => {
    setStatus('checking');
    const next = await localStatus(model);
    setStatus(next);
    onReady(next === 'ready');
  }, [model, onReady]);

  useEffect(() => {
    check();
    return () => abort.current?.abort();
  }, [check]);

  const download = async () => {
    setPulling(true);
    setError('');
    abort.current = new AbortController();
    try {
      for await (const event of pullModel(model, abort.current.signal)) {
        if (event.total && event.completed !== undefined) {
          setProgress({ completed: event.completed, total: event.total });
        }
      }
      setProgress(null);
      await check();
    } catch (problem) {
      if (!abort.current.signal.aborted) setError(problem instanceof Error ? problem.message : 'Download failed');
    } finally {
      setPulling(false);
    }
  };

  if (status === 'checking') return <p className="local-status">Looking for Ollama</p>;

  if (status === 'offline') {
    return (
      <div className="local-setup">
        <ol className="setup-steps">
          <li>
            Install Ollama from{' '}
            <button type="button" className="text-link" onClick={() => openExternal(OLLAMA_DOWNLOAD)}>
              ollama.com/download
              <ExternalLink size={14} strokeWidth={1.5} />
            </button>
          </li>
          <li>Open it once so it runs in the background</li>
        </ol>
        <button type="button" className="button-secondary" onClick={check}>
          Check again
        </button>
      </div>
    );
  }

  if (status === 'missing') {
    const percent = progress ? Math.floor((progress.completed / progress.total) * 100) : 0;
    return (
      <div className="local-setup">
        <p className="local-status">
          Ollama is running. Settle needs the <span className="mono">{model}</span> model, a one-time download of a few
          gigabytes.
        </p>
        {pulling ? (
          <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-track">
              <div className="progress-fill" style={{ transform: `scaleX(${percent / 100})` }} />
            </div>
            <span className="progress-label mono">
              {progress ? `${gigabytes(progress.completed)} of ${gigabytes(progress.total)} GB` : 'Starting'}
            </span>
          </div>
        ) : (
          <button type="button" className="button-primary" onClick={download}>
            Download model
          </button>
        )}
        {error && <p className="form-error">{error}</p>}
      </div>
    );
  }

  return (
    <p className="local-status">
      <span className="mono">{model}</span> is ready on this computer
    </p>
  );
}
