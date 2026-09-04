/* eslint-disable no-unused-vars */
import { doc, getDoc, setDoc, updateDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';

const FLOWAI_DOC = doc(db, 'settings', 'flowai');

export const DEFAULT_FLOWAI = {
  enabled: true,
  accessLevel: 'free',
  subscriptions: [
    {
      id: 'google-ai-pro-12',
      title: 'Google AI Pro — 12 Months',
      months: 12,
      price: 1990,
      currency: 'BDT',
      priceUsd: 18,
      features: ['Gemini 2.5 Pro unlimited', '2 TB Google One storage', 'NotebookLM Pro', 'Priority support'],
      description: 'Official Google AI Pro subscription for 12 months. Instant delivery via email.',
      videoUrl: '',
      enabled: true,
      featured: true,
      order: 1,
    },
    {
      id: 'google-ai-pro-18',
      title: 'Google AI Pro — 18 Months',
      months: 18,
      price: 2790,
      currency: 'BDT',
      priceUsd: 25,
      features: ['Gemini 2.5 Pro unlimited', '2 TB Google One storage', 'NotebookLM Pro', 'Priority support', 'Extra 6 months bonus'],
      description: 'Best value — 18 months Google AI Pro with bonus period.',
      videoUrl: '',
      enabled: true,
      featured: false,
      order: 2,
    },
  ],
  extensions: [
    {
      id: 'flow-ext-automation',
      name: 'Flow Automation Extension',
      description: 'Automate your stock workflow with one click.',
      features: ['Batch upload', 'Auto-tagging', 'One-click publish'],
      howToUse: 'Install from Chrome Web Store, login with your CSVTree account, and enable Flow AI Pro.',
      videoUrl: '',
      downloadUrl: '',
      iconUrl: '',
      enabled: true,
      order: 1,
    },
  ],
  externalTools: [
    {
      id: 'flow-tool-1',
      name: 'Flow External Tool',
      url: 'https://example.com',
      description: 'External AI tool linked for Flow users.',
      features: ['External API', 'Fast processing'],
      howToUse: 'Click the link to open the external tool.',
      videoUrl: '',
      iconUrl: '',
      enabled: true,
      order: 1,
    },
  ],
  checkoutConfig: {
    currency: 'BDT',
    instructions: 'Send money via bKash/Nagad and submit your transaction ID. Admin will verify within 2 hours.',
    methods: {
      bkash: { enabled: true, number: '01537373511', label: 'bKash' },
      nagad: { enabled: true, number: '01537373511', label: 'Nagad' },
    },
  },
};

export async function getFlowAiConfig() {
  try {
    const snap = await getDoc(FLOWAI_DOC);
    if (!snap.exists()) return DEFAULT_FLOWAI;
    const data = snap.data();
    return {
      ...DEFAULT_FLOWAI,
      ...data,
      subscriptions: Array.isArray(data.subscriptions) ? data.subscriptions : DEFAULT_FLOWAI.subscriptions,
      extensions: Array.isArray(data.extensions) ? data.extensions : DEFAULT_FLOWAI.extensions,
      externalTools: Array.isArray(data.externalTools) ? data.externalTools : DEFAULT_FLOWAI.externalTools,
      checkoutConfig: { ...DEFAULT_FLOWAI.checkoutConfig, ...(data.checkoutConfig || {}), methods: { ...DEFAULT_FLOWAI.checkoutConfig.methods, ...(data.checkoutConfig?.methods || {}) } },
    };
  } catch {
    return DEFAULT_FLOWAI;
  }
}

export function subscribeFlowAiConfig(callback) {
  return onSnapshot(FLOWAI_DOC, (snap) => {
    if (!snap.exists()) callback(DEFAULT_FLOWAI);
    else {
      const data = snap.data();
      callback({
        ...DEFAULT_FLOWAI,
        ...data,
        subscriptions: Array.isArray(data.subscriptions) ? data.subscriptions : DEFAULT_FLOWAI.subscriptions,
        extensions: Array.isArray(data.extensions) ? data.extensions : DEFAULT_FLOWAI.extensions,
        externalTools: Array.isArray(data.externalTools) ? data.externalTools : DEFAULT_FLOWAI.externalTools,
      });
    }
  });
}

export async function saveFlowAiConfig(patch) {
  const current = await getFlowAiConfig();
  const next = { ...current, ...patch };
  await setDoc(FLOWAI_DOC, next, { merge: true });
  return next;
}

export async function saveFlowAiSubscriptions(subscriptions) {
  await setDoc(FLOWAI_DOC, { subscriptions }, { merge: true });
}

export async function saveFlowAiExtensions(extensions) {
  await setDoc(FLOWAI_DOC, { extensions }, { merge: true });
}

export async function saveFlowAiExternalTools(externalTools) {
  await setDoc(FLOWAI_DOC, { externalTools }, { merge: true });
}
