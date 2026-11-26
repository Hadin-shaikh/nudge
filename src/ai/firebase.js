import { initializeApp } from 'firebase/app';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from 'firebase/ai';

const firebaseConfig = {
  projectId: 'nudge-f80fa',
  // Add remaining public Firebase web app config fields (apiKey, authDomain, appId, etc.) as needed.
};

// Optional local-only App Check debug token (never commit src/ai/local-secrets.js)
export async function getLocalDebugToken() {
  if (typeof process !== 'undefined' && process.env?.FIREBASE_APPCHECK_DEBUG_TOKEN) {
    return process.env.FIREBASE_APPCHECK_DEBUG_TOKEN;
  }
  try {
    const localSecrets = await import('./local-secrets.js');
    return localSecrets.APPCHECK_DEBUG_TOKEN ?? null;
  } catch {
    return null;
  }
}

export const app = initializeApp(firebaseConfig);
export const ai = getAI(app, { backend: new GoogleAIBackend() });

export const model = getGenerativeModel(ai, {
  mode: InferenceMode.PREFER_ON_DEVICE,
  inCloudParams: { model: 'gemini-2.5-flash' },
});
