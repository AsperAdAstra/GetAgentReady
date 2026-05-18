import { runChecks } from '../audit/engine.js';
import { computeScores } from '../audit/scorer.js';
import { extractOrigin } from '../shared/utils.js';
import { scoreBand } from '../shared/constants.js';

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'RUN_AUDIT') {
    handleRunAudit(msg.tabId, msg.url)
      .then(sendResponse)
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true; // async
  }
  if (msg.type === 'GET_CACHED_RESULT') {
    getCachedResult(msg.tabId).then(sendResponse);
    return true;
  }
  if (msg.type === 'EXPORT_JSON') {
    getCachedResult(msg.tabId).then(result => {
      sendResponse({ ok: true, json: JSON.stringify(result, null, 2) });
    });
    return true;
  }
});

async function handleRunAudit(tabId, url) {
  const origin = extractOrigin(url);
  if (!origin) return { ok: false, error: 'Cannot determine page origin.' };

  // Request host permission for this origin if not already granted.
  // This replaces the broad <all_urls> host_permission — access is granted
  // per-site, on demand, triggered by an explicit user action.
  const originPattern = origin + '/*';
  const alreadyGranted = await chrome.permissions.contains({ origins: [originPattern] });
  if (!alreadyGranted) {
    const granted = await chrome.permissions.request({ origins: [originPattern] });
    if (!granted) {
      return { ok: false, error: 'Permission denied. GetAgentReady needs access to this site to run network checks.' };
    }
  }

  // Get DOM data — inject content script on demand if not already present.
  let domData;
  try {
    domData = await getDomData(tabId);
  } catch (err) {
    return { ok: false, error: `Content script error: ${err.message}` };
  }

  // Run all checks (network + DOM)
  const checks = await runChecks(domData, url, origin);

  // Compute scores
  const scores = computeScores(checks);

  // Capture previous score for delta display before overwriting cache
  const cacheKey = `audit_${tabId}`;
  const prevEntry = await chrome.storage.session.get(cacheKey);
  const previousScore = prevEntry[cacheKey]?.result?.scores?.composite ?? null;

  const result = {
    agentready_version: '0.1.0',
    url,
    origin,
    timestamp: Date.now(),
    scores: { ...scores, previousScore },
    checks,
  };

  await chrome.storage.session.set({ [cacheKey]: { result, cachedAt: Date.now() } });

  // Update toolbar badge
  updateBadge(tabId, scores.composite, scores.band);

  return { ok: true, result };
}

async function getCachedResult(tabId) {
  const cacheKey = `audit_${tabId}`;
  const stored = await chrome.storage.session.get(cacheKey);
  const entry = stored[cacheKey];
  if (!entry) return { ok: false, error: 'No cached result.' };
  const age = Date.now() - entry.cachedAt;
  return { ok: true, result: entry.result, stale: age > CACHE_TTL_MS };
}

function updateBadge(tabId, score, band) {
  chrome.action.setBadgeText({ text: String(score), tabId });
  chrome.action.setBadgeBackgroundColor({ color: band.color, tabId });
}

// Inject content script on demand if not already present, then request DOM data.
async function getDomData(tabId) {
  // Try the already-running content script first.
  try {
    const response = await sendToContentScript(tabId, { type: 'GET_DOM_DATA' });
    if (response?.ok) return response.data;
  } catch (_) {
    // Content script not present yet — inject it below.
  }

  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['content/content-script.js'],
  });

  const response = await sendToContentScript(tabId, { type: 'GET_DOM_DATA' });
  if (!response?.ok) throw new Error(response?.error || 'No response from content script');
  return response.data;
}

function sendToContentScript(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

// Clear badge on tab navigation
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    chrome.action.setBadgeText({ text: '', tabId });
    chrome.storage.session.remove(`audit_${tabId}`);
  }
});
