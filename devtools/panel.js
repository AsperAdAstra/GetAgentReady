import { DOMAIN_ORDER, DOMAIN_LABELS, scoreBand } from '../shared/constants.js';
import { generateHtmlReport } from '../audit/export.js';

const tabId = chrome.devtools.inspectedWindow.tabId;
const $ = id => document.getElementById(id);

const OUTCOME_ICON = { pass: '✓', warn: '!', fail: '✗', na: '—' };
const OUTCOME_CLS  = { pass: 'icon-pass', warn: 'icon-warn', fail: 'icon-fail', na: 'icon-na' };
const OUTCOME_COLOR = { pass: '#0cce6b', warn: '#ffa400', fail: '#ff4444', na: '#666' };

let currentResult = null;
let activeFilter = 'all';

// ── Bootstrap ──────────────────────────────────────────────────────────────

async function init() {
  // Set hostname from inspected window
  chrome.devtools.inspectedWindow.eval('location.hostname', (h) => {
    if (h) $('hostname').textContent = h;
  });

  // Load cached result if any
  const cached = await msg({ type: 'GET_CACHED_RESULT', tabId });
  if (cached?.ok && cached.result) renderResult(cached.result, cached.stale);

  $('btn-run').addEventListener('click', runAudit);
  $('btn-export-json').addEventListener('click', exportJson);
  $('btn-export-html').addEventListener('click', exportHtml);

  // Filter buttons
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter;
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyFilter();
    });
  });

  // Re-render when navigating to a new page
  chrome.tabs.onUpdated.addListener((id, info) => {
    if (id === tabId && info.status === 'complete') {
      chrome.devtools.inspectedWindow.eval('location.hostname', (h) => {
        if (h) $('hostname').textContent = h;
      });
    }
  });
}

// ── Audit ──────────────────────────────────────────────────────────────────

async function runAudit() {
  $('btn-run').disabled = true;
  $('btn-run').textContent = 'Running…';
  showState('loading');

  let url;
  await new Promise(resolve => {
    chrome.devtools.inspectedWindow.eval('location.href', (href) => { url = href; resolve(); });
  });

  const response = await msg({ type: 'RUN_AUDIT', tabId, url });

  $('btn-run').disabled = false;
  $('btn-run').textContent = 'Re-run';

  if (response?.ok) {
    renderResult(response.result, false);
  } else {
    showState('error', response?.error || 'Audit failed. Make sure the page is fully loaded.');
  }
}

// ── Rendering ──────────────────────────────────────────────────────────────

function renderResult(result, stale) {
  currentResult = result;
  const { scores, checks } = result;
  const { composite, domains, band, previousScore } = scores;

  // Topbar score
  const delta = previousScore !== null ? composite - previousScore : null;
  const deltaStr = delta !== null ? ` ${delta >= 0 ? '+' : ''}${delta}` : '';
  $('topbar-score').textContent = `Score: ${composite}${deltaStr}`;
  $('topbar-score').style.color = band.color;

  // Ring
  const CIRC = 201;
  const fg = $('ring-fg');
  fg.style.stroke = band.color;
  fg.setAttribute('stroke-dashoffset', String(CIRC - (composite / 100) * CIRC));

  $('score-num').textContent = composite;
  $('score-num').style.color = band.color;
  $('score-band').textContent = band.label;

  if (delta !== null) {
    $('score-delta').textContent = `${delta >= 0 ? '+' : ''}${delta}`;
    $('score-delta').style.color = delta >= 0 ? '#0cce6b' : '#ff4444';
  } else {
    $('score-delta').textContent = '';
  }

  // Issue counts
  const counts = { fail: 0, warn: 0, pass: 0, na: 0 };
  checks.forEach(c => counts[c.outcome] = (counts[c.outcome] || 0) + 1);
  $('issue-counts').innerHTML = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `<div class="ic-row"><span class="dot dot-${k}"></span>${n} ${k === 'na' ? 'N/A' : k}</div>`)
    .join('');

  // Domain bars
  $('domain-bars').innerHTML = DOMAIN_ORDER.map(d => {
    const s = domains[d];
    const c = s !== null ? scoreBand(s).color : '#666';
    return `<div class="d-bar">
      <span class="lbl">${DOMAIN_LABELS[d]}</span>
      <div class="track"><div class="fill" style="width:${s ?? 0}%;background:${c}"></div></div>
      <span class="val" style="color:${c}">${s ?? '—'}</span>
    </div>`;
  }).join('');

  // Filter counts
  $('count-fail').textContent = counts.fail || 0;
  $('count-warn').textContent = counts.warn || 0;
  $('count-pass').textContent = counts.pass || 0;
  $('count-na').textContent = counts.na || 0;
  $('check-count').textContent = `${checks.length} checks`;

  // Domain accordion sections
  $('results').innerHTML = DOMAIN_ORDER.map(domain => {
    const domainChecks = checks.filter(c => c.domain === domain);
    const score = domains[domain];
    const color = score !== null ? scoreBand(score).color : '#666';
    const failN = domainChecks.filter(c => c.outcome === 'fail').length;
    const warnN = domainChecks.filter(c => c.outcome === 'warn').length;
    const passN = domainChecks.filter(c => c.outcome === 'pass').length;

    const badgesHtml = [
      failN > 0 ? `<div class="badge badge-fail">${failN}</div>` : '',
      warnN > 0 ? `<div class="badge badge-warn">${warnN}</div>` : '',
    ].join('');

    const checksHtml = domainChecks.map(check => checkRowHtml(check)).join('');

    return `<div class="domain-block" data-domain="${domain}">
      <div class="domain-toggle">
        <div class="domain-toggle-left">
          <span class="chevron">▾</span>
          <span class="domain-label">${DOMAIN_LABELS[domain]}</span>
          <div class="domain-badges">${badgesHtml}</div>
        </div>
        <span class="domain-score-chip" style="color:${color}">${score ?? '—'}</span>
      </div>
      <div class="domain-checks">${checksHtml}</div>
    </div>`;
  }).join('');

  // Wire up accordion toggles
  document.querySelectorAll('.domain-toggle').forEach(toggle => {
    toggle.addEventListener('click', () => {
      toggle.closest('.domain-block').classList.toggle('collapsed');
    });
  });

  // Wire up check row expand/collapse
  document.querySelectorAll('.check-row').forEach(row => {
    row.addEventListener('click', () => {
      const wasExpanded = row.classList.contains('expanded');
      // Collapse all in same domain
      row.closest('.domain-checks').querySelectorAll('.check-row.expanded').forEach(r => r.classList.remove('expanded'));
      if (!wasExpanded) row.classList.add('expanded');
    });
  });

  // Show export buttons
  $('btn-export-json').disabled = false;
  $('btn-export-html').disabled = false;

  showState('results');
  if (stale) {
    const notice = document.createElement('div');
    notice.style.cssText = 'padding:6px 14px;font-size:11px;color:#ffa400;border-bottom:1px solid var(--border)';
    notice.textContent = '⏱ Results may be outdated — click Re-run to refresh';
    $('results').prepend(notice);
  }

  applyFilter();
}

function checkRowHtml(check) {
  const iconCls = OUTCOME_CLS[check.outcome] || 'icon-na';
  const icon = OUTCOME_ICON[check.outcome] || '—';
  const color = OUTCOME_COLOR[check.outcome] || '#666';
  const weightDots = Array.from({ length: 5 }, (_, i) =>
    `<div class="wdot" style="background:${i < (check.weight || 0) ? color : 'var(--border)'}"></div>`
  ).join('');
  const remediationHtml = check.remediation
    ? `<div class="detail-fix">Fix: ${check.remediation}</div>` : '';
  const refHtml = check.ref
    ? `<div class="detail-ref"><a href="${check.ref}" target="_blank">Reference ↗</a></div>` : '';

  return `
    <div class="check-row" data-outcome="${check.outcome}">
      <div class="check-icon ${iconCls}">${icon}</div>
      <div class="check-main">
        <div class="check-name">${check.name}</div>
        <div class="check-finding">${check.finding || ''}</div>
      </div>
      <div class="check-meta">
        <div class="weight-dots">${weightDots}</div>
      </div>
    </div>
    <div class="check-detail">
      <div class="detail-desc">${check.description || ''}</div>
      ${remediationHtml}
      ${refHtml}
    </div>`;
}

function applyFilter() {
  document.querySelectorAll('.check-row').forEach(row => {
    const outcome = row.dataset.outcome;
    const hidden = activeFilter !== 'all' && outcome !== activeFilter;
    row.classList.toggle('filtered-out', hidden);
    // Also hide the sibling detail panel when row is hidden
    const detail = row.nextElementSibling;
    if (detail?.classList.contains('check-detail')) {
      detail.style.display = hidden ? 'none' : '';
    }
  });

  // Hide domain blocks with no visible checks
  document.querySelectorAll('.domain-block').forEach(block => {
    const visible = block.querySelectorAll('.check-row:not(.filtered-out)').length;
    block.style.display = visible === 0 ? 'none' : '';
  });
}

// ── Export ─────────────────────────────────────────────────────────────────

function exportJson() {
  if (!currentResult) return;
  const json = JSON.stringify(currentResult, null, 2);
  downloadFile(json, `agentready-${hostnameFromResult()}-${Date.now()}.json`, 'application/json');
}

function exportHtml() {
  if (!currentResult) return;
  const html = generateHtmlReport(currentResult);
  downloadFile(html, `agentready-${hostnameFromResult()}-${Date.now()}.html`, 'text/html');
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function hostnameFromResult() {
  try { return new URL(currentResult.url).hostname.replace(/\./g, '-'); } catch { return 'export'; }
}

// ── Helpers ────────────────────────────────────────────────────────────────

function showState(state, errorMsg) {
  $('state-empty').style.display   = state === 'empty'   ? '' : 'none';
  $('state-loading').style.display = state === 'loading' ? '' : 'none';
  $('state-error').style.display   = state === 'error'   ? '' : 'none';
  $('results').style.display       = state === 'results' ? '' : 'none';
  $('overview').style.display      = ['results', 'loading'].includes(state) ? '' : 'none';
  $('filter-bar').style.display    = state === 'results'  ? '' : 'none';
  if (state === 'error') $('state-error').textContent = `⚠ ${errorMsg}`;
}

function msg(payload) {
  return new Promise(resolve => {
    chrome.runtime.sendMessage(payload, resolve);
  });
}

init();
