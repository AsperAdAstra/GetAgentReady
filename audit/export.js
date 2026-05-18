import { DOMAIN_ORDER, DOMAIN_LABELS, scoreBand } from '../shared/constants.js';

const OUTCOME_ICON = { pass: '✓', warn: '!', fail: '✗', na: '—' };
const OUTCOME_COLOR = { pass: '#0cce6b', warn: '#ffa400', fail: '#ff4444', na: '#aaaaaa' };

export function generateHtmlReport(result) {
  const { url, timestamp, scores, checks } = result;
  const { composite, domains, band, previousScore } = scores;
  const delta = previousScore !== null ? composite - previousScore : null;
  const deltaHtml = delta !== null
    ? `<span style="color:${delta >= 0 ? '#0cce6b' : '#ff4444'};font-size:16px;margin-left:8px">${delta >= 0 ? '+' : ''}${delta}</span>`
    : '';

  const domainSectionsHtml = DOMAIN_ORDER.map(domain => {
    const domainChecks = checks.filter(c => c.domain === domain);
    const score = domains[domain];
    const color = score !== null ? scoreBand(score).color : '#aaa';
    const checksHtml = domainChecks.map(c => checkRowHtml(c)).join('');
    return `
      <div class="domain-section">
        <div class="domain-header">
          <span class="domain-name">${DOMAIN_LABELS[domain]}</span>
          <span class="domain-score" style="color:${color}">${score ?? '—'}</span>
        </div>
        <div class="checks-list">${checksHtml}</div>
      </div>`;
  }).join('');

  const failCount = checks.filter(c => c.outcome === 'fail').length;
  const warnCount = checks.filter(c => c.outcome === 'warn').length;
  const passCount = checks.filter(c => c.outcome === 'pass').length;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>GetAgentReady Report — ${new URL(url).hostname}</title>
<style>
  :root { --bg:#fff;--surface:#f5f5f5;--border:#e0e0e0;--text:#1a1a1a;--muted:#666; }
  @media(prefers-color-scheme:dark){:root{--bg:#1e1e1e;--surface:#2a2a2a;--border:#3a3a3a;--text:#e8e8e8;--muted:#999}}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;color:var(--text);background:var(--bg);padding:24px;max-width:900px;margin:0 auto}
  header{margin-bottom:24px;padding-bottom:16px;border-bottom:2px solid var(--border)}
  .brand{font-size:20px;font-weight:800;margin-bottom:4px}
  .brand .dot{display:inline-block;width:12px;height:12px;border-radius:50%;background:#1a73e8;margin-right:6px}
  .url{font-size:13px;color:var(--muted);margin-bottom:2px}
  .timestamp{font-size:12px;color:var(--muted)}
  .score-row{display:flex;align-items:center;gap:24px;margin-top:16px}
  .score-big{font-size:56px;font-weight:900;line-height:1}
  .score-meta .band{font-size:14px;font-weight:700;margin-bottom:8px}
  .count-row{display:flex;gap:16px;font-size:13px;color:var(--muted)}
  .count{display:flex;align-items:center;gap:4px}
  .dot-sm{width:8px;height:8px;border-radius:50%;display:inline-block}
  .domain-bars{margin:20px 0;display:grid;gap:6px}
  .d-bar{display:flex;align-items:center;gap:8px;font-size:12px}
  .d-bar .label{width:160px;color:var(--muted)}
  .d-bar .track{flex:1;height:6px;border-radius:3px;background:var(--border);overflow:hidden}
  .d-bar .fill{height:100%;border-radius:3px}
  .d-bar .val{width:28px;text-align:right;font-weight:700;font-size:12px}
  .domain-section{margin-bottom:12px;border:1px solid var(--border);border-radius:8px;overflow:hidden}
  .domain-header{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--surface);cursor:pointer;user-select:none}
  .domain-header:hover{opacity:.85}
  .domain-name{font-weight:700;font-size:13px}
  .domain-score{font-weight:800;font-size:16px}
  .checks-list{padding:0 0 4px}
  .check-row{display:flex;align-items:flex-start;gap:10px;padding:8px 14px;border-top:1px solid var(--border);cursor:pointer}
  .check-row:hover{background:var(--surface)}
  .check-icon{width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:#fff;flex-shrink:0;margin-top:1px}
  .check-body{flex:1}
  .check-name{font-weight:600;font-size:13px;margin-bottom:2px}
  .check-finding{font-size:12px;color:var(--muted);line-height:1.4}
  .check-detail{display:none;margin-top:8px;padding:8px 10px;background:var(--surface);border-radius:6px;font-size:12px;line-height:1.6}
  .check-row.open .check-detail{display:block}
  .check-detail .remediation{color:#1a73e8;margin-top:4px}
  .check-detail .ref a{color:var(--muted);font-size:11px}
  .weight-dots{display:flex;gap:2px;margin-left:auto;align-items:center;flex-shrink:0}
  .wdot{width:5px;height:5px;border-radius:50%}
  .filter-bar{display:flex;gap:8px;margin:16px 0;flex-wrap:wrap}
  .filter-btn{padding:4px 12px;border:1px solid var(--border);border-radius:16px;font-size:12px;cursor:pointer;background:none;color:var(--text)}
  .filter-btn.active{background:var(--text);color:var(--bg)}
  .hidden{display:none!important}
  footer{margin-top:32px;padding:16px 0 8px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--muted);flex-wrap:wrap;gap:8px}
  .last-updated{font-size:11px;color:var(--muted);margin-top:3px}
</style>
<script type="application/ld+json">
${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'Report',
  'name': `GetAgentReady Audit — ${new URL(url).hostname}`,
  'description': `AI agent compatibility audit for ${new URL(url).hostname}. Score: ${composite}/100 (${band.label}).`,
  'url': url,
  'datePublished': new Date(timestamp).toISOString(),
  'dateModified': new Date(timestamp).toISOString(),
  'author': { '@type': 'SoftwareApplication', 'name': 'GetAgentReady', 'version': '0.1.0' },
}, null, 2)}
</script>
</head>
<body>
<header>
  <div class="brand"><span class="dot"></span>GetAgentReady</div>
  <div class="url">${url}</div>
  <div class="last-updated">Last updated: ${new Date(timestamp).toLocaleString()}</div>
  <div class="score-row">
    <div class="score-big" style="color:${band.color}">${composite}${deltaHtml}</div>
    <div class="score-meta">
      <div class="band" style="color:${band.color}">${band.label}</div>
      <div class="count-row">
        <span class="count"><span class="dot-sm" style="background:#ff4444"></span>${failCount} failures</span>
        <span class="count"><span class="dot-sm" style="background:#ffa400"></span>${warnCount} warnings</span>
        <span class="count"><span class="dot-sm" style="background:#0cce6b"></span>${passCount} passed</span>
      </div>
    </div>
  </div>
  <div class="domain-bars">
    ${DOMAIN_ORDER.map(d => {
      const s = domains[d];
      const c = s !== null ? scoreBand(s).color : '#aaa';
      return `<div class="d-bar"><span class="label">${DOMAIN_LABELS[d]}</span><div class="track"><div class="fill" style="width:${s ?? 0}%;background:${c}"></div></div><span class="val" style="color:${c}">${s ?? '—'}</span></div>`;
    }).join('')}
  </div>
</header>

<div class="filter-bar">
  <button class="filter-btn active" data-filter="all">All (${checks.length})</button>
  <button class="filter-btn" data-filter="fail">Failures (${failCount})</button>
  <button class="filter-btn" data-filter="warn">Warnings (${warnCount})</button>
  <button class="filter-btn" data-filter="pass">Passed (${passCount})</button>
</div>

${domainSectionsHtml}

<footer>
  <span>© ${new Date(timestamp).getFullYear()} GetAgentReady</span>
  <span>Generated ${new Date(timestamp).toLocaleString()}</span>
</footer>

<script>
// Filter buttons
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const f = btn.dataset.filter;
    document.querySelectorAll('.check-row').forEach(row => {
      row.classList.toggle('hidden', f !== 'all' && row.dataset.outcome !== f);
    });
    // Hide empty domain sections
    document.querySelectorAll('.domain-section').forEach(sec => {
      const visible = [...sec.querySelectorAll('.check-row:not(.hidden)')].length;
      sec.classList.toggle('hidden', visible === 0);
    });
  });
});
// Expand/collapse
document.querySelectorAll('.check-row').forEach(row => {
  row.addEventListener('click', () => row.classList.toggle('open'));
});
document.querySelectorAll('.domain-header').forEach(hdr => {
  hdr.addEventListener('click', () => {
    const list = hdr.nextElementSibling;
    list.style.display = list.style.display === 'none' ? '' : 'none';
  });
});
</script>
</body></html>`;
}

function checkRowHtml(check) {
  const icon = OUTCOME_ICON[check.outcome] || '—';
  const color = OUTCOME_COLOR[check.outcome] || '#aaa';
  const weightDots = Array.from({ length: 5 }, (_, i) =>
    `<div class="wdot" style="background:${i < check.weight ? color : 'var(--border)'}"></div>`
  ).join('');
  const remediationHtml = check.remediation
    ? `<div class="remediation">Fix: ${check.remediation}</div>` : '';
  const refHtml = check.ref
    ? `<div class="ref"><a href="${check.ref}" target="_blank">Reference ↗</a></div>` : '';

  return `
    <div class="check-row" data-outcome="${check.outcome}">
      <div class="check-icon" style="background:${color}">${icon}</div>
      <div class="check-body">
        <div class="check-name">${check.name}</div>
        <div class="check-finding">${check.finding || ''}</div>
        <div class="check-detail">
          <div>${check.description || ''}</div>
          ${remediationHtml}
          ${refHtml}
        </div>
      </div>
      <div class="weight-dots">${weightDots}</div>
    </div>`;
}
