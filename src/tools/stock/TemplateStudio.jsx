import React from 'react';
import { LayoutGrid } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildTemplate, TEMPLATE_STYLES, TEMPLATE_SIZES } from './templateStudioEngine.js';

export default function TemplateStudio() {
  return (
    <EngineTool
      build={buildTemplate}
      styles={TEMPLATE_STYLES}
      icon={LayoutGrid}
      title="Template Studio"
      subtitle="Year calendar, monthly planner, certificate, quote poster, infographic, timeline, sale flyer and invitation templates"
      accent="from-indigo-500 to-violet-600"
      fileStem="template"
      forceSize={(style) => TEMPLATE_SIZES[style] || null}
      extra={[
        { key: 'headline', type: 'text', label: 'Headline', placeholder: 'Empty = default text', initial: '', maxLength: 40 },
        { key: 'month', label: 'Planner month', options: ['auto', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], initial: 'auto' },
      ]}
    />
  );
}
