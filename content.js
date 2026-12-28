(() => {
  const DEFAULT_SETTINGS = {
    hideMailAds: true,
    hideAliceWidget: true,
    compactStorageCard: true
  };

  let currentSettings = { ...DEFAULT_SETTINGS };
  const savedDisplay = new WeakMap();
  const observedRoots = new WeakSet();
  const guardedElements = new WeakSet();
  let observer = null;
  let styleGuardObserver = null;

  const AD_LINK_SELECTOR = [
    'a[href*="erid="]',
    'a[href*="yabs.yandex"]',
    'a[href*="an.yandex"]',
    'a[href*="ads.adfox"]',
    'a[href*="bs.yandex"]',
    'a[href*="awaps.yandex"]',
    'a[href*="click.yandex"]',
    'a[href*="adfox"]',
    'a[href*="/direct/"]'
  ].join(", ");

  const AD_IMG_SELECTOR = [
    'img[src*="get-direct"]',
    'img[src*="get-yabs"]',
    'img[src*="get-adfox"]',
    'img[src*="yabs.yandex"]',
    'img[src*="an.yandex"]'
  ].join(", ");

  const AD_IFRAME_REGEX = /yabs|adfox|direct|yandex\.[a-z]+\/ads|an\.yandex|awaps|rtb/i;

  const PROTECTED_AREA_SELECTOR = [
    '[class*="MessageBody"]',
    '[data-testid="message-body"]',
    '[role="article"]',
    '[class*="MessageItem"]',
    '[data-testid*="message-item"]'
  ].join(", ");

  const PROTECTED_DESCENDANT_SELECTOR = [
    "input",
    '[role="checkbox"]',
    '[role="main"]',
    '[role="navigation"]',
    '[role="search"]',
    "form"
  ].join(", ");

  const ZERO_WIDTH_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g;
  const HOMOGLYPH_MAP = {
    a: "а",
    c: "с",
    e: "е",
    k: "к",
    m: "м",
    o: "о",
    p: "р",
    t: "т",
    x: "х",
    y: "у",
    h: "н",
    b: "в"
  };

  const cleanText = (str) => {
    if (!str) return "";
    return str
      .replace(ZERO_WIDTH_REGEX, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  };

  const normalizeAdText = (str) => {
    if (!str) return "";
    return cleanText(str).replace(/[acekmoptxyhb]/g, (ch) => HOMOGLYPH_MAP[ch] || ch);
  };

  const AD_BADGE_REGEX = /(?:^|[\s.·•|/-])(?:соц)?реклама(?:\s*[•·]\s*\d+\+)?$/;

  const STORAGE_BTN_TEXTS = new Set([
    "увеличить место",
    "купить место",
    "добавить место",
    "increase space",
    "buy space",
    "get more space"
  ]);

  const STORAGE_USAGE_REGEX =
    /(?:занято\s+[\d.,]+\s*(?:байт|кб|мб|гб|тб|b|kb|mb|gb|tb)\s+из|used\s+[\d.,]+\s*(?:b|kb|mb|gb|tb)\s+of)/i;

  const stripCssQuotes = (value) => {
    if (!value || value === "none" || value === "normal") return "";
    return value.replace(/^["']|["']$/g, "");
  };

  const getTopShadowHost = (node) => {
    let host = null;
    let cur = node;
    while (cur && typeof cur.getRootNode === "function") {
      const root = cur.getRootNode();
      if (root instanceof ShadowRoot && root.host) {
        host = root.host;
        cur = root.host;
      } else {
        break;
      }
    }
    return host;
  };

  const setElementHidden = (el, shouldHide) => {
    if (!el || el === document.body || el === document.documentElement) return;
    if (shouldHide) {
      if (!savedDisplay.has(el)) {
        savedDisplay.set(el, {
          value: el.style.getPropertyValue("display"),
          priority: el.style.getPropertyPriority("display")
        });
      }
      if (
        el.style.getPropertyValue("display") !== "none" ||
        el.style.getPropertyPriority("display") !== "important"
      ) {
        el.style.setProperty("display", "none", "important");
      }
    } else if (savedDisplay.has(el)) {
      const prev = savedDisplay.get(el);
      if (prev.value) {
        el.style.setProperty("display", prev.value, prev.priority);
      } else {
        el.style.removeProperty("display");
      }
      savedDisplay.delete(el);
    }
  };

  const syncMarkedInlineStyles = () => {
    if (!document.documentElement) return;
    const adEls = document.querySelectorAll('[data-ymc-hidden="ad"]');
    for (const el of adEls) {
      setElementHidden(el, Boolean(currentSettings.hideMailAds));
    }
    const aliceEls = document.querySelectorAll('[data-ymc-hidden="alice"]');
    for (const el of aliceEls) {
      setElementHidden(el, Boolean(currentSettings.hideAliceWidget));
    }
  };

  const applyClasses = (settings) => {
    currentSettings = {
      hideMailAds: Boolean(settings.hideMailAds),
      hideAliceWidget: Boolean(settings.hideAliceWidget),
      compactStorageCard: Boolean(settings.compactStorageCard)
    };
    const root = document.documentElement;
    if (!root) return;
    root.classList.toggle("ymc-hide-ads", currentSettings.hideMailAds);
    root.classList.toggle("ymc-hide-alice", currentSettings.hideAliceWidget);
    root.classList.toggle("ymc-compact-storage", currentSettings.compactStorageCard);
    syncMarkedInlineStyles();
  };

  // Apply defaults immediately at document_start to prevent flicker
  applyClasses(DEFAULT_SETTINGS);

  try {
    chrome.storage.local.get(DEFAULT_SETTINGS, (stored) => {
      if (chrome.runtime?.lastError) return;
      applyClasses({ ...DEFAULT_SETTINGS, ...stored });
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local") return;
      if (
        "hideMailAds" in changes ||
        "hideAliceWidget" in changes ||
        "compactStorageCard" in changes
      ) {
        chrome.storage.local.get(DEFAULT_SETTINGS, (stored) => {
          if (chrome.runtime?.lastError) return;
          applyClasses({ ...DEFAULT_SETTINGS, ...stored });
        });
      }
    });
  } catch {
    // Ignore storage errors if extension context is invalidated
  }

  const isInsideProtectedArea = (el) => {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el.closest(PROTECTED_AREA_SELECTOR)) return true;
    if (el.closest('a[href*="#message"], a[href*="/message/"]')) return true;

    const row = el.closest('[role="listitem"], [role="row"]');
    if (row && row.querySelector('input[type="checkbox"], [role="checkbox"]')) {
      return true;
    }

    let cur = el;
    for (let i = 0; i < 8 && cur && cur.parentElement; i++) {
      const rect = cur.getBoundingClientRect();
      if (
        rect.height > 0 &&
        rect.height < 140 &&
        cur.querySelector('input[type="checkbox"], [role="checkbox"]')
      ) {
        return true;
      }
      cur = cur.parentElement;
    }

    return false;
  };

  const findSafeAdContainer = (el, maxDepth = 25) => {
    let cur = el;
    for (let i = 0; i < maxDepth && cur && cur.parentElement; i++) {
      const parent = cur.parentElement;
      if (
        parent === document.body ||
        parent === document.documentElement ||
        parent.querySelector(PROTECTED_DESCENDANT_SELECTOR)
      ) {
        break;
      }

      const rect = parent.getBoundingClientRect();
      if (rect.width > window.innerWidth * 0.85 && rect.height > window.innerHeight * 0.75) {
        break;
      }

      cur = parent;
    }

    if (!cur || cur === document.body || cur === document.documentElement) {
      return null;
    }
    return cur;
  };

  const findAliceContainer = (el, maxDepth = 6) => {
    let cur = el;
    for (let i = 0; i < maxDepth && cur && cur.parentElement; i++) {
      const parent = cur.parentElement;
      if (
        parent === document.body ||
        parent === document.documentElement ||
        parent.querySelector('input, [role="main"]')
      ) {
        break;
      }

      const rect = parent.getBoundingClientRect();
      if (rect.width >= 400 || rect.height >= 160) {
        break;
      }

      cur = parent;
    }

    if (!cur || cur === document.body || cur === document.documentElement) {
      return null;
    }
    return cur;
  };

  const guardElementStyle = (el) => {
    if (!styleGuardObserver || !el || guardedElements.has(el)) return;
    guardedElements.add(el);
    try {
      styleGuardObserver.observe(el, {
        attributes: true,
        attributeFilter: ["style"]
      });
    } catch {
      // Ignore observer errors
    }
  };

  const mark = (el, kind) => {
    if (!el || el === document.body || el === document.documentElement) return;
    if (el.getAttribute("data-ymc-hidden") !== kind) {
      el.setAttribute("data-ymc-hidden", kind);
    }
    const shouldHide =
      kind === "ad" ? currentSettings.hideMailAds : currentSettings.hideAliceWidget;
    setElementHidden(el, shouldHide);
    guardElementStyle(el);
  };

  const observeShadowRoot = (shadowRoot) => {
    if (!observer || !shadowRoot || observedRoots.has(shadowRoot)) return;
    observedRoots.add(shadowRoot);
    try {
      observer.observe(shadowRoot, {
        childList: true,
        subtree: true,
        characterData: true
      });
    } catch {
      // Ignore observer errors
    }
  };

  const matchesPseudoAdLabel = (el) => {
    for (const pseudo of ["::before", "::after"]) {
      let raw = "";
      try {
        raw = getComputedStyle(el, pseudo).content;
      } catch {
        continue;
      }
      const unquoted = stripCssQuotes(raw);
      if (!unquoted || unquoted.length > 80) continue;
      const norm = normalizeAdText(unquoted);
      if (norm && (AD_BADGE_REGEX.test(norm) || norm === "отключить рекламу")) {
        return true;
      }
    }
    return false;
  };

  const markStorageWidget = (el, hostAnchor = null) => {
    if (!el || el.nodeType !== Node.ELEMENT_NODE || el.children.length > 2) return false;
    const rawText = (el.textContent || "").trim();
    if (rawText.length === 0 || rawText.length > 40) return false;

    if (
      !STORAGE_BTN_TEXTS.has(normalizeAdText(rawText)) &&
      !STORAGE_BTN_TEXTS.has(cleanText(rawText))
    ) {
      return false;
    }

    const anchor = hostAnchor || el;
    if (isInsideProtectedArea(anchor)) return false;

    let btn = el.closest("a, button") || el;
    for (let i = 0; i < 4 && btn.parentElement; i++) {
      const parent = btn.parentElement;
      if (parent === document.body || parent === document.documentElement) break;
      if (parent.children.length !== 1) break;
      const parentText = cleanText(parent.textContent || "");
      if (STORAGE_USAGE_REGEX.test(parentText)) break;
      btn = parent;
    }
    btn.setAttribute("data-ymc-storage-btn", "1");

    let cur = btn.parentElement;
    for (let i = 0; i < 6 && cur; i++) {
      if (cur === document.body || cur === document.documentElement) break;
      if (cur.querySelector('input, [role="main"]')) break;
      const curText = cleanText(cur.textContent || "");
      if (STORAGE_USAGE_REGEX.test(curText)) {
        const rect = cur.getBoundingClientRect();
        if (rect.height === 0 || (rect.width < 380 && rect.height < 260)) {
          cur.setAttribute("data-ymc-storage-card", "1");
        }
        break;
      }
      cur = cur.parentElement;
    }

    return true;
  };

  const checkElementTextForAds = (el, hostAnchor = null) => {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return;

    const rawText = (el.textContent || "").trim();
    if (rawText.length === 0) return;

    const anchor = hostAnchor || el;

    // 0. Storage card CTA button ("Увеличить место" / "Купить место")
    if (markStorageWidget(el, hostAnchor)) {
      return;
    }

    // 1. "Отключить рекламу" exact label
    if (el.children.length === 0) {
      const norm = normalizeAdText(rawText);
      if (norm === "отключить рекламу") {
        if (!isInsideProtectedArea(anchor)) {
          mark(findSafeAdContainer(anchor), "ad");
        }
        return;
      }
    }

    // 2. Ad disclosure badges ("РЕКЛАМА", "РЕКЛАМА • 18+", "kinopoisk.ru Реклама • 18+", "Соцреклама")
    if (el.children.length <= 3 && rawText.length <= 80) {
      const norm = normalizeAdText(rawText);
      if (AD_BADGE_REGEX.test(norm)) {
        if (!isInsideProtectedArea(anchor)) {
          mark(findSafeAdContainer(anchor), "ad");
        }
        return;
      }
    }

    // 3. Floating "Алиса Про" widget
    const tag = el.tagName;
    if (
      (tag === "A" || tag === "BUTTON" || tag === "DIV") &&
      (rawText.includes("Алису Про") || rawText.includes("Алиса Про"))
    ) {
      if (!isInsideProtectedArea(anchor)) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.width < 380 && rect.height > 0 && rect.height < 140) {
          mark(findAliceContainer(anchor), "alice");
        }
      }
    }
  };

  const scanSubtree = (
    root,
    hostAnchor = null,
    visitedRoots = new Set(),
    options = { includePseudoInLightDom: true }
  ) => {
    if (!root || visitedRoots.has(root)) return;
    visitedRoots.add(root);

    const isElement = root.nodeType === Node.ELEMENT_NODE;
    const includePseudoInLightDom = Boolean(options && options.includePseudoInLightDom);

    // 0. Check root itself if it is an Element
    if (isElement) {
      const anchor = hostAnchor || root;
      let matchedSelf = false;

      if (root.matches(AD_LINK_SELECTOR) || root.matches(AD_IMG_SELECTOR)) {
        if (!isInsideProtectedArea(anchor)) {
          mark(findSafeAdContainer(anchor), "ad");
          matchedSelf = true;
        }
      }

      if (!matchedSelf && (root.hasAttribute("aria-label") || root.hasAttribute("title"))) {
        const aria = normalizeAdText(root.getAttribute("aria-label"));
        const title = normalizeAdText(root.getAttribute("title"));
        if ((aria && aria.includes("реклам")) || (title && title.includes("реклам"))) {
          if (!isInsideProtectedArea(anchor)) {
            mark(findSafeAdContainer(anchor), "ad");
            matchedSelf = true;
          }
        }
      }

      if (!matchedSelf) {
        checkElementTextForAds(root, hostAnchor);
      }

      if (root.tagName === "IFRAME") {
        if (!isInsideProtectedArea(anchor)) {
          const meta = `${root.getAttribute("src") || ""} ${root.getAttribute("name") || ""} ${root.id || ""}`;
          if (AD_IFRAME_REGEX.test(meta)) {
            mark(findSafeAdContainer(anchor), "ad");
          } else {
            try {
              const frameBody = root.contentDocument && root.contentDocument.body;
              if (frameBody) {
                scanSubtree(frameBody, anchor, visitedRoots, options);
              }
            } catch {
              // Ignore cross-origin iframe access errors
            }
          }
        }
      }

      if (root.shadowRoot) {
        observeShadowRoot(root.shadowRoot);
        scanSubtree(root.shadowRoot, hostAnchor || root, visitedRoots, options);
      }
    }

    if (typeof root.querySelectorAll !== "function") return;

    // 1. Ad links (erid= and Yandex ad network domains)
    const adLinks = root.querySelectorAll(AD_LINK_SELECTOR);
    for (const link of adLinks) {
      const anchor = hostAnchor || link;
      if (isInsideProtectedArea(anchor)) continue;
      mark(findSafeAdContainer(anchor), "ad");
    }

    // 2. Ad images served from Yandex ad paths/domains
    const adImages = root.querySelectorAll(AD_IMG_SELECTOR);
    for (const img of adImages) {
      const anchor = hostAnchor || img;
      if (isInsideProtectedArea(anchor)) continue;
      mark(findSafeAdContainer(anchor), "ad");
    }

    // 3. Accessibility labels mentioning ads (check attr text before expensive protected-area check)
    const labeledEls = root.querySelectorAll("[aria-label], [title]");
    for (const el of labeledEls) {
      const aria = normalizeAdText(el.getAttribute("aria-label"));
      const title = normalizeAdText(el.getAttribute("title"));
      if ((aria && aria.includes("реклам")) || (title && title.includes("реклам"))) {
        const anchor = hostAnchor || el;
        if (!isInsideProtectedArea(anchor)) {
          mark(findSafeAdContainer(anchor), "ad");
        }
      }
    }

    // 4. "Отключить рекламу" button/label and compact storage card CTA
    const labelCandidates = root.querySelectorAll("a, button, span, div");
    for (const el of labelCandidates) {
      if (markStorageWidget(el, hostAnchor)) continue;
      if (el.children.length === 0) {
        const norm = normalizeAdText(el.textContent || "");
        if (norm === "отключить рекламу") {
          const anchor = hostAnchor || el;
          if (!isInsideProtectedArea(anchor)) {
            mark(findSafeAdContainer(anchor), "ad");
          }
        }
      }
    }

    // 5. Ad disclosure badges ("РЕКЛАМА", "РЕКЛАМА • 18+", "kinopoisk.ru Реклама • 18+", "Соцреклама")
    const badgeCandidates = root.querySelectorAll("span, div, a, p, b, strong");
    for (const el of badgeCandidates) {
      if (el.children.length > 3) continue;
      const rawText = (el.textContent || "").trim();
      if (rawText.length === 0 || rawText.length > 80) continue;
      const norm = normalizeAdText(rawText);
      if (!AD_BADGE_REGEX.test(norm)) continue;

      const anchor = hostAnchor || el;
      if (isInsideProtectedArea(anchor)) continue;
      mark(findSafeAdContainer(anchor), "ad");
    }

    // 6. CSS ::before / ::after generated ad labels (anti-adblock technique)
    if (hostAnchor !== null) {
      const shadowEls = root.querySelectorAll("*");
      for (const el of shadowEls) {
        if (el.children.length > 1) continue;
        if (!matchesPseudoAdLabel(el)) continue;
        if (isInsideProtectedArea(hostAnchor)) continue;
        mark(findSafeAdContainer(hostAnchor), "ad");
        break;
      }
    } else if (includePseudoInLightDom) {
      const leafCandidates = root.querySelectorAll("span, div, a, p, b, strong, i");
      for (const el of leafCandidates) {
        if (el.children.length !== 0) continue;
        if ((el.textContent || "").trim().length !== 0) continue;
        if (isInsideProtectedArea(el)) continue;

        const rect = el.getBoundingClientRect();
        if (
          rect.top < 0 ||
          rect.top >= 380 ||
          rect.width <= 0 ||
          rect.width >= 260 ||
          rect.height <= 0 ||
          rect.height >= 60
        ) {
          continue;
        }

        if (matchesPseudoAdLabel(el)) {
          mark(findSafeAdContainer(el), "ad");
        }
      }
    }

    // 7. Ad iframes and same-origin nested frames
    const iframes = root.querySelectorAll("iframe");
    for (const iframe of iframes) {
      const anchor = hostAnchor || iframe;
      if (isInsideProtectedArea(anchor)) continue;

      const meta = `${iframe.getAttribute("src") || ""} ${iframe.getAttribute("name") || ""} ${iframe.id || ""}`;
      if (AD_IFRAME_REGEX.test(meta)) {
        mark(findSafeAdContainer(anchor), "ad");
        continue;
      }

      try {
        const frameBody = iframe.contentDocument && iframe.contentDocument.body;
        if (frameBody) {
          scanSubtree(frameBody, anchor, visitedRoots, options);
        }
      } catch {
        // Ignore cross-origin iframe access errors
      }
    }

    // 8. Floating "Алиса Про" widget
    const aliceCandidates = root.querySelectorAll("a, button, div");
    for (const el of aliceCandidates) {
      const text = el.textContent || "";
      if (!text.includes("Алису Про") && !text.includes("Алиса Про")) continue;

      const anchor = hostAnchor || el;
      if (isInsideProtectedArea(anchor)) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.width < 380 && rect.height > 0 && rect.height < 140) {
        mark(findAliceContainer(anchor), "alice");
      }
    }

    // 9. Recurse into Shadow DOM roots (including hooked previously-closed roots)
    const allElements = root.querySelectorAll("*");
    for (const el of allElements) {
      if (el.shadowRoot) {
        observeShadowRoot(el.shadowRoot);
        scanSubtree(el.shadowRoot, hostAnchor || el, visitedRoots, options);
      }
    }
  };

  let isRunning = false;
  const clean = () => {
    if (isRunning || !document.body) return;
    isRunning = true;
    try {
      scanSubtree(document.body, null, new Set(), { includePseudoInLightDom: true });
      syncMarkedInlineStyles();
    } finally {
      isRunning = false;
    }
  };

  let debounceTimer = null;
  const scheduleClean = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(clean, 250);
  };

  const handleMutations = (records) => {
    const visitedRoots = new Set();
    let hasChanges = false;
    const syncOptions = { includePseudoInLightDom: false };

    for (const mutation of records) {
      const hostAnchor = getTopShadowHost(mutation.target);

      if (mutation.type === "characterData") {
        const parent = mutation.target.parentElement;
        if (parent) {
          scanSubtree(parent, hostAnchor, visitedRoots, syncOptions);
          hasChanges = true;
        }
        continue;
      }

      if (mutation.addedNodes && mutation.addedNodes.length > 0) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            scanSubtree(node, hostAnchor, visitedRoots, syncOptions);
            hasChanges = true;
          } else if (node.nodeType === Node.TEXT_NODE && node.parentElement) {
            checkElementTextForAds(node.parentElement, hostAnchor);
            hasChanges = true;
          }
        }
      }
    }

    if (hasChanges) {
      scheduleClean();
    }
  };

  const handleStyleGuardMutations = (records) => {
    for (const mutation of records) {
      const el = mutation.target;
      if (!el || el.nodeType !== Node.ELEMENT_NODE) continue;
      const kind = el.getAttribute("data-ymc-hidden");
      if (kind === "ad" && currentSettings.hideMailAds) {
        setElementHidden(el, true);
      } else if (kind === "alice" && currentSettings.hideAliceWidget) {
        setElementHidden(el, true);
      }
    }
  };

  // Start observers immediately at document_start before first paint
  styleGuardObserver = new MutationObserver(handleStyleGuardMutations);
  observer = new MutationObserver(handleMutations);

  if (document.documentElement) {
    observedRoots.add(document.documentElement);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  document.addEventListener(
    "ymc:shadow-attached",
    (event) => {
      const host = event.target;
      if (!host || host.nodeType !== Node.ELEMENT_NODE || !host.shadowRoot) return;
      observeShadowRoot(host.shadowRoot);
      const anchor = getTopShadowHost(host) || host;
      scanSubtree(host.shadowRoot, anchor, new Set(), { includePseudoInLightDom: false });
    },
    true
  );

  const runInitialPasses = () => {
    clean();
    setTimeout(clean, 500);
    setTimeout(clean, 1500);
    setTimeout(clean, 3000);
    setTimeout(clean, 6000);
  };

  if (document.body) {
    runInitialPasses();
  } else {
    document.addEventListener("DOMContentLoaded", runInitialPasses, { once: true });
  }

  window.addEventListener("hashchange", scheduleClean);
  window.addEventListener("popstate", scheduleClean);

  try {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message && message.type === "GET_HIDDEN_COUNT") {
        sendResponse({
          ads: document.querySelectorAll('[data-ymc-hidden="ad"]').length,
          alice: document.querySelectorAll('[data-ymc-hidden="alice"]').length
        });
      }
    });
  } catch {
    // Ignore messaging errors if extension context is invalidated
  }
})();
