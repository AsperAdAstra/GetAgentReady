import { DOMAIN_ORDER, DOMAIN_LABELS, DOMAIN_WEIGHTS, scoreBand } from '../shared/constants.js';

const $ = id => document.getElementById(id);

async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function setHostname(url) {
  try {
    $('hostname').textContent = new URL(url).hostname;
  } catch {
    $('hostname').textContent = '—';
  }
}

function showLoading() {
  $('main-content').innerHTML = `
    <div class="state-empty">
      <div class="spinner"></div>
      <p>Auditing page…</p>
    </div>`;
}

function showError(msg) {
  $('main-content').innerHTML = `<div class="error-state">⚠ ${msg}</div>`;
}

function outcomeIcon(outcome) {
  const map = { pass: { cls: 'icon-pass', text: '✓' }, warn: { cls: 'icon-warn', text: '!' }, fail: { cls: 'icon-fail', text: '✗' }, na: { cls: 'icon-na', text: '—' } };
  const { cls, text } = map[outcome] || map.na;
  return `<div class="issue-icon ${cls}">${text}</div>`;
}

function barColor(score) {
  if (score === null) return '#aaaaaa';
  return scoreBand(score).color;
}

function renderResult(result, stale) {
  const { scores, checks } = result;
  const { composite, domains, band } = scores;

  const fails = checks.filter(c => c.outcome === 'fail').length;
  const warns = checks.filter(c => c.outcome === 'warn').length;
  const passes = checks.filter(c => c.outcome === 'pass').length;

  // Score ring — circumference of circle r=32 → 2π×32 ≈ 201
  const CIRC = 201;
  const offset = CIRC - (composite / 100) * CIRC;

  // Top issues: fails first, then warns, up to 3
  const topIssues = [
    ...checks.filter(c => c.outcome === 'fail'),
    ...checks.filter(c => c.outcome === 'warn'),
  ].slice(0, 3);

  const domainBarsHtml = DOMAIN_ORDER.map(d => {
    const score = domains[d];
    const pct = score ?? 0;
    return `
      <div class="domain-bar">
        <span class="label">${DOMAIN_LABELS[d]}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${barColor(score)}"></div></div>
        <span class="score-val" style="color:${barColor(score)}">${score ?? '—'}</span>
      </div>`;
  }).join('');

  const topIssuesHtml = topIssues.length === 0
    ? '<p style="font-size:12px;color:var(--pass)">No critical issues found!</p>'
    : topIssues.map(c => `
      <div class="issue-row">
        ${outcomeIcon(c.outcome)}
        <div class="issue-text">
          <div class="issue-name">${c.name}</div>
          <div class="issue-fix">${c.finding}</div>
        </div>
      </div>`).join('');

  $('main-content').innerHTML = `
    ${stale ? '<div class="stale-notice">⏱ Results may be outdated — re-run to refresh</div>' : ''}

    <div class="score-section">
      <div class="ring-container">
        <svg class="ring-svg" viewBox="0 0 80 80">
          <circle class="ring-bg" cx="40" cy="40" r="32"/>
          <circle class="ring-fg" cx="40" cy="40" r="32"
            stroke="${band.color}"
            stroke-dasharray="${CIRC}"
            stroke-dashoffset="${offset}"/>
        </svg>
        <div class="ring-inner">
          <span class="score-number" style="color:${band.color}">${composite}</span>
          <span class="score-band">${band.label}</span>
        </div>
      </div>
      <div class="score-meta">
        <div class="score-title">Agent Compatibility Score</div>
        <div class="issue-counts">
          <span class="count"><span class="dot dot-fail"></span>${fails} critical</span>
          <span class="count"><span class="dot dot-warn"></span>${warns} warnings</span>
          <span class="count"><span class="dot dot-pass"></span>${passes} passed</span>
        </div>
      </div>
    </div>

    <div class="domain-section">
      <h3>By Domain</h3>
      ${domainBarsHtml}
    </div>

    <div class="issues-section">
      <h3>Top Issues</h3>
      ${topIssuesHtml}
    </div>

    <div class="footer">
      <button class="btn-link" id="btn-details">View all ${checks.length} checks</button>
      <button class="btn-export" id="btn-export">Export JSON</button>
    </div>`;

  $('btn-export')?.addEventListener('click', () => exportJson(result));
  $('btn-details')?.addEventListener('click', () => openDetails(checks));
}

function openDetails(checks) {
  // Store checks for the details page and open it
  chrome.storage.session.set({ detailsChecks: checks }, () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('details/details.html') });
  });
}

async function exportJson(result) {
  const json = JSON.stringify(result, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `agentready-${new URL(result.url).hostname}-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function init() {
  const tab = await getCurrentTab();
  if (!tab?.url) return;
  setHostname(tab.url);

  // Check for cached result
  const cached = await chrome.runtime.sendMessage({ type: 'GET_CACHED_RESULT', tabId: tab.id });
  if (cached?.ok && cached.result) {
    renderResult(cached.result, cached.stale);
  }

  $('btn-run').addEventListener('click', async () => {
    $('btn-run').disabled = true;
    $('btn-run').textContent = 'Running…';
    showLoading();

    const response = await chrome.runtime.sendMessage({
      type: 'RUN_AUDIT',
      tabId: tab.id,
      url: tab.url,
    });

    $('btn-run').disabled = false;
    $('btn-run').textContent = 'Re-run';

    if (response?.ok) {
      renderResult(response.result, false);
    } else {
      showError(response?.error || 'Audit failed. Make sure the page is fully loaded and try again.');
    }
  });
}

init();
