const DEFAULT_SETTINGS = {
  hideMailAds: true,
  hideAliceWidget: true,
  compactStorageCard: true,
  blockYandexAds: true,
  blockYandexTrackers: true
};

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

async function loadSettings() {
  const settings = await chrome.storage.local.get(DEFAULT_SETTINGS);
  for (const key of SETTING_KEYS) {
    const input = document.getElementById(key);
    if (input) {
      input.checked = Boolean(settings[key]);
      input.addEventListener("change", () => {
        chrome.storage.local.set({ [key]: input.checked });
      });
    }
  }
}

async function loadPageStatus() {
  const statusText = document.getElementById("statusText");
  const statusDot = document.getElementById("statusDot");

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || typeof tab.id !== "number") {
      throw new Error("No active tab");
    }

    const response = await chrome.tabs.sendMessage(tab.id, { type: "GET_HIDDEN_COUNT" });
    if (response && typeof response.ads === "number" && typeof response.alice === "number") {
      const total = response.ads + response.alice;
      statusDot.classList.remove("muted");
      statusText.textContent = `Скрыто блоков на странице: ${total}`;
      return;
    }
  } catch {
    // Active tab is not Yandex Mail or content script is not injected there
  }

  statusDot.classList.add("muted");
  statusText.textContent = "Счётчик на иконке показывает заблокированные запросы на текущей вкладке";
}

document.addEventListener("DOMContentLoaded", () => {
  loadSettings();
  loadPageStatus();
});
