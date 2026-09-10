import React from 'react';
import { FileText } from 'lucide-react';
import PageLayout from '../components/PageLayout';
import SiteMeta from '../components/SiteMeta';
import { useSiteSettings } from '../contexts/SettingsContext';

export default function Terms() {
  const { settings } = useSiteSettings();
  const legal = settings?.legal || {};
  const supportEmail = legal.contactEmail || settings?.developer?.links?.email || 'minhajulofficial.bd@gmail.com';
  const lastUpdated = legal.lastUpdated || 'May 2026';

  return (
    <PageLayout hideToolNav>
      <SiteMeta title="Usage Terms" description="Terms of service for the CSV Tree metadata workspace." />
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30">
          <FileText size={20} className="text-green-600 dark:text-green-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Terms of Use</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Last updated: {lastUpdated}</p>
        </div>
      </div>

      <Section title="Acceptable use">
        CSV Tree is for generating metadata for assets you have the right to upload. Do not use the service to process
        illegal content, content that infringes copyright you do not own, or content that violates the policies of the
        AI providers (Groq, Google, OpenAI, Mistral, OpenRouter).
      </Section>
      <Section title="Credits and billing">
        Each successful AI generation draws credits from your account balance. Failed generations do not consume credits. Subscription credits
        renew on the same calendar day each month. Cancellations stop renewal but keep your remaining credits until the
        end of the billing period.
      </Section>
      <Section title="Service availability">
        CSV Tree depends on external AI providers and Google Firebase. We do not guarantee 100% uptime, but we try hard
        to avoid downtime. We will refund unused credits if a sustained outage prevents you from using the service.
      </Section>
      <Section title="Output ownership">
        The metadata generated for you belongs to you. Use it however you like. Note that AI providers may have their
        own usage rules — we recommend reading Groq, Google, OpenAI, Mistral and OpenRouter terms.
      </Section>
      <Section title="Account termination">
        We may suspend or terminate accounts that abuse the service, attempt to attack our infrastructure, or violate
        the policies above. You can terminate your account at any time.
      </Section>
      <Section title="Contact">
        Email <a href={`mailto:${supportEmail}`} className="text-green-500 hover:text-green-600">{supportEmail}</a> with any questions.
      </Section>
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
