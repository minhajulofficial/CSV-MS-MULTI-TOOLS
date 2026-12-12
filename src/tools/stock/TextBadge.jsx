import React from 'react';
import { BadgeCheck } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildBadges, BADGE_SHAPES } from './badgeEngine.js';

// v2: rebuilt on the SVG badge engine — 8 badge shapes, sale/label word
// sets and 6- or 9-badge sheets (a steady microstock seller).
export default function TextBadge() {
  return (
    <EngineTool
      build={buildBadges}
      styles={BADGE_SHAPES}
      icon={BadgeCheck}
      title="Text Badge"
      subtitle="Sale badges, seals, ribbons and labels — single badge or 6/9-badge sets, editable text"
      accent="from-rose-500 to-orange-500"
      fileStem="badges"
      transparentOption
      extra={[
        { key: 'look', label: 'Look', options: ['colour', 'vintage mono', 'red labels'], initial: 'colour' },
        { key: 'layout', label: 'Layout', options: ['single', 'set of 6', 'set of 9'], initial: 'set of 6' },
        { key: 'shadow', label: 'Drop shadow', options: ['on', 'off'], initial: 'on' },
        { key: 'text', type: 'text', label: 'Text (single badge)', placeholder: 'Empty = random sale words', initial: '', maxLength: 28 },
      ]}
    />
  );
}
