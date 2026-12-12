import React from 'react';
import { MessageCircle } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildBubbles, BUBBLE_SHAPES } from './bubbleEngine.js';

// v2: rebuilt on the SVG bubble engine — speech, thought, shout, chat,
// paper-cut and round bubbles; single or 6/9-bubble sets with live text.
export default function PaperSpeechBubble() {
  return (
    <EngineTool
      build={buildBubbles}
      styles={BUBBLE_SHAPES}
      icon={MessageCircle}
      title="Speech Bubble"
      subtitle="Crumpled-paper or comic speech, thought, shout and chat bubbles — single or 6/9 sets"
      accent="from-pink-500 to-violet-600"
      fileStem="speech_bubbles"
      transparentOption
      extra={[
        { key: 'look', label: 'Look', options: ['crumpled paper', 'comic'], initial: 'crumpled paper' },
        { key: 'layout', label: 'Layout', options: ['single', 'set of 6', 'set of 9'], initial: 'set of 6' },
        { key: 'text', type: 'text', label: 'Text (single bubble)', placeholder: 'Empty = random words', initial: '', maxLength: 16 },
      ]}
    />
  );
}
