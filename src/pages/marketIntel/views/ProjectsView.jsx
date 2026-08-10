// Microstock Intelligence - Projects view (Phase 8).
// Lightweight project workspace: create/rename/notes/delete, items stored
// inline on the project doc (no composite indexes needed).
import React, { useEffect, useState } from 'react';
import { FolderPlus, Pencil, Trash2, Check, X } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { subscribeProjects, createProject, updateProject, deleteProject } from '../../../services/marketIntelService';
import { IntelCard, EmptyState, LoadingBlock, NoteBanner } from '../IntelUi';

export default function ProjectsView() {
  const { currentUser } = useAuth();
  const toast = useToast();
  const [projects, setProjects] = useState(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [editId, setEditId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!currentUser?.uid) {
      setProjects([]);
      return undefined;
    }
    return subscribeProjects(currentUser.uid, (snap) => {
      setProjects(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, [currentUser?.uid]);

  async function create() {
    if (!currentUser || !name.trim() || busy) return;
    setBusy(true);
    try {
      await createProject(currentUser.uid, { name: name.trim(), description: desc.trim() });
      setName('');
      setDesc('');
      toast.success('Project created.');
    } catch {
      toast.error('Create failed.');
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(id) {
    if (!currentUser || busy) return;
    setBusy(true);
    try {
      await updateProject(currentUser.uid, id, { name: editName.trim(), notes: editNotes.trim() });
      setEditId(null);
      toast.success('Project updated.');
    } catch {
      toast.error('Update failed.');
    } finally {
      setBusy(false);
    }
  }

  if (projects === null) return <LoadingBlock label="Loading projects…" />;

  if (!currentUser) {
    return <EmptyState title="Sign in to manage projects" note="Projects are stored in your own Firestore sub-collection." />;
  }

  return (
    <div className="space-y-4">
      <NoteBanner tone="blue">
        Projects are a working folder structure stored in <b>your own</b> sub-collection (users/{currentUser.uid}/research_projects).
        Items are kept inline so no composite indexes are required.
      </NoteBanner>

      <IntelCard title="New project">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name, e.g. Q3 AI-themed series"
            className="flex-1 text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:border-green-400 outline-none"
          />
          <input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Short description (optional)"
            className="flex-1 text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:border-green-400 outline-none"
          />
          <button
            disabled={busy || !name.trim()}
            onClick={create}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-xs font-bold transition-colors"
          >
            <FolderPlus size={13} /> Create
          </button>
        </div>
      </IntelCard>

      <IntelCard title="Projects" subtitle={projects.length + ' total'}>
        {projects.length ? (
          <div className="space-y-2.5">
            {projects.map((p) =>
              editId === p.id ? (
                <div key={p.id} className="rounded-xl border border-green-300 dark:border-green-800 bg-green-50/40 dark:bg-green-900/10 p-3 space-y-2">
                  <input value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full text-xs font-bold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200" />
                  <textarea value={editNotes} onChange={(e) => setEditNotes(e.target.value)} rows={2} placeholder="Notes" className="w-full text-xs px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200" />
                  <div className="flex gap-2">
                    <button onClick={() => saveEdit(p.id)} disabled={busy} className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-green-500 text-white text-[11px] font-bold hover:bg-green-600">
                      <Check size={12} /> Save
                    </button>
                    <button onClick={() => setEditId(null)} disabled={busy} className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-gray-200 text-gray-500 text-[11px] font-bold hover:bg-gray-50 dark:hover:bg-gray-800">
                      <X size={12} /> Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div key={p.id} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[12px] font-extrabold">{p.name}</div>
                      {p.description && <p className="text-[10px] text-gray-500 mt-0.5">{p.description}</p>}
                      {p.notes && <p className="text-[10px] text-gray-400 mt-1">Notes: {p.notes}</p>}
                      <p className="text-[9px] text-gray-400 mt-1.5">
                        {(p.items || []).length} item(s) tracked inline
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          setEditId(p.id);
                          setEditName(p.name);
                          setEditNotes(p.notes || '');
                        }}
                        title="Edit"
                        className="p-1.5 rounded text-gray-400 hover:text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        onClick={async () => {
                          if (window.confirm('Delete project "' + p.name + '"?')) {
                            try {
                              await deleteProject(currentUser.uid, p.id);
                              toast.success('Project deleted.');
                            } catch {
                              toast.error('Delete failed.');
                            }
                          }
                        }}
                        title="Delete"
                        className="p-1.5 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ),
            )}
          </div>
        ) : (
          <EmptyState title="No projects yet" note="Create a project to group a content series across your research." />
        )}
      </IntelCard>
    </div>
  );
}