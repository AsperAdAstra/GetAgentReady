/**
 * GetAgentReady content script — self-contained, no ES module imports.
 * Collects DOM data and responds to GET_DOM_DATA messages from the service worker.
 */

const VAGUE_LINK_TEXTS = new Set([
  'click here', 'here', 'read more', 'learn more', 'this', 'link', 'more',
  'details', 'info', 'page', 'article', 'post', 'download', 'view',
]);

function collectDomData() {
  return {
    url: location.href,
    renderedWordCount: countWords(document.body?.innerText || ''),
    headings: collectHeadings(),
    jsonLd: collectJsonLd(),
    metaTags: collectMetaTags(),
    landmarks: collectLandmarks(),
    forms: collectForms(),
    feedLinks: collectFeedLinks(),
    images: collectImages(),
    links: collectLinks(),
    interactivity: collectInteractivity(),
    // P9 / P10 / P11
    dateSignals: collectDateSignals(),
    copyright: collectCopyrightSignal(),
  };
}

function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function collectHeadings() {
  const headings = [];
  document.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(el => {
    headings.push({
      level: parseInt(el.tagName[1], 10),
      text: (el.innerText || el.textContent || '').trim().slice(0, 100),
    });
  });
  return headings;
}

function collectJsonLd() {
  const blocks = [];
  document.querySelectorAll('script[type="application/ld+json"]').forEach(el => {
    const raw = el.textContent || '';
    let valid = false;
    let types = [];
    let datePublished = null;
    let dateModified = null;
    try {
      const parsed = JSON.parse(raw);
      const ctx = parsed['@context'] || '';
      valid = typeof ctx === 'string' && ctx.includes('schema.org');
      if (valid) {
        const items = Array.isArray(parsed) ? parsed : [parsed];
        types = items.map(i => i['@type']).filter(Boolean).flat();
        for (const item of items) {
          if (item.datePublished && !datePublished) datePublished = item.datePublished;
          if (item.dateModified && !dateModified) dateModified = item.dateModified;
        }
      }
    } catch { /* malformed JSON */ }
    blocks.push({ valid, types, datePublished, dateModified, rawLength: raw.length });
  });
  return blocks;
}

function collectMetaTags() {
  const get = (selector) => {
    const el = document.querySelector(selector);
    return el ? (el.getAttribute('content') || el.getAttribute('href') || '').trim() : null;
  };
  return {
    description: get('meta[name="description"]'),
    ogTitle: get('meta[property="og:title"]'),
    ogDescription: get('meta[property="og:description"]'),
    ogType: get('meta[property="og:type"]'),
    canonical: get('link[rel="canonical"]'),
    // P8: markdown link tag
    markdownLink: get('link[rel="alternate"][type="text/markdown"]'),
    // PL6: robots meta directive (full value, e.g. "noindex,noai,noimageai")
    robotsMeta: get('meta[name="robots"]'),
  };
}

function collectLandmarks() {
  return {
    main: !!(document.querySelector('main') || document.querySelector('[role="main"]')),
    nav: !!(document.querySelector('nav') || document.querySelector('[role="navigation"]')),
    header: !!(document.querySelector('header') || document.querySelector('[role="banner"]')),
    footer: !!(document.querySelector('footer') || document.querySelector('[role="contentinfo"]')),
  };
}

function collectForms() {
  const interactiveSel = 'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), textarea, select';
  const fields = [...document.querySelectorAll(interactiveSel)];
  const formEls = [...document.querySelectorAll('form')];

  let fieldsLabeled = 0;
  const unlabeledSamples = [];

  for (const field of fields) {
    const id = field.id;
    const hasLabelFor = id && document.querySelector(`label[for="${CSS.escape(id)}"]`);
    const hasAriaLabel = field.getAttribute('aria-label')?.trim();
    const hasAriaLabelledBy = field.hasAttribute('aria-labelledby');
    const hasTitle = field.getAttribute('title')?.trim();

    if (hasLabelFor || hasAriaLabel || hasAriaLabelledBy || hasTitle) {
      fieldsLabeled++;
    } else {
      const desc = field.getAttribute('name') || field.getAttribute('placeholder') || field.tagName.toLowerCase();
      if (unlabeledSamples.length < 5) unlabeledSamples.push(desc);
    }
  }

  // For I3: form action discoverability
  const formActions = formEls.map(form => ({
    hasAction: !!form.getAttribute('action'),
    hasMethod: !!form.getAttribute('method'),
    hasSubmit: !!form.querySelector('[type="submit"], button:not([type="reset"]):not([type="button"])'),
    isJsOnly: (form.getAttribute('action') || '').toLowerCase().startsWith('javascript:'),
  }));

  return {
    total: formEls.length,
    fieldsTotal: fields.length,
    fieldsLabeled,
    unlabeledSamples,
    formActions,
  };
}

function collectFeedLinks() {
  const feeds = [];
  document.querySelectorAll('link[rel="alternate"]').forEach(el => {
    const type = el.getAttribute('type') || '';
    if (type.includes('rss') || type.includes('atom')) {
      feeds.push({ type, href: el.getAttribute('href') || '' });
    }
  });
  return feeds;
}

// ── Phase 2 collectors ──

function collectImages() {
  const imgs = [...document.querySelectorAll('img')];
  let nonDecorativeTotal = 0;
  let nonDecorativeWithAlt = 0;
  const missingSamples = [];

  for (const img of imgs) {
    const alt = img.getAttribute('alt');
    const isDecorative = alt === ''; // empty alt intentionally marks decorative images
    if (!isDecorative) {
      nonDecorativeTotal++;
      if (alt && alt.trim()) {
        nonDecorativeWithAlt++;
      } else {
        const src = img.getAttribute('src') || '';
        const label = src.split('/').pop()?.split('?')[0]?.slice(0, 40) || 'img';
        if (missingSamples.length < 5) missingSamples.push(label);
      }
    }
  }
  return { total: imgs.length, nonDecorativeTotal, nonDecorativeWithAlt, missingSamples };
}

function collectLinks() {
  const anchors = [...document.querySelectorAll('a[href]')];
  let vagueCount = 0;
  const vagueSamples = [];
  const authDocLinks = [];
  let tosLink = null;

  const AUTH_PATTERN = /api.?key|authenticat|oauth|credential|getting.?started|developer\.?docs/i;
  const TOS_PATTERN = /terms|tos|legal|privacy.?policy/i;

  for (const a of anchors) {
    const text = (a.innerText || a.textContent || '').trim();
    const textLower = text.toLowerCase();
    const href = a.getAttribute('href') || '';
    const hrefLower = href.toLowerCase();

    // Vague link detection
    if (VAGUE_LINK_TEXTS.has(textLower) || (text.length < 4 && !a.querySelector('img svg'))) {
      vagueCount++;
      if (vagueSamples.length < 3) vagueSamples.push(`"${text}" → ${href.slice(0, 50)}`);
    }

    // Auth doc links for AU3
    if (AUTH_PATTERN.test(hrefLower + ' ' + textLower)) {
      if (authDocLinks.length < 3) authDocLinks.push({ text: text.slice(0, 60), href });
    }

    // ToS link for PL5
    if (!tosLink && TOS_PATTERN.test(hrefLower + ' ' + textLower)) {
      tosLink = href;
    }
  }

  return {
    total: anchors.length,
    vagueCount,
    vagueSamples,
    authDocLinks,
    tosLink,
  };
}

function collectInteractivity() {
  // Duplicate ID check
  const allIds = [...document.querySelectorAll('[id]')].map(el => el.id).filter(Boolean);
  const idCounts = {};
  for (const id of allIds) idCounts[id] = (idCounts[id] || 0) + 1;
  const duplicateIds = Object.entries(idCounts)
    .filter(([, c]) => c > 1)
    .map(([id]) => id)
    .slice(0, 5);

  // Tabindex abuse
  const tabindexAbuse = [...document.querySelectorAll('[tabindex]')]
    .filter(el => {
      const v = parseInt(el.getAttribute('tabindex'), 10);
      return !isNaN(v) && v > 0;
    }).length;

  // Tabindex=-1 abuse (interactive elements removed from tab order)
  const interactiveRemovedFromTabOrder = [...document.querySelectorAll(
    'a[href][tabindex="-1"], button[tabindex="-1"], input[tabindex="-1"], select[tabindex="-1"], textarea[tabindex="-1"]'
  )].length;

  return {
    duplicateIds,
    duplicateIdCount: duplicateIds.length,
    tabindexAbuse,
    interactiveRemovedFromTabOrder,
  };
}

// ── P9: Last updated date ──────────────────────────────────────────────────

function collectDateSignals() {
  // 1. <time datetime="..."> elements anywhere on the page
  const timeEls = [...document.querySelectorAll('time[datetime]')].map(el => ({
    datetime: el.getAttribute('datetime'),
    text: (el.innerText || el.textContent || '').trim().slice(0, 60),
  })).filter(t => /\d{4}/.test(t.datetime));

  // 2. OpenGraph / meta article dates
  const getMetaContent = s => document.querySelector(s)?.getAttribute('content') || null;
  const publishedTime = getMetaContent('meta[property="article:published_time"]');
  const modifiedTime  = getMetaContent('meta[property="article:modified_time"]');

  // 3. Visible labeled-date text (e.g. "Last updated: January 2026")
  const LABEL  = /\b(last\s+updated|updated|modified|published|posted)\s*[:\-–]?\s*/i;
  const DATE   = /\b(\d{4}[-\/]\d{1,2}[-\/]\d{1,2}|\w+\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+\w+\s+\d{4}|\w+\s+\d{4})\b/;
  const COMBINED = new RegExp(LABEL.source + '.*?' + DATE.source, 'i');

  let labeledDate = null;
  const regions = [
    document.querySelector('header'),
    document.querySelector('footer'),
    document.querySelector('[role="contentinfo"]'),
    document.querySelector('main'),
    document.querySelector('article'),
    document.body,
  ].filter(Boolean);
  for (const region of regions) {
    const match = (region.innerText || '').slice(0, 6000).match(COMBINED);
    if (match) { labeledDate = match[0].trim().slice(0, 80); break; }
  }

  return {
    timeElements: timeEls.slice(0, 3),
    publishedTime,
    modifiedTime,
    labeledDate,
  };
}

// ── P11: Copyright notice ──────────────────────────────────────────────────

function collectCopyrightSignal() {
  const COPYRIGHT = /©|\(c\)|copyright/i;
  const YEAR      = /\b(19|20)\d{2}\b/;

  const regions = [
    document.querySelector('footer'),
    document.querySelector('[role="contentinfo"]'),
    document.querySelector('header'),
    document.body,
  ].filter(Boolean);

  for (const region of regions) {
    const text = (region.innerText || region.textContent || '').slice(0, 3000);
    if (COPYRIGHT.test(text) && YEAR.test(text)) {
      const line = text.split('\n').find(l => COPYRIGHT.test(l) && YEAR.test(l));
      const inFooter = region.tagName?.toLowerCase() === 'footer'
        || region.getAttribute('role') === 'contentinfo';
      return { found: true, sample: (line || '').trim().slice(0, 80), inFooter };
    }
  }
  return { found: false, sample: null, inFooter: false };
}

// Listen for messages from the service worker
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'GET_DOM_DATA') {
    try {
      sendResponse({ ok: true, data: collectDomData() });
    } catch (err) {
      sendResponse({ ok: false, error: err.message });
    }
  }
  return false;
});
