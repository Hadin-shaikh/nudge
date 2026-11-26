import { initializeApp } from "firebase/app";
import { initializeAppCheck, CustomProvider } from "firebase/app-check";
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
} from "firebase/ai";

const firebaseConfig = {
  apiKey: "AIzaSyBH9hrN391_gdMfNYea3Z8KvEQNaXiMng4",
  authDomain: "nudge-f80fa.firebaseapp.com",
  projectId: "nudge-f80fa",
  storageBucket: "nudge-f80fa.firebasestorage.app",
  messagingSenderId: "598658403082",
  appId: "1:598658403082:web:f3d72c724ff29631dcc8f3",
  measurementId: "G-TJ814XS3HF",
};

let appInstance = null;
let aiInstance = null;
let hybridModelInstance = null;
let cloudModelInstance = null;
let appCheckPromise = null;

function getFirebaseApp() {
  if (!appInstance) {
    appInstance = initializeApp(firebaseConfig);
  }
  return appInstance;
}

async function exchangeDebugToken(debugToken) {
  const url = `https://firebaseappcheck.googleapis.com/v1/projects/${firebaseConfig.projectId}/apps/${firebaseConfig.appId}:exchangeDebugToken?key=${firebaseConfig.apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ debugToken }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`App Check debug exchange failed (${res.status}): ${body}`);
  }
  const data = await res.json();
  const ttlSeconds = parseFloat(String(data.ttl || "3600s").replace("s", "")) || 3600;
  return {
    token: data.token,
    expireTimeMillis: Date.now() + ttlSeconds * 1000,
  };
}

/**
 * Lazily initialize Firebase App Check using CustomProvider + debug token exchange.
 * CustomProvider uses pure fetch() with zero DOM / ReCaptchaV3Provider references,
 * so it works cleanly inside a MV3 service worker.
 */
export async function ensureAppCheck() {
  if (appCheckPromise) return appCheckPromise;

  appCheckPromise = (async () => {
    const app = getFirebaseApp();
    let debugToken =
      typeof process !== "undefined" ? process.env?.FIREBASE_APPCHECK_DEBUG_TOKEN : undefined;

    if (!debugToken) {
      try {
        const localSecrets = await import("./local-secrets.js");
        debugToken = localSecrets.APPCHECK_DEBUG_TOKEN;
      } catch {
        // No local-secrets.js present (e.g., release builds)
      }
    }

    if (!debugToken) return;

    initializeAppCheck(app, {
      provider: new CustomProvider({
        getToken: () => exchangeDebugToken(debugToken),
      }),
      isTokenAutoRefreshEnabled: true,
    });
  })();

  return appCheckPromise;
}

export function getModels() {
  const app = getFirebaseApp();
  if (!aiInstance) {
    aiInstance = getAI(app, { backend: new GoogleAIBackend() });
  }
  if (!hybridModelInstance) {
    hybridModelInstance = getGenerativeModel(aiInstance, {
      mode: InferenceMode.PREFER_ON_DEVICE,
      inCloudParams: { model: "gemini-2.5-flash" },
    });
  }
  if (!cloudModelInstance) {
    cloudModelInstance = getGenerativeModel(aiInstance, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: "gemini-2.5-flash" },
    });
  }
  return { hybridModel: hybridModelInstance, cloudModel: cloudModelInstance };
}

export { InferenceSource };
