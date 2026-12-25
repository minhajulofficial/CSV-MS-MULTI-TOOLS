import React from 'react';
import { Tags } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/keyword');

export default function ToolKeywordTool() {
  return (
    <StudioToolPage
      toolKey="keywordTool"
      title="Keyword Tool"
      Icon={Tags}
      load={load}
      description="Analyse the keywords of best-selling assets, clean and de-duplicate your keyword lists, strip trademarks and explore the built-in Adobe Stock keyword list."
    />
  );
}
