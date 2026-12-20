const SUGGESTIONS = [
  'How do I extend my residence permit in Nanning?',
  'What does the CSC scholarship cover each month?',
  'Which documents do I need to open a bank account?',
  'Do I have to register when I move to a new address?',
];

import { ReactNode } from 'react';

interface Props {
  onPick: (question: string) => void;
  children: ReactNode;
}

export default function EmptyState({ onPick, children }: Props) {
  return (
    <div className="empty">
      <h1 className="empty-title">Ask about life as a student in China</h1>
      <p className="empty-sub">Visas, residence permits, scholarships, banking and campus life</p>
      <div className="empty-composer">{children}</div>
      <div className="suggestions">
        {SUGGESTIONS.map((question) => (
          <button key={question} type="button" className="suggestion" onClick={() => onPick(question)}>
            {question}
          </button>
        ))}
      </div>
    </div>
  );
}
