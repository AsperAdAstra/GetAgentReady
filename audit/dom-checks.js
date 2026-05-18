import { OUTCOME } from '../shared/constants.js';

// ── P9 / P10 / P11 checks ──

/**
 * CHECK-P9: Last updated date visible on the page
 */
export function checkLastUpdatedDate(dateSignals) {
  if (!dateSignals) return { outcome: OUTCOME.NA, finding: 'No date signal data.', remediation: null };
  const { timeElements, publishedTime, modifiedTime, labeledDate } = dateSignals;

  if (modifiedTime) {
    const d = new Date(modifiedTime);
    const label = isNaN(d) ? modifiedTime : d.toLocaleDateString();
    return {
      outcome: OUTCOME.PASS,
      finding: `article:modified_time meta tag present: ${label}.`,
      remediation: null,
    };
  }
  if (labeledDate) {
    return {
      outcome: OUTCOME.PASS,
      finding: `Labeled date text found: "${labeledDate}".`,
      remediation: null,
    };
  }
  if (timeElements.length > 0) {
    return {
      outcome: OUTCOME.WARN,
      finding: `${timeElements.length} <time> element(s) found but none clearly labeled as "last updated" or "modified".`,
      remediation: 'Wrap your update date in <time datetime="YYYY-MM-DD"> and precede it with visible text like "Last updated:" so agents can associate the label with the value.',
    };
  }
  if (publishedTime) {
    return {
      outcome: OUTCOME.WARN,
      finding: `article:published_time found (${publishedTime.slice(0, 10)}) but no modification date — agents cannot tell if content is stale.`,
      remediation: 'Add article:modified_time and a visible "Last updated" date so agents know whether the content has changed since publication.',
    };
  }
  return {
    outcome: OUTCOME.FAIL,
    finding: 'No last-updated or publication date found on the page.',
    remediation: 'Add a visible "Last updated: [date]" line (ideally in the header or footer) and wrap it in a <time datetime="YYYY-MM-DD"> element. Agents use this to assess content freshness.',
  };
}

/**
 * CHECK-P10: JSON-LD datePublished / dateModified fields
 */
export function checkJsonLdDates(jsonLd) {
  if (!jsonLd || jsonLd.length === 0) {
    return {
      outcome: OUTCOME.FAIL,
      finding: 'No JSON-LD found — datePublished/dateModified cannot be checked.',
      remediation: 'Add JSON-LD structured data with datePublished and dateModified fields.',
    };
  }
  const valid = jsonLd.filter(b => b.valid);
  if (valid.length === 0) {
    return {
      outcome: OUTCOME.FAIL,
      finding: 'JSON-LD blocks found but none are valid Schema.org.',
      remediation: 'Fix JSON-LD validity (see CHECK-P3) then add datePublished and dateModified fields.',
    };
  }

  const hasPublished = valid.some(b => b.datePublished);
  const hasModified  = valid.some(b => b.dateModified);
  const pubVal  = valid.find(b => b.datePublished)?.datePublished;
  const modVal  = valid.find(b => b.dateModified)?.dateModified;

  if (hasPublished && hasModified) {
    return {
      outcome: OUTCOME.PASS,
      finding: `datePublished (${String(pubVal).slice(0, 10)}) and dateModified (${String(modVal).slice(0, 10)}) both present in JSON-LD.`,
      remediation: null,
    };
  }
  if (hasModified) {
    return {
      outcome: OUTCOME.WARN,
      finding: `dateModified present (${String(modVal).slice(0, 10)}) but datePublished is missing.`,
      remediation: 'Add "datePublished" to your JSON-LD block alongside dateModified.',
    };
  }
  if (hasPublished) {
    return {
      outcome: OUTCOME.WARN,
      finding: `datePublished present (${String(pubVal).slice(0, 10)}) but dateModified is missing — agents cannot detect stale content.`,
      remediation: 'Add "dateModified" to your JSON-LD block and keep it updated whenever content changes.',
    };
  }
  return {
    outcome: OUTCOME.FAIL,
    finding: 'JSON-LD present but neither datePublished nor dateModified found.',
    remediation: 'Add "datePublished" and "dateModified" (ISO 8601 format) to your Schema.org JSON-LD block.',
  };
}

/**
 * CHECK-P11: Copyright notice with year
 */
export function checkCopyrightNotice(copyright) {
  if (!copyright) return { outcome: OUTCOME.NA, finding: 'No copyright data collected.', remediation: null };

  if (copyright.found && copyright.inFooter) {
    return {
      outcome: OUTCOME.PASS,
      finding: `Copyright notice in footer: "${copyright.sample}".`,
      remediation: null,
    };
  }
  if (copyright.found) {
    return {
      outcome: OUTCOME.WARN,
      finding: `Copyright notice found ("${copyright.sample}") but not in a <footer> or role="contentinfo" element.`,
      remediation: 'Move the copyright notice into your <footer> element so agents reliably locate it.',
    };
  }
  return {
    outcome: OUTCOME.FAIL,
    finding: 'No copyright notice (© + year) found on the page.',
    remediation: 'Add a copyright notice (e.g. © 2026 Your Company) to the page footer. It signals content ownership and age to agents and summarisation tools.',
  };
}

// ── Phase 2 DOM checks ──

/**
 * CHECK-P6: Alt text coverage
 */
export function checkAltTextCoverage(images) {
  if (!images || images.nonDecorativeTotal === 0) {
    return { outcome: OUTCOME.NA, finding: 'No non-decorative images found.', remediation: null };
  }
  const { nonDecorativeTotal, nonDecorativeWithAlt, missingSamples } = images;
  const coverage = nonDecorativeWithAlt / nonDecorativeTotal;
  const pct = Math.round(coverage * 100);
  const samples = missingSamples?.length ? ` Missing examples: ${missingSamples.slice(0, 3).join(', ')}.` : '';

  if (coverage === 1) {
    return { outcome: OUTCOME.PASS, finding: `All ${nonDecorativeTotal} non-decorative images have alt text.`, remediation: null };
  }
  if (coverage >= 0.8) {
    return { outcome: OUTCOME.WARN, finding: `${nonDecorativeWithAlt}/${nonDecorativeTotal} images have alt text (${pct}%).${samples}`, remediation: 'Add descriptive alt attributes to the remaining images.' };
  }
  return { outcome: OUTCOME.FAIL, finding: `Only ${nonDecorativeWithAlt}/${nonDecorativeTotal} images have alt text (${pct}%).${samples}`, remediation: 'Add descriptive alt attributes to all content images. Agents use alt text to understand image content.' };
}

/**
 * CHECK-P7: Link descriptiveness
 */
export function checkLinkDescriptiveness(links) {
  if (!links || links.total === 0) {
    return { outcome: OUTCOME.NA, finding: 'No links found on this page.', remediation: null };
  }
  const { total, vagueCount, vagueSamples } = links;
  const samples = vagueSamples?.length ? ` Examples: ${vagueSamples.join('; ')}.` : '';

  if (vagueCount === 0) {
    return { outcome: OUTCOME.PASS, finding: `All ${total} links use descriptive text.`, remediation: null };
  }
  const pct = Math.round((vagueCount / total) * 100);
  if (vagueCount <= 3 && pct < 10) {
    return { outcome: OUTCOME.WARN, finding: `${vagueCount} vague link(s) found (${pct}% of ${total}).${samples}`, remediation: 'Replace vague link text ("click here", "read more") with descriptive labels.' };
  }
  return { outcome: OUTCOME.FAIL, finding: `${vagueCount} vague link(s) found (${pct}% of ${total} links).${samples}`, remediation: 'Replace vague link text with descriptive text. Agents use link text to decide whether to follow a link.' };
}

/**
 * CHECK-I2: Stable element IDs
 */
export function checkStableIds(interactivity) {
  if (!interactivity) return { outcome: OUTCOME.NA, finding: 'No interactivity data.', remediation: null };
  const { duplicateIdCount, duplicateIds } = interactivity;
  if (duplicateIdCount === 0) {
    return { outcome: OUTCOME.PASS, finding: 'No duplicate IDs found in the DOM.', remediation: null };
  }
  return { outcome: OUTCOME.FAIL, finding: `${duplicateIdCount} duplicate ID(s) found: ${duplicateIds.slice(0, 3).join(', ')}.`, remediation: 'Ensure all id attributes are unique within the page. Agents use IDs as stable selectors.' };
}

/**
 * CHECK-I3: Form action discoverability
 */
export function checkFormActions(forms) {
  if (!forms || forms.total === 0) {
    return { outcome: OUTCOME.NA, finding: 'No forms found on this page.', remediation: null };
  }
  const { formActions } = forms;
  if (!formActions || formActions.length === 0) return { outcome: OUTCOME.NA, finding: 'No form data available.', remediation: null };

  const jsOnly = formActions.filter(f => f.isJsOnly).length;
  const noSubmit = formActions.filter(f => !f.hasSubmit).length;
  const noMethod = formActions.filter(f => !f.hasMethod).length;

  if (jsOnly > 0) {
    return { outcome: OUTCOME.FAIL, finding: `${jsOnly} form(s) use javascript: action — agents cannot submit these natively.`, remediation: 'Use a proper action URL and method="post/get". Avoid javascript: form actions.' };
  }
  if (noSubmit > 0) {
    return { outcome: OUTCOME.WARN, finding: `${noSubmit} form(s) have no native submit button.`, remediation: 'Add a <button type="submit"> or <input type="submit"> to each form.' };
  }
  if (noMethod > 0) {
    return { outcome: OUTCOME.WARN, finding: `${noMethod} form(s) are missing an explicit method attribute.`, remediation: 'Add method="post" or method="get" to all <form> elements.' };
  }
  return { outcome: OUTCOME.PASS, finding: `All ${forms.total} form(s) have action, method, and submit mechanism.`, remediation: null };
}

/**
 * CHECK-I4: Focus management
 */
export function checkFocusManagement(interactivity) {
  if (!interactivity) return { outcome: OUTCOME.NA, finding: 'No interactivity data.', remediation: null };
  const { tabindexAbuse } = interactivity;
  if (tabindexAbuse === 0) {
    return { outcome: OUTCOME.PASS, finding: 'No tabindex > 0 found — natural DOM order is used.', remediation: null };
  }
  if (tabindexAbuse <= 3) {
    return { outcome: OUTCOME.WARN, finding: `${tabindexAbuse} element(s) use tabindex > 0 — this creates a brittle explicit tab order.`, remediation: 'Remove positive tabindex values and rely on DOM order. Agents follow tab order programmatically.' };
  }
  return { outcome: OUTCOME.FAIL, finding: `${tabindexAbuse} elements use tabindex > 0 — widespread positive tabindex disrupts agent navigation.`, remediation: 'Remove all positive tabindex values. Structure your DOM so natural order is the correct tab order.' };
}

/**
 * CHECK-P2: Semantic heading hierarchy
 */
export function checkHeadingHierarchy(headings) {
  if (!headings || headings.length === 0) {
    return {
      outcome: OUTCOME.FAIL,
      finding: 'No headings found on the page.',
      remediation: 'Use a single <h1> for the page title, then <h2> for sections, <h3> for subsections.',
    };
  }
  const h1s = headings.filter(h => h.level === 1);
  if (h1s.length === 0) {
    return {
      outcome: OUTCOME.FAIL,
      finding: 'No <h1> found.',
      remediation: 'Add a single <h1> element for the page title.',
    };
  }
  const issues = [];
  if (h1s.length > 1) issues.push(`${h1s.length} <h1> elements (should be exactly 1)`);

  let prevLevel = 1;
  for (const h of headings) {
    if (h.level > prevLevel + 1) {
      issues.push(`Skipped from h${prevLevel} to h${h.level} (before: "${h.text.slice(0, 40)}")`);
    }
    prevLevel = h.level;
  }

  if (issues.length === 0) {
    return {
      outcome: OUTCOME.PASS,
      finding: `Heading structure valid: 1× h1, ${headings.length} total headings, no skipped levels.`,
      remediation: null,
    };
  }
  return {
    outcome: OUTCOME.WARN,
    finding: `Heading issues: ${issues.join('; ')}.`,
    remediation: 'Ensure a single <h1>, use heading levels sequentially without skipping.',
  };
}

/**
 * CHECK-P3: JSON-LD / Schema.org structured data
 */
export function checkJsonLd(jsonLdBlocks) {
  if (!jsonLdBlocks || jsonLdBlocks.length === 0) {
    return {
      outcome: OUTCOME.FAIL,
      finding: 'No JSON-LD structured data found.',
      remediation: 'Add <script type="application/ld+json"> with Schema.org vocabulary. Even a basic Organization or WebPage block helps agents understand your content.',
    };
  }
  const valid = jsonLdBlocks.filter(b => b.valid);
  if (valid.length === 0) {
    return {
      outcome: OUTCOME.WARN,
      finding: `${jsonLdBlocks.length} JSON-LD block(s) found but none are valid Schema.org.`,
      remediation: 'Ensure @context is "https://schema.org" and @type is a recognised Schema.org type.',
    };
  }
  const types = valid.flatMap(b => b.types).filter(Boolean);
  return {
    outcome: OUTCOME.PASS,
    finding: `${valid.length} valid JSON-LD block(s) found. Types: ${types.join(', ') || 'unknown'}.`,
    remediation: null,
  };
}

/**
 * CHECK-P4: Meta tag completeness
 */
export function checkMetaTags(metaTags) {
  const checks = {
    description: metaTags.description && metaTags.description.length > 10,
    ogTitle: metaTags.ogTitle && metaTags.ogTitle.length > 5,
    ogDescription: metaTags.ogDescription && metaTags.ogDescription.length > 10,
    canonical: !!metaTags.canonical,
  };
  const passed = Object.values(checks).filter(Boolean).length;
  const total = Object.keys(checks).length;

  if (passed === total) {
    return {
      outcome: OUTCOME.PASS,
      finding: 'All key meta tags present: description, og:title, og:description, canonical.',
      remediation: null,
    };
  }
  const missing = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
  if (passed >= 2) {
    return {
      outcome: OUTCOME.WARN,
      finding: `${passed}/${total} meta tags present. Missing: ${missing.join(', ')}.`,
      remediation: `Add the missing tags: ${missing.join(', ')}.`,
    };
  }
  return {
    outcome: OUTCOME.FAIL,
    finding: `Only ${passed}/${total} meta tags present. Missing: ${missing.join(', ')}.`,
    remediation: 'Add <meta name="description">, Open Graph tags (og:title, og:description), and <link rel="canonical">.',
  };
}

/**
 * CHECK-P5: ARIA landmark roles
 */
export function checkAriaLandmarks(landmarks) {
  const present = Object.entries(landmarks).filter(([, v]) => v).map(([k]) => k);
  const missing = Object.entries(landmarks).filter(([, v]) => !v).map(([k]) => k);

  if (landmarks.main && landmarks.nav && (landmarks.header || landmarks.footer)) {
    return {
      outcome: OUTCOME.PASS,
      finding: `Key landmarks present: ${present.join(', ')}.`,
      remediation: null,
    };
  }
  if (landmarks.main) {
    return {
      outcome: OUTCOME.WARN,
      finding: `<main> present but missing: ${missing.join(', ')}.`,
      remediation: `Add semantic landmark elements: ${missing.map(m => `<${m}>`).join(', ')}.`,
    };
  }
  return {
    outcome: OUTCOME.FAIL,
    finding: 'No ARIA landmark elements found (no <main>, <nav>, <header>, or <footer>).',
    remediation: 'Use semantic HTML5 landmark elements (<main>, <nav>, <header>, <footer>) so agents can identify page regions.',
  };
}

/**
 * CHECK-I1: Form field labeling
 */
export function checkFormLabeling(forms) {
  if (!forms || forms.fieldsTotal === 0) {
    return {
      outcome: OUTCOME.NA,
      finding: 'No interactive form fields found on this page.',
      remediation: null,
    };
  }
  const { fieldsTotal, fieldsLabeled, unlabeledSamples } = forms;
  const coverage = fieldsLabeled / fieldsTotal;

  if (coverage === 1) {
    return {
      outcome: OUTCOME.PASS,
      finding: `All ${fieldsTotal} form fields have programmatic labels.`,
      remediation: null,
    };
  }
  const pct = Math.round(coverage * 100);
  const sampleText = unlabeledSamples && unlabeledSamples.length > 0
    ? ` Unlabeled examples: ${unlabeledSamples.slice(0, 3).join(', ')}.`
    : '';
  if (coverage >= 0.8) {
    return {
      outcome: OUTCOME.WARN,
      finding: `${fieldsLabeled}/${fieldsTotal} fields labeled (${pct}%).${sampleText}`,
      remediation: 'Add label[for], aria-label, or aria-labelledby to all form inputs.',
    };
  }
  return {
    outcome: OUTCOME.FAIL,
    finding: `Only ${fieldsLabeled}/${fieldsTotal} fields labeled (${pct}%).${sampleText}`,
    remediation: 'Add <label for="id"> elements or aria-label attributes to all form inputs. This is how AI agents identify what to fill in a form.',
  };
}
