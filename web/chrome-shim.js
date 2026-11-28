/**
 * Lightweight Chrome Extension API shim for Nudge's public Firebase Hosting demo.
 * Falls back cleanly to localStorage and routes AI calls directly to window.__nudgeWebAI.
 */
(function initNudgeWebShim() {
  if (typeof window === "undefined") return;
  if (window.chrome?.storage?.local && window.chrome?.runtime?.sendMessage) return;

  const PREFIX = {
    sync: "nudge_web_sync:",
    local: "nudge_web_local:",
  };
  const listeners = new Set();

  // Seed consentGranted=true for the public web sandbox if unset so judges can test immediately.
  try {
    if (localStorage.getItem(`${PREFIX.sync}consentStatus`) === null) {
      localStorage.setItem(`${PREFIX.sync}consentGranted`, JSON.stringify(true));
      localStorage.setItem(`${PREFIX.sync}consentStatus`, JSON.stringify("accepted"));
    }
  } catch {
    // Ignore private-browsing storage restrictions
  }

  function readKey(area, key) {
    try {
      const raw = localStorage.getItem(`${PREFIX[area]}${key}`);
      return raw === null ? undefined : JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  function writeKey(area, key, value) {
    try {
      localStorage.setItem(`${PREFIX[area]}${key}`, JSON.stringify(value));
    } catch {
      // Ignore quota errors
    }
  }

  function removeKey(area, key) {
    try {
      localStorage.removeItem(`${PREFIX[area]}${key}`);
    } catch {
      // Ignore errors
    }
  }

  function emitChanges(areaName, changes) {
    if (!Object.keys(changes).length) return;
    for (const fn of listeners) {
      try {
        fn(changes, areaName);
      } catch (err) {
        console.warn("[Nudge Web] storage listener error:", err);
      }
    }
  }

  function makeStorageArea(areaName) {
    return {
      get(keys, cb) {
        const result = {};
        if (keys == null) {
          const p = PREFIX[areaName];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(p)) {
              const shortKey = k.slice(p.length);
              result[shortKey] = readKey(areaName, shortKey);
            }
          }
        } else if (typeof keys === "string") {
          const v = readKey(areaName, keys);
          if (v !== undefined) result[keys] = v;
        } else if (Array.isArray(keys)) {
          for (const k of keys) {
            const v = readKey(areaName, k);
            if (v !== undefined) result[k] = v;
          }
        } else if (typeof keys === "object") {
          for (const [k, defVal] of Object.entries(keys)) {
            const v = readKey(areaName, k);
            result[k] = v !== undefined ? v : defVal;
          }
        }
        if (typeof cb === "function") cb(result);
        return Promise.resolve(result);
      },
      set(items, cb) {
        const changes = {};
        for (const [k, newVal] of Object.entries(items || {})) {
          const oldValue = readKey(areaName, k);
          writeKey(areaName, k, newVal);
          changes[k] = { oldValue, newValue: newVal };
        }
        emitChanges(areaName, changes);
        if (typeof cb === "function") cb();
        return Promise.resolve();
      },
      remove(keys, cb) {
        const list = Array.isArray(keys) ? keys : [keys];
        const changes = {};
        for (const k of list) {
          const oldValue = readKey(areaName, k);
          removeKey(areaName, k);
          if (oldValue !== undefined) changes[k] = { oldValue };
        }
        emitChanges(areaName, changes);
        if (typeof cb === "function") cb();
        return Promise.resolve();
      },
      clear(cb) {
        const p = PREFIX[areaName];
        const changes = {};
        const toRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(p)) toRemove.push(k.slice(p.length));
        }
        for (const shortKey of toRemove) {
          const oldValue = readKey(areaName, shortKey);
          removeKey(areaName, shortKey);
          changes[shortKey] = { oldValue };
        }
        emitChanges(areaName, changes);
        if (typeof cb === "function") cb();
        return Promise.resolve();
      },
    };
  }

  async function dispatchMessage(message) {
    const ai = window.__nudgeWebAI;
    if (!ai || !message?.type) {
      return { ok: false, error: "Nudge AI client is still loading." };
    }
    try {
      if (message.type === "GET_CARDS") {
        const cards = await ai.getCards(message.text || "", message.settings || {});
        return { ok: true, cards };
      }
      if (message.type === "EXPLAIN_CARD") {
        const res = await ai.explainCard(message.card, message.settings || {});
        return { ok: true, ...res };
      }
      if (message.type === "TRANSLATE_SELECTION") {
        const card = await ai.translateSelection(
          message.phrase,
          message.context || "",
          message.settings || {}
        );
        return { ok: true, card };
      }
      if (message.type === "GENERATE_TEST_PROMPT") {
        const res = await ai.generateTestPrompt(message.settings || {}, message.options || {});
        return { ok: true, ...res };
      }
      if (message.type === "EVALUATE_TEST") {
        const res = await ai.evaluateTestAnswer(
          message.promptText,
          message.userAnswer,
          message.settings || {},
          message.options || {}
        );
        return { ok: true, ...res };
      }
      return { ok: false, error: `Unknown message type: ${message.type}` };
    } catch (err) {
      console.error("[Nudge Web AI]", message.type, err);
      return { ok: false, error: err?.message || "AI request failed." };
    }
  }

  window.chrome = {
    ...(window.chrome || {}),
    runtime: {
      ...(window.chrome?.runtime || {}),
      getURL(path) {
        return `./${String(path || "").replace(/^\/+/, "")}`;
      },
      getManifest() {
        return {};
      },
      sendMessage(message, cb) {
        const promise = dispatchMessage(message);
        if (typeof cb === "function") {
          promise.then(cb);
        }
        return promise;
      },
      openOptionsPage() {
        const btn = document.querySelector('.nav-btn[data-tab="settings"]');
        if (btn) btn.click();
      },
    },
    storage: {
      sync: makeStorageArea("sync"),
      local: makeStorageArea("local"),
      onChanged: {
        addListener(fn) {
          if (typeof fn === "function") listeners.add(fn);
        },
        removeListener(fn) {
          listeners.delete(fn);
        },
      },
    },
  };
})();
