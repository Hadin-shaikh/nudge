import "@fontsource/shippori-mincho/latin-400.css";
import "@fontsource/shippori-mincho/latin-700.css";
import "./popup.css";

import { LANGUAGE_PHOTOS, applyTheme } from "../shared/themes.js";
import {
  getSettings,
  saveSettings,
  normalizeDomain,
  getPausedUntil,
  setPausedUntil,
} from "../shared/storage.js";

const heroPhoto = document.getElementById("hero-photo");
const langPill = document.getElementById("lang-pill");
const heroTagline = document.getElementById("hero-tagline");
const statusDot = document.getElementById("status-dot");
const statusTitle = document.getElementById("status-title");
const statusSub = document.getElementById("status-sub");
const toggleBtn = document.getElementById("toggle-site-btn");
const openOptionsBtn = document.getElementById("open-options-btn");
const pauseHourBtn = document.getElementById("pause-hour-btn");
const consentBanner = document.getElementById("consent-banner");
const popupConsentAcceptBtn = document.getElementById("popup-consent-accept-btn");
const popupConsentDetailsBtn = document.getElementById("popup-consent-details-btn");

let currentDomain = "";
let currentSettings = null;
let pausedUntil = 0;

function formatRemainingMinutes(untilMs) {
  const mins = Math.max(1, Math.ceil((untilMs - Date.now()) / 60000));
  return mins === 1 ? "1 min" : `${mins} min`;
}

function renderStatus(isBlocked, isUnavailable = false) {
  const hasConsent = Boolean(currentSettings?.consentGranted);
  const isGloballyPaused = pausedUntil > Date.now();
  statusDot.classList.toggle("is-off", !isUnavailable && (isBlocked || !hasConsent || isGloballyPaused));
  statusDot.classList.toggle("is-unavailable", isUnavailable);
  if (consentBanner) consentBanner.hidden = hasConsent;
  if (pauseHourBtn) {
    pauseHourBtn.hidden = !hasConsent;
    pauseHourBtn.textContent = isGloballyPaused ? "Resume now" : "Pause 1 hr";
  }

  if (!hasConsent) {
    statusTitle.textContent = "Permission needed";
    statusSub.textContent = "Scanning is off until you accept";
    toggleBtn.textContent = "Turn on";
    toggleBtn.disabled = true;
    toggleBtn.classList.remove("is-blocked");
    return;
  }

  if (isGloballyPaused) {
    statusTitle.textContent = "Paused for 1 hour";
    statusSub.textContent = `Resumes in ${formatRemainingMinutes(pausedUntil)}`;
    toggleBtn.textContent = "Resume";
    toggleBtn.disabled = false;
    toggleBtn.classList.add("is-blocked");
    return;
  }

  if (isUnavailable) {
    statusTitle.textContent = "Unavailable on this page";
    statusSub.textContent = "Not supported on browser pages";
    toggleBtn.textContent = "Turn off";
    toggleBtn.disabled = true;
    toggleBtn.classList.remove("is-blocked");
    return;
  }

  toggleBtn.disabled = false;
  toggleBtn.classList.toggle("is-blocked", isBlocked);

  if (isBlocked) {
    statusTitle.textContent = "Nudge is off";
    statusSub.textContent = `Paused on ${currentDomain}`;
    toggleBtn.textContent = "Turn on";
  } else {
    statusTitle.textContent = "Nudge is on";
    statusSub.textContent = `${currentDomain} · ${currentSettings.level}`;
    toggleBtn.textContent = "Turn off";
  }
}

async function getActiveHostname() {
  try {
    if (typeof chrome === "undefined" || !chrome.tabs) {
      return normalizeDomain(globalThis.location?.hostname || "");
    }
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tabs?.[0]?.url || "";
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      return "";
    }
    return normalizeDomain(url);
  } catch {
    return "";
  }
}

toggleBtn.addEventListener("click", async () => {
  if (pausedUntil > Date.now()) {
    pausedUntil = await setPausedUntil(0);
    renderStatus(
      currentDomain ? currentSettings.blockedSites.includes(currentDomain) : false,
      !currentDomain
    );
    return;
  }
  if (!currentDomain || !currentSettings) return;
  const isBlocked = currentSettings.blockedSites.includes(currentDomain);
  const nextBlocked = isBlocked
    ? currentSettings.blockedSites.filter((d) => d !== currentDomain)
    : [...currentSettings.blockedSites, currentDomain];

  currentSettings = await saveSettings({ blockedSites: nextBlocked });
  renderStatus(!isBlocked, false);
});

openOptionsBtn.addEventListener("click", () => {
  if (typeof chrome !== "undefined" && chrome.runtime?.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    window.open("../options/index.html", "_blank");
  }
});

if (popupConsentDetailsBtn) {
  popupConsentDetailsBtn.addEventListener("click", () => {
    if (typeof chrome !== "undefined" && chrome.runtime?.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open("../options/index.html", "_blank");
    }
  });
}

if (popupConsentAcceptBtn) {
  popupConsentAcceptBtn.addEventListener("click", async () => {
    currentSettings = await saveSettings({ consentGranted: true, consentStatus: "accepted" });
    renderStatus(
      currentDomain ? currentSettings.blockedSites.includes(currentDomain) : false,
      !currentDomain
    );
  });
}

if (pauseHourBtn) {
  pauseHourBtn.addEventListener("click", async () => {
    if (pausedUntil > Date.now()) {
      pausedUntil = await setPausedUntil(0);
    } else {
      pausedUntil = await setPausedUntil(Date.now() + 60 * 60 * 1000);
    }
    renderStatus(
      currentDomain ? currentSettings.blockedSites.includes(currentDomain) : false,
      !currentDomain
    );
  });
}

async function init() {
  [currentSettings, pausedUntil] = await Promise.all([getSettings(), getPausedUntil()]);
  const theme = applyTheme(currentSettings.language);
  langPill.textContent = theme.name.toUpperCase();
  heroTagline.textContent = `A little ${theme.name} everywhere.`;

  const photo = LANGUAGE_PHOTOS[currentSettings.language];
  if (photo && heroPhoto) {
    const url =
      typeof chrome !== "undefined" && chrome.runtime?.getURL
        ? chrome.runtime.getURL(`assets/${photo}`)
        : `../assets/${photo}`;
    heroPhoto.src = url;
    heroPhoto.hidden = false;
  }

  currentDomain = await getActiveHostname();
  if (!currentDomain) {
    renderStatus(false, true);
    return;
  }

  renderStatus(currentSettings.blockedSites.includes(currentDomain), false);
}

init();
