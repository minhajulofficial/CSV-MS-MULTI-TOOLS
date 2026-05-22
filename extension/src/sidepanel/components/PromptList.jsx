import React from 'react';
import PromptCard from './PromptCard.jsx';

export default function PromptList({ prompts, onDelete }) {
  return (
    <ul className="divide-y divide-zinc-800/80">
      {prompts.map((p) => (
        <li key={p.id}>
          <PromptCard entry={p} onDelete={() => onDelete(p.id)} />
        </li>
      ))}
    </ul>
  );
}
