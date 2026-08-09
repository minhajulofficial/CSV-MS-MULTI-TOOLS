import { AlertTriangle, ExternalLink } from 'lucide-react';
import ReportBanner from './ReportBanner';

// Renders a structured query error from usageService.listUsageLogs.
// When Firestore rejects the query because a composite index is
// missing, the error message embeds a one-click "create index" console
// URL — we extract it and surface it as a link so the admin/user can
// fix the root cause instead of staring at an empty report.
export default function QueryErrorBanner({ error }) {
  if (!error) return null;
  return (
    <ReportBanner tone="error" icon={<AlertTriangle size={14} />}>
      {error.message}
      {error.indexUrl && (
        <>
          {' — '}
          <a
            href={error.indexUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 underline font-bold"
          >
            Create the missing index
            <ExternalLink size={10} />
          </a>
        </>
      )}
    </ReportBanner>
  );
}
