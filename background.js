const DEFAULT_SETTINGS = {
  hideMailAds: true,
  hideAliceWidget: true,
  compactStorageCard: true,
  blockYandexAds: true,
  blockYandexTrackers: true
};

async function syncRulesets(settings) {
  const enableRulesetIds = [];
  const disableRulesetIds = [];

  if (settings.blockYandexAds) {
    enableRulesetIds.push("yandex_ads");
  } else {
    disableRulesetIds.push("yandex_ads");
  }

  if (settings.blockYandexTrackers) {
    enableRulesetIds.push("yandex_trackers");
  } else {
    disableRulesetIds.push("yandex_trackers");
  }

  try {
    await chrome.declarativeNetRequest.updateEnabledRulesets({
      enableRulesetIds,
      disableRulesetIds
    });
  } catch (err) {
    console.error("Failed to sync DNR rulesets:", err);
  }
}

async function init() {
  try {
    const stored = await chrome.storage.local.get(null);
    const missing = {};
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      if (stored[key] === undefined) {
        missing[key] = value;
      }
    }
    if (Object.keys(missing).length > 0) {
      await chrome.storage.local.set(missing);
    }

    const settings = { ...DEFAULT_SETTINGS, ...stored };
    await syncRulesets(settings);
  } catch (err) {
    console.error("Failed to initialize settings:", err);
  }

  try {
    await chrome.declarativeNetRequest.setExtensionActionOptions({
      displayActionCountAsBadgeText: true
    });
  } catch (err) {
    console.warn("Badge count option is not supported:", err);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  init();
});

chrome.runtime.onStartup.addListener(() => {
  init();
});

chrome.storage.onChanged.addListener(async (changes, areaName) => {
  if (areaName !== "local") return;
  if ("blockYandexAds" in changes || "blockYandexTrackers" in changes) {
    const settings = await chrome.storage.local.get(DEFAULT_SETTINGS);
    await syncRulesets(settings);
  }
});
