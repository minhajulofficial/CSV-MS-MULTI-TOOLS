// Microstock Intelligence - Saved Ideas view (Phase 8).
// Lists saved content ideas in real time from the user's saved_ideas
// sub-collection. Ideas are stored as user-owned docs; we never make
// marketplace claims about them.
import React, { useEffect, useState } from 'react';
import { Trash2, Lightbulb } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { subscribeSavedIdeas, deleteSavedIdea } from '../../../services/marketIntelService';
import { IntelCard, ProvenanceTag, EmptyState, LoadingBlock } from '../IntelUi';

export default function SavedIdeasView() {
  const { currentUser } = useAuth();
  const toast = useToast();
  const [ideas, setIdeas] = useState(null);
  const [saving, setSaving] = useState(null);

  useEffect(() => {
    if (!currentUser?.uid) {
      setIdeas([]);
      return undefined;
    }
    const unsub = subscribeSavedIdeas(currentUser.uid, (snap) => {
      setIdeas(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return unsub;
  }, [currentUser?.uid]);

  async function remove(id) {
    if (!currentUser || saving) return;
    setSaving(id);
    try {
      await deleteSavedIdea(currentUser.uid, id);
      toast.success('Idea deleted.');
    } catch {
      toast.error('Delete failed.');
    } finally {
      setSaving(null);
    }
  }

  if (ideas === null) return <LoadingBlock label="Loading saved ideas…" />;

  if (!currentUser) {
    return <EmptyState title="Sign in to see saved ideas" note="Saved ideas live in your own Firestore sub-collection." />;
  }

  return (
    <div className="space-y-4">
      <IntelCard title="Saved ideas" subtitle={ideas.length + ' saved'} action={<ProvenanceTag source="user_data" />}>
        {ideas.length ? (
          <div className="grid md:grid-cols-2 gap-3">
            {ideas.map((doc) => {
              const idea = doc.idea || {};
              return (
                <div key={doc.id} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-extrabold">{idea.title || 'Untitled idea'}</span>
                    <button
                      onClick={() => remove(doc.id)}
                      disabled={saving === doc.id}
                      className="p-1 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  {idea.angle && <p className="text-[10px] text-gray-500 mt-1">{idea.angle}</p>}
                  {idea.nicheName && <p className="text-[9px] text-gray-400 mt-1">Niche: {idea.nicheName}</p>}
                  <div className="flex flex-wrap gap-1 mt-2">
                    {(idea.keywords || []).map((k) => (
                      <span key={k} className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">
                        {k}
                      </span>
                    ))}
                  </div>
                  <p className="text-[9px] text-gray-400 mt-2">
                    Saved {doc.createdAt ? new Date(doc.createdAt.seconds ? doc.createdAt.seconds * 1000 : doc.createdAt).toLocaleDateString() : 'recently'}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState icon={<Lightbulb size={20} />} title="No saved ideas yet" note="Use the bookmark action in Content Ideas to save concepts here." />
        )}
      </IntelCard>
    </div>
  );
}