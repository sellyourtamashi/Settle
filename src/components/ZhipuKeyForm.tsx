import { FormEvent, useState } from 'react';
import { AiError, verifyKey } from '../lib/ai';
import { saveApiKey } from '../lib/secrets';

interface Props {
  onSaved: (key: string) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

export default function ZhipuKeyForm({ onSaved, onCancel, submitLabel = 'Save key' }: Props) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = draft.trim();
    if (!value) return;
    setSaving(true);
    setError('');
    try {
      await verifyKey(value);
      await saveApiKey(value);
      onSaved(value);
    } catch (problem) {
      setError(problem instanceof AiError ? problem.message : 'Could not check the key. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="setting-form" onSubmit={submit}>
      <input
        className="field-input"
        type="password"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Paste your Zhipu API key"
        autoFocus
        spellCheck={false}
      />
      {error && <p className="form-error">{error}</p>}
      <div className="setting-actions">
        {onCancel && (
          <button type="button" className="button-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="button-primary" disabled={!draft.trim() || saving}>
          {saving ? 'Checking…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
