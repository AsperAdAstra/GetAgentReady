export async function fetchWithTimeout(url, options = {}, timeoutMs = 3000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

export function countWords(text) {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function extractOrigin(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Parse robots.txt into an array of {userAgent, rules: [{directive, path}]}
 */
export function parseRobotsTxt(text) {
  const groups = [];
  let current = null;
  for (const raw of text.split('\n')) {
    const line = raw.split('#')[0].trim();
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();
    if (key === 'user-agent') {
      if (!current || current.rules.length > 0) {
        current = { userAgents: [value], rules: [] };
        groups.push(current);
      } else {
        current.userAgents.push(value);
      }
    } else if (current && (key === 'allow' || key === 'disallow')) {
      current.rules.push({ directive: key, path: value });
    }
  }
  return groups;
}

const AI_BOTS = [
  'gptbot', 'chatgpt-user', 'claudebot', 'anthropic-ai',
  'perplexitybot', 'ccbot', 'applebot-extended', 'googlebot-extended',
  'bytespider', 'amazonbot', 'diffbot', 'omgili', 'facebookbot',
];

export function findAiBotRules(robotsGroups) {
  const found = [];
  for (const group of robotsGroups) {
    for (const ua of group.userAgents) {
      if (AI_BOTS.includes(ua.toLowerCase())) {
        const isDisallowAll = group.rules.some(r => r.directive === 'disallow' && (r.path === '/' || r.path === ''));
        const isAllowAll = group.rules.some(r => r.directive === 'allow' && r.path === '/') && !isDisallowAll;
        found.push({
          bot: ua,
          policy: isDisallowAll ? 'blocked' : isAllowAll ? 'allowed' : 'partial',
          rules: group.rules,
        });
      }
    }
  }
  return found;
}

export function isValidJsonLd(text) {
  try {
    const parsed = JSON.parse(text);
    const ctx = parsed['@context'] || '';
    return typeof ctx === 'string' && (ctx.includes('schema.org') || ctx.includes('json-ld.org'));
  } catch {
    return false;
  }
}

export function getJsonLdTypes(text) {
  try {
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    return items.map(i => i['@type']).filter(Boolean);
  } catch {
    return [];
  }
}
