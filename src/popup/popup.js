import { THEMES, applyTheme } from "../shared/themes.js";
import { getSettings, saveSettings, normalizeDomain } from "../shared/storage.js";

const langLabel = document.getElementById("lang-label");
const siteDomainEl = document.getElementById("site-domain");
const toggleBtn = document.getElementById("toggle-site-btn");
const openOptionsBtn = document.getElementById("open-options-btn");

let currentDomain = "";
let currentSettings = null;

function renderToggleButton(isBlocked) {
  toggleBtn.textContent = isBlocked ? "Turn on here" : "Turn off on this site";
  toggleBtn.classList.toggle("is-blocked", isBlocked);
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
  if (!currentDomain || !currentSettings) return;
  const isBlocked = currentSettings.blockedSites.includes(currentDomain);
  const nextBlocked = isBlocked
    ? currentSettings.blockedSites.filter((d) => d !== currentDomain)
    : [...currentSettings.blockedSites, currentDomain];

  currentSettings = await saveSettings({ blockedSites: nextBlocked });
  renderToggleButton(!isBlocked);
});

openOptionsBtn.addEventListener("click", () => {
  if (typeof chrome !== "undefined" && chrome.runtime?.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    window.open("../options/index.html", "_blank");
  }
});

async function init() {
  currentSettings = await getSettings();
  const theme = applyTheme(currentSettings.language);
  langLabel.textContent = `${theme.name} · ${currentSettings.level}`;

  currentDomain = await getActiveHostname();
  if (!currentDomain) {
    siteDomainEl.textContent = "Unavailable on this page";
    toggleBtn.disabled = true;
    return;
  }

  siteDomainEl.textContent = currentDomain;
  toggleBtn.disabled = false;
  renderToggleButton(currentSettings.blockedSites.includes(currentDomain));
}

init();
