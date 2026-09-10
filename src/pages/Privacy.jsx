import React from 'react';
import { Shield } from 'lucide-react';
import PageLayout from '../components/PageLayout';
import SiteMeta from '../components/SiteMeta';
import { useSiteSettings } from '../contexts/SettingsContext';

export default function Privacy() {
  const { settings } = useSiteSettings();
  const legal = settings?.legal || {};
  const supportEmail = legal.contactEmail || settings?.developer?.links?.email || 'minhajulofficial.bd@gmail.com';
  const lastUpdated = legal.lastUpdated || 'May 2026';

  return (
    <PageLayout hideToolNav>
      <SiteMeta title="Privacy Protocol" description="How CSV Tree handles your data, images and account information." />
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30">
          <Shield size={20} className="text-green-600 dark:text-green-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Privacy Policy</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Last updated: {lastUpdated}</p>
        </div>
      </div>

      <div className="prose-policy">
        <Section title="What we collect">
          When you create an account we store your email address, display name, profile photo and the generations you
          choose to save to your history. We do not collect your personal API keys — those stay in your browser
          (localStorage). We use Firebase Authentication for sign-in.
        </Section>
        <Section title="Where your data goes">
          Your account information lives in Google Firebase (Authentication and Firestore). Generated metadata is
          processed by whichever AI provider you select (Groq, Google, OpenAI, Mistral or OpenRouter). We do not resell
          or share your uploads.
        </Section>
        <Section title="What we do not do">
          We do not run analytics that track individual users. We do not sell data. We do not embed third-party
          advertising. We never look at your stored history unless you explicitly request support.
        </Section>
        <Section title="Account deletion">
          You can delete your account at any time by contacting{' '}
          <a href={`mailto:${supportEmail}`} className="text-green-500 hover:text-green-600">{supportEmail}</a>{' '}
          or asking the admin from the app.
          On deletion we remove your user document and history from Firestore within 30 days.
        </Section>
        <Section title="Contact">
          Questions? Email <a href={`mailto:${supportEmail}`} className="text-green-500 hover:text-green-600">{supportEmail}</a>.
        </Section>
      </div>
    </PageLayout>
  );
}

function Section({ title, children }) {
  return (
    <div className="mb-6">
      <h2 className="text-base font-bold mb-1.5 text-gray-900 dark:text-white">{title}</h2>
      <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{children}</p>
    </div>
  );
}
