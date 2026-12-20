import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { PROVIDER } from '../lib/ai';
import type { EngineKind } from '../lib/engine';
import { openExternal } from '../lib/links';
import LocalSetup from './LocalSetup';
import ZhipuKeyForm from './ZhipuKeyForm';

interface Props {
  onDone: (kind: EngineKind, apiKey?: string) => void;
}

export default function SetupScreen({ onDone }: Props) {
  const [step, setStep] = useState<'choose' | EngineKind>('choose');
  const [ready, setReady] = useState(false);

  return (
    <div className="setup">
      <div className="setup-card">
        <span className="wordmark">Settle</span>

        {step === 'choose' && (
          <>
            <h1 className="setup-title">Where should answers be written?</h1>
            <p className="setup-text">Search always runs on this computer. Pick what writes the answer.</p>
            <div className="choices">
              <button type="button" className="choice" onClick={() => setStep('local')}>
                <span className="choice-title">On this computer</span>
                <span className="choice-text">
                  Private, free and works without internet. Uses Ollama and your graphics card.
                </span>
              </button>
              <button type="button" className="choice" onClick={() => setStep('zhipu')}>
                <span className="choice-title">Zhipu online</span>
                <span className="choice-text">Nothing to install. Needs internet and a free Zhipu key.</span>
              </button>
            </div>
          </>
        )}

        {step !== 'choose' && (
          <button type="button" className="back-link" onClick={() => setStep('choose')}>
            <ArrowLeft size={16} strokeWidth={1.5} />
            Back
          </button>
        )}

        {step === 'local' && (
          <>
            <h1 className="setup-title">Run Settle on this computer</h1>
            <LocalSetup onReady={setReady} />
            <button
              type="button"
              className="button-primary setup-continue"
              disabled={!ready}
              onClick={() => onDone('local')}
            >
              Continue
            </button>
          </>
        )}

        {step === 'zhipu' && (
          <>
            <h1 className="setup-title">Connect a free Zhipu key</h1>
            <ol className="setup-steps">
              <li>
                Create an account on{' '}
                <button type="button" className="text-link" onClick={() => openExternal(PROVIDER.signupUrl)}>
                  open.bigmodel.cn
                  <ExternalLink size={14} strokeWidth={1.5} />
                </button>
              </li>
              <li>Open API Keys and create a new key</li>
              <li>Paste it below. It stays on this computer</li>
            </ol>
            <ZhipuKeyForm onSaved={(key) => onDone('zhipu', key)} submitLabel="Continue" />
          </>
        )}
      </div>
    </div>
  );
}
