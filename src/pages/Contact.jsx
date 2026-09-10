import React, { useState } from 'react';
import { Mail, MessageSquare, Send, Loader2 } from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import PageLayout from '../components/PageLayout';
import { db } from '../firebase/config';
import SiteMeta from '../components/SiteMeta';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';

export default function Contact() {
  const toast = useToast();
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const supportEmail = settings?.legal?.contactEmail || settings?.developer?.links?.email || 'minhajulofficial.bd@gmail.com';
  const [name, setName] = useState(currentUser?.displayName || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name || !email || !body) {
      toast.error('Please fill in your name, email and message.');
      return;
    }
    setSending(true);
    try {
      await addDoc(collection(db, 'contact_messages'), {
        name,
        email,
        subject: subject || '(no subject)',
        body,
        uid: currentUser?.uid || null,
        createdAt: serverTimestamp(),
        status: 'open',
      });
      toast.success('Message sent. We will get back to you within 24h.');
      setSubject('');
      setBody('');
    } catch (err) {
      toast.error(`Could not send message. Try again or email ${supportEmail}.`);
    }
    setSending(false);
  }

  return (
    <PageLayout hideToolNav maxWidth="max-w-2xl">
      <SiteMeta title="Contact" description="Reach out to the CSV Tree team for support, partnerships or feedback." />
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30">
          <MessageSquare size={20} className="text-green-600 dark:text-green-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Talk to us</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Bug reports, feature requests, billing — all welcome.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <Field label="Your name">
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} required
              className="input" />
          </Field>
          <Field label="Email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
              className="input" />
          </Field>
        </div>
        <Field label="Subject">
          <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What is this about?"
            className="input" />
        </Field>
        <Field label="Message">
          <textarea value={body} onChange={(e) => setBody(e.target.value)} required rows={6}
            className="input resize-none" />
        </Field>
        <button type="submit" disabled={sending}
          className="w-full py-3 rounded-xl bg-green-500 hover:bg-green-600 text-white font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-40 transition-all">
          {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          {sending ? 'Sending…' : 'Send Message'}
        </button>
      </form>

      <div className="mt-8 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-5">
        <p className="text-sm font-bold mb-1 flex items-center gap-1.5"><Mail size={14} className="text-green-500" /> Direct email</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Or write to <a className="text-green-500 hover:text-green-600" href={`mailto:${supportEmail}`}>{supportEmail}</a>.
          We typically reply within a few hours.
        </p>
      </div>

      <style>{`
        .input { width: 100%; padding: 0.75rem 0.875rem; border-radius: 0.75rem; font-size: 0.875rem;
                 background: rgb(249 250 251); border: 1px solid rgb(229 231 235); outline: none;
                 transition: border-color 0.2s; }
        .dark .input { background: rgb(31 41 55); border-color: rgb(55 65 81); color: white; }
        .input:focus { border-color: rgb(34 197 94); }
      `}</style>
    </PageLayout>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-1.5">{label}</label>
      {children}
    </div>
  );
}
