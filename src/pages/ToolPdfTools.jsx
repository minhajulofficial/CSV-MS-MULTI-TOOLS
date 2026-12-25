import React from 'react';
import { FileText } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/pdf');

export default function ToolPdfTools() {
  return (
    <StudioToolPage
      toolKey="pdfTools"
      title="PDF Tools"
      Icon={FileText}
      load={load}
      description="Merge, split, extract, delete, reorder, rotate and duplicate pages, convert images to PDF and PDF to JPG/PNG, add watermarks and page numbers, compress and edit metadata — offline in your browser."
    />
  );
}
