import { OUTCOME } from '../shared/constants.js';
import {
  fetchWithTimeout,
  countWords,
  parseRobotsTxt,
  findAiBotRules,
  isValidJsonLd,
  getJsonLdTypes,
} from '../shared/utils.js';

/**
 * CHECK-D1: llms.txt presence and validity
 */
export async function checkLlmsTxt(origin) {
  try {
    const res = await fetchWithTimeout(`${origin}/llms.txt`, { method: 'GET' });
    if (!res.ok) {
      return {
        outcome: OUTCOME.FAIL,
        finding: `No llms.txt found (HTTP ${res.status}).`,
        remediation: 'Create /llms.txt following the llmstxt.org specification. This is the primary signal AI agents use to understand your site.',
      };
    }
    const text = await res.text();
    if (!text.trim()) {
      return {
        outcome: OUTCOME.WARN,
        finding: 'llms.txt exists but is empty.',
        remediation: 'Populate /llms.txt with your site description and key resource links per the llmstxt.org spec.',
      };
    }
    const hasHeading = /^#\s+/m.test(text);
    const hasBlockquote = /^>\s+/m.test(text);
    if (!hasHeading && !hasBlockquote) {
      return {
        outcome: OUTCOME.WARN,
        finding: 'llms.txt exists but appears malformed — no spec-compliant headings or block quotes.',
        remediation: 'Structure /llms.txt with a top-level # heading and > block quote sections per llmstxt.org.',
      };
    }
    return {
      outcome: OUTCOME.PASS,
      finding: 'llms.txt found and appears well-formed.',
      remediation: null,
    };
  } catch {
    return {
      outcome: OUTCOME.FAIL,
      finding: 'llms.txt fetch failed (timeout or network error).',
      remediation: 'Ensure /llms.txt is accessible. See llmstxt.org for the specification.',
    };
  }
}

/**
 * CHECK-D2: robots.txt AI agent directives
 */
export async function checkRobotsTxt(origin) {
  try {
    const res = await fetchWithTimeout(`${origin}/robots.txt`, { method: 'GET' });
    if (!res.ok) {
      return {
        outcome: OUTCOME.FAIL,
        finding: `No robots.txt found (HTTP ${res.status}).`,
        remediation: 'Add a /robots.txt with explicit User-agent blocks for AI crawlers (GPTBot, ClaudeBot, PerplexityBot).',
        extra: { aiBots: [] },
      };
    }
    const text = await res.text();
    const groups = parseRobotsTxt(text);
    const aiBots = findAiBotRules(groups);
    if (aiBots.length === 0) {
      return {
        outcome: OUTCOME.WARN,
        finding: 'robots.txt found but contains no AI-specific User-agent blocks.',
        remediation: 'Add explicit User-agent entries for GPTBot, ClaudeBot, and PerplexityBot with Allow or Disallow rules.',
        extra: { aiBots: [] },
      };
    }
    const botSummary = aiBots.map(b => `${b.bot}: ${b.policy}`).join(', ');
    return {
      outcome: OUTCOME.PASS,
      finding: `AI-specific bot rules found: ${botSummary}.`,
      remediation: null,
      extra: { aiBots },
    };
  } catch {
    return {
      outcome: OUTCOME.FAIL,
      finding: 'robots.txt fetch failed (timeout or network error).',
      remediation: 'Ensure /robots.txt is accessible and includes AI crawler directives.',
      extra: { aiBots: [] },
    };
  }
}

/**
 * CHECK-D3: sitemap.xml presence
 */
export async function checkSitemap(origin) {
  try {
    const res = await fetchWithTimeout(`${origin}/sitemap.xml`, { method: 'GET' });
    if (!res.ok) {
      return {
        outcome: OUTCOME.FAIL,
        finding: `No sitemap.xml found (HTTP ${res.status}).`,
        remediation: 'Add /sitemap.xml and reference it from robots.txt with a Sitemap: directive.',
      };
    }
    const text = await res.text();
    const hasUrls = /<url>/i.test(text) || /<sitemap>/i.test(text);
    const hasLastmod = /<lastmod>/i.test(text);
    if (!hasUrls) {
      return {
        outcome: OUTCOME.WARN,
        finding: 'sitemap.xml found but appears to have no <url> entries.',
        remediation: 'Populate sitemap.xml with <url> entries including <loc> and <lastmod>.',
      };
    }
    if (!hasLastmod) {
      return {
        outcome: OUTCOME.WARN,
        finding: 'sitemap.xml found but <lastmod> dates are missing.',
        remediation: 'Add <lastmod> to sitemap entries so agents can prioritise fresh content.',
      };
    }
    return {
      outcome: OUTCOME.PASS,
      finding: 'sitemap.xml found with URLs and lastmod dates.',
      remediation: null,
    };
  } catch {
    return {
      outcome: OUTCOME.FAIL,
      finding: 'sitemap.xml fetch failed (timeout or network error).',
      remediation: 'Ensure /sitemap.xml is accessible and contains <url> entries.',
    };
  }
}

/**
 * CHECK-D4: OpenAPI / Swagger spec linkage
 * Takes domData to check for <link rel="describedby"> found by content script
 */
export async function checkOpenApiSpec(origin, feedLinks = []) {
  const wellKnownPaths = [
    '/.well-known/openapi.json',
    '/.well-known/openapi.yaml',
    '/openapi.json',
    '/swagger.json',
    '/api-docs',
    '/api/openapi.json',
  ];

  for (const path of wellKnownPaths) {
    try {
      const res = await fetchWithTimeout(`${origin}${path}`, { method: 'GET' });
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        const text = await res.text();
        const isJson = ct.includes('json') || text.trimStart().startsWith('{');
        if (isJson) {
          try {
            const spec = JSON.parse(text);
            const version = spec.openapi || spec.swagger;
            if (version) {
              const isV3 = version.startsWith('3');
              return {
                outcome: OUTCOME.PASS,
                finding: `OpenAPI ${version} spec found at ${path}.`,
                remediation: null,
              };
            }
          } catch { /* not valid JSON */ }
        }
        return {
          outcome: OUTCOME.WARN,
          finding: `Possible API spec at ${path} but could not parse as OpenAPI.`,
          remediation: 'Ensure the file is valid OpenAPI 3.x JSON and includes an "openapi" version field.',
        };
      }
    } catch { /* timeout, skip */ }
  }

  return {
    outcome: OUTCOME.FAIL,
    finding: 'No OpenAPI/Swagger spec discoverable via well-known paths or link headers.',
    remediation: 'Publish an OpenAPI 3.x spec and link it from the page head: <link rel="describedby" href="/openapi.json">.',
  };
}

/**
 * CHECK-A2: Feed availability
 * Takes feedLinks array from domData (RSS/Atom links found in <head>)
 */
export async function checkFeedAvailability(origin, feedLinks = []) {
  if (feedLinks.length > 0) {
    const firstHref = feedLinks[0].href;
    const feedUrl = firstHref.startsWith('http') ? firstHref : `${origin}${firstHref}`;
    try {
      const res = await fetchWithTimeout(feedUrl, { method: 'HEAD' });
      if (res.ok) {
        return {
          outcome: OUTCOME.PASS,
          finding: `Feed found: ${firstHref} (${feedLinks[0].type}).`,
          remediation: null,
        };
      }
      return {
        outcome: OUTCOME.WARN,
        finding: `Feed linked in HTML (${firstHref}) but returns HTTP ${res.status}.`,
        remediation: 'Fix the feed URL in the <link rel="alternate"> tag or ensure the feed endpoint is accessible.',
      };
    } catch {
      return {
        outcome: OUTCOME.WARN,
        finding: `Feed linked in HTML (${firstHref}) but could not be reached.`,
        remediation: 'Ensure the feed URL is publicly accessible.',
      };
    }
  }

  // Try common paths
  const commonPaths = ['/feed', '/rss.xml', '/atom.xml', '/feed.xml', '/rss', '/blog/feed'];
  for (const path of commonPaths) {
    try {
      const res = await fetchWithTimeout(`${origin}${path}`, { method: 'HEAD' });
      if (res.ok) {
        return {
          outcome: OUTCOME.WARN,
          finding: `Feed exists at ${path} but is not linked in page HTML.`,
          remediation: `Add <link rel="alternate" type="application/rss+xml" href="${path}"> to your page <head>.`,
        };
      }
    } catch { /* skip */ }
  }

  return {
    outcome: OUTCOME.NA,
    finding: 'No RSS/Atom feed discovered. N/A if this is not a content-publishing site.',
    remediation: 'If your site publishes articles, add an RSS/Atom feed and link it from <head>.',
  };
}

/**
 * CHECK-PL2: Rate limiting header disclosure
 */
export async function checkRateLimitHeaders(url) {
  try {
    const res = await fetchWithTimeout(url, { method: 'HEAD' });
    const headers = [...res.headers.entries()].map(([k]) => k.toLowerCase());
    const rateLimitHeaders = headers.filter(h =>
      h.startsWith('x-ratelimit') || h === 'retry-after' || h.startsWith('ratelimit-')
    );
    if (rateLimitHeaders.length > 0) {
      return {
        outcome: OUTCOME.PASS,
        finding: `Rate limit headers present: ${rateLimitHeaders.join(', ')}.`,
        remediation: null,
      };
    }
    return {
      outcome: OUTCOME.WARN,
      finding: 'No rate limiting headers (X-RateLimit-*, Retry-After) found on the page response.',
      remediation: 'Add X-RateLimit-Limit and X-RateLimit-Remaining headers to API responses so agents can self-throttle.',
    };
  } catch {
    return {
      outcome: OUTCOME.WARN,
      finding: 'Could not fetch page headers to check rate limiting.',
      remediation: 'Add X-RateLimit-Limit and X-RateLimit-Remaining to API responses.',
    };
  }
}

// ── Phase 2 network checks ──

/**
 * CHECK-D5: MCP server discoverability
 */
export async function checkMcpServer(origin) {
  const paths = ['/.well-known/mcp', '/.well-known/mcp.json'];
  for (const path of paths) {
    try {
      const res = await fetchWithTimeout(`${origin}${path}`, { method: 'GET' });
      if (res.ok) {
        return { outcome: OUTCOME.PASS, finding: `MCP server manifest found at ${path}.`, remediation: null };
      }
    } catch { /* timeout */ }
  }
  return {
    outcome: OUTCOME.FAIL,
    finding: 'No MCP server manifest found at /.well-known/mcp.',
    remediation: 'Expose an MCP server manifest at /.well-known/mcp to let AI agents discover and use your capabilities via the Model Context Protocol.',
  };
}

/**
 * CHECK-A1: OpenAPI spec validity (companion to D4)
 */
export async function checkOpenApiValidity(origin) {
  const paths = [
    '/.well-known/openapi.json', '/.well-known/openapi.yaml',
    '/openapi.json', '/swagger.json', '/api-docs',
  ];
  for (const path of paths) {
    try {
      const res = await fetchWithTimeout(`${origin}${path}`, { method: 'GET' });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') || '';
      const text = await res.text();
      if (!text.trimStart().startsWith('{') && !ct.includes('json') && !ct.includes('yaml')) continue;
      try {
        const spec = JSON.parse(text);
        const version = spec.openapi || spec.swagger;
        if (!version) return { outcome: OUTCOME.WARN, finding: 'OpenAPI doc found but missing version field.', remediation: 'Add "openapi": "3.x.x" to your spec.' };
        if (!version.startsWith('3')) return { outcome: OUTCOME.WARN, finding: `Swagger 2.x spec found — consider upgrading to OpenAPI 3.x.`, remediation: 'Migrate to OpenAPI 3.x for richer schema support.' };
        const pathCount = Object.keys(spec.paths || {}).length;
        const hasSchemas = Object.values(spec.paths || {}).some(p =>
          Object.values(p).some(op => op.requestBody || (op.responses && Object.values(op.responses).some(r => r.content)))
        );
        if (pathCount === 0) return { outcome: OUTCOME.WARN, finding: 'OpenAPI 3.x found but no paths defined.', remediation: 'Add path definitions to your OpenAPI spec.' };
        if (!hasSchemas) return { outcome: OUTCOME.WARN, finding: `OpenAPI 3.x with ${pathCount} paths but no request/response schemas.`, remediation: 'Add requestBody and response content schemas to your path operations.' };
        return { outcome: OUTCOME.PASS, finding: `Valid OpenAPI ${version} with ${pathCount} paths and schemas.`, remediation: null };
      } catch { continue; }
    } catch { /* timeout */ }
  }
  return { outcome: OUTCOME.NA, finding: 'No OpenAPI spec found — see D4 check for discoverability.', remediation: null };
}

/**
 * CHECK-A3: GraphQL introspection
 */
export async function checkGraphQL(origin) {
  const endpoints = ['/graphql', '/api/graphql', '/query'];
  for (const path of endpoints) {
    try {
      const res = await fetchWithTimeout(`${origin}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: '{ __typename }' }),
      }, 3000);
      if (res.ok) {
        const data = await res.json();
        if (data?.data) return { outcome: OUTCOME.PASS, finding: `GraphQL endpoint found at ${path} with introspection enabled.`, remediation: null };
        if (data?.errors) return { outcome: OUTCOME.WARN, finding: `GraphQL endpoint at ${path} found but introspection may be disabled.`, remediation: null };
      }
    } catch { /* timeout or not graphql */ }
  }
  return { outcome: OUTCOME.NA, finding: 'No GraphQL endpoint detected.', remediation: null };
}

/**
 * CHECK-AU1: OAuth/OIDC well-known endpoint
 */
export async function checkOAuthWellKnown(origin) {
  const paths = ['/.well-known/openid-configuration', '/.well-known/oauth-authorization-server'];
  for (const path of paths) {
    try {
      const res = await fetchWithTimeout(`${origin}${path}`, { method: 'GET' });
      if (res.ok) {
        try {
          const data = await res.json();
          if (data.issuer || data.authorization_endpoint || data.token_endpoint) {
            return { outcome: OUTCOME.PASS, finding: `OAuth/OIDC well-known endpoint found at ${path}.`, remediation: null };
          }
        } catch { /* not JSON */ }
        return { outcome: OUTCOME.WARN, finding: `Well-known endpoint found at ${path} but response is not valid OIDC/OAuth metadata.`, remediation: 'Ensure the endpoint returns valid OpenID Connect discovery metadata.' };
      }
    } catch { /* timeout */ }
  }
  return { outcome: OUTCOME.NA, finding: 'No OAuth/OIDC well-known endpoint found.', remediation: null };
}

/**
 * CHECK-AU2: Auth method disclosure
 */
export async function checkAuthMethodDisclosure(url, authDocLinks = []) {
  try {
    const res = await fetchWithTimeout(url, { method: 'HEAD' });
    const wwwAuth = res.headers.get('www-authenticate');
    if (wwwAuth) {
      return { outcome: OUTCOME.PASS, finding: `WWW-Authenticate header present: "${wwwAuth.slice(0, 80)}".`, remediation: null };
    }
  } catch { /* timeout */ }

  if (authDocLinks.length > 0) {
    return { outcome: OUTCOME.WARN, finding: `Auth documentation linked from page (${authDocLinks[0].text.slice(0, 50)}) but no WWW-Authenticate header.`, remediation: 'Add a WWW-Authenticate header to protected resources for machine-readable auth discovery.' };
  }
  return { outcome: OUTCOME.FAIL, finding: 'No auth method disclosure found (no WWW-Authenticate header, no auth docs linked).', remediation: 'Add WWW-Authenticate headers to protected endpoints and link auth documentation from your pages.' };
}

/**
 * CHECK-AU3: API key documentation (DOM-only)
 */
export function checkApiKeyDocs(authDocLinks = []) {
  if (authDocLinks.length > 0) {
    return { outcome: OUTCOME.PASS, finding: `API/auth documentation linked: "${authDocLinks[0].text.slice(0, 60)}".`, remediation: null };
  }
  return { outcome: OUTCOME.WARN, finding: 'No API key or authentication documentation linked from this page.', remediation: 'Link to your API authentication docs from your main pages so agents can discover how to authenticate.' };
}

/**
 * CHECK-PL1: robots.txt AI bot policy direction (uses D2's aiBots data)
 */
export function checkRobotsTxtPolicy(aiBots = []) {
  if (aiBots.length === 0) {
    return { outcome: OUTCOME.WARN, finding: 'No AI-specific bot policies found in robots.txt.', remediation: 'Add explicit User-agent blocks for AI crawlers to declare your access policy.' };
  }
  const allowed = aiBots.filter(b => b.policy === 'allowed');
  const blocked = aiBots.filter(b => b.policy === 'blocked');
  const partial = aiBots.filter(b => b.policy === 'partial');

  if (blocked.length > 0 && allowed.length === 0) {
    const names = blocked.map(b => b.bot).join(', ');
    return { outcome: OUTCOME.WARN, finding: `AI crawlers explicitly blocked: ${names}. Agents respecting robots.txt cannot access this site.`, remediation: null };
  }
  if (allowed.length > 0) {
    const names = allowed.map(b => b.bot).join(', ');
    return { outcome: OUTCOME.PASS, finding: `AI crawlers explicitly allowed: ${names}.`, remediation: null };
  }
  return { outcome: OUTCOME.WARN, finding: `Mixed AI bot policy: ${partial.length} with partial rules.`, remediation: 'Clarify AI bot access with explicit Allow or Disallow rules.' };
}

/**
 * CHECK-PL3: Content freshness signals
 */
export async function checkFreshnessSignals(url) {
  try {
    const res = await fetchWithTimeout(url, { method: 'HEAD' });
    const lastMod = res.headers.get('last-modified');
    const etag = res.headers.get('etag');
    if (lastMod && etag) return { outcome: OUTCOME.PASS, finding: `Last-Modified and ETag present (${lastMod}).`, remediation: null };
    if (lastMod) return { outcome: OUTCOME.PASS, finding: `Last-Modified present (${lastMod}).`, remediation: null };
    if (etag) return { outcome: OUTCOME.PASS, finding: `ETag present (${etag.slice(0, 40)}).`, remediation: null };
    return { outcome: OUTCOME.WARN, finding: 'No Last-Modified or ETag headers — agents cannot use conditional GETs.', remediation: 'Return Last-Modified and/or ETag headers so agents can check for changes efficiently.' };
  } catch {
    return { outcome: OUTCOME.WARN, finding: 'Could not fetch headers to check freshness signals.', remediation: null };
  }
}

/**
 * CHECK-PL4: CORS policy
 */
export async function checkCorsPolicy(origin) {
  try {
    const res = await fetchWithTimeout(origin, {
      method: 'OPTIONS',
      headers: { 'Origin': 'https://agent.example.com', 'Access-Control-Request-Method': 'GET' },
    });
    const acao = res.headers.get('access-control-allow-origin');
    const acam = res.headers.get('access-control-allow-methods');
    if (acao) {
      return { outcome: OUTCOME.PASS, finding: `CORS configured: Access-Control-Allow-Origin: ${acao.slice(0, 60)}.`, remediation: null };
    }
    return { outcome: OUTCOME.WARN, finding: 'No CORS headers returned for preflight request — browser-based agents may be blocked.', remediation: 'Add Access-Control-Allow-Origin headers to API endpoints.' };
  } catch {
    return { outcome: OUTCOME.WARN, finding: 'Could not check CORS policy.', remediation: null };
  }
}

/**
 * CHECK-PL5: ToS AI clause
 */
export async function checkTosAiClause(origin, tosLink) {
  if (!tosLink) {
    return { outcome: OUTCOME.WARN, finding: 'No Terms of Service link found on this page.', remediation: 'Add a link to your Terms of Service so agents can discover your AI access policy.' };
  }
  const tosUrl = tosLink.startsWith('http') ? tosLink : `${origin}${tosLink}`;
  try {
    const res = await fetchWithTimeout(tosUrl, { method: 'GET' });
    if (!res.ok) return { outcome: OUTCOME.WARN, finding: `ToS linked but unreachable (HTTP ${res.status}).`, remediation: null };
    const text = await res.text();
    const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const AI_TERMS = /artificial intelligence|automated|scraping|bot\b|machine learning|\bai\b|llm|large language/i;
    const matches = plain.match(new RegExp(AI_TERMS.source + '.{0,120}', 'gi')) || [];
    if (matches.length > 0) {
      return { outcome: OUTCOME.PASS, finding: `ToS contains AI/automation language: "…${matches[0].slice(0, 100).trim()}…"`, remediation: null };
    }
    return { outcome: OUTCOME.WARN, finding: 'ToS found but no AI/automation-specific language detected.', remediation: 'Add a section to your Terms of Service clarifying your policy on AI crawling and automated access.' };
  } catch {
    return { outcome: OUTCOME.WARN, finding: 'ToS link found but could not be fetched.', remediation: null };
  }
}

/**
 * CHECK-P8: Markdown content for agents
 * Tries four strategies in order: link tag, content negotiation, .md URL, /llms-full.txt
 */
export async function checkMarkdownContent(url, origin, markdownLink) {
  // 1. <link rel="alternate" type="text/markdown"> in DOM
  if (markdownLink) {
    const markdownUrl = markdownLink.startsWith('http') ? markdownLink : `${origin}${markdownLink}`;
    try {
      const res = await fetchWithTimeout(markdownUrl, { method: 'HEAD' });
      if (res.ok) {
        return {
          outcome: OUTCOME.PASS,
          finding: `Markdown version linked via <link rel="alternate">: ${markdownLink}.`,
          remediation: null,
        };
      }
    } catch { /* unreachable */ }
  }

  // 2. Content negotiation: Accept: text/markdown
  try {
    const res = await fetchWithTimeout(url, {
      method: 'GET',
      headers: { 'Accept': 'text/markdown, text/plain;q=0.5, */*;q=0.1' },
    });
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('markdown')) {
        return {
          outcome: OUTCOME.PASS,
          finding: 'Server returns markdown when requested via Accept: text/markdown.',
          remediation: null,
        };
      }
      // Check if response body looks like markdown even under text/plain
      if (ct.includes('text/plain')) {
        const text = await res.text();
        if (/^#{1,6}\s+/m.test(text.slice(0, 1000))) {
          return {
            outcome: OUTCOME.PASS,
            finding: 'Server returns markdown-formatted text/plain via content negotiation.',
            remediation: null,
          };
        }
      }
    }
  } catch { /* timeout */ }

  // 3. Try {url}.md — common in GitHub Pages, Docusaurus, VitePress, etc.
  try {
    // Strip trailing slash, query string, hash before appending .md
    const cleanUrl = url.split('?')[0].split('#')[0].replace(/\/$/, '');
    if (!cleanUrl.endsWith('.md')) {
      const mdUrl = `${cleanUrl}.md`;
      const res = await fetchWithTimeout(mdUrl, { method: 'HEAD' });
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        // Accept markdown, text/plain, or octet-stream (GitHub raw)
        if (!ct.includes('html')) {
          return {
            outcome: OUTCOME.PASS,
            finding: `Markdown version available at ${mdUrl.replace(origin, '')} (${ct.split(';')[0].trim()}).`,
            remediation: null,
          };
        }
      }
    }
  } catch { /* timeout */ }

  // 4. /llms-full.txt — site-wide LLM-optimised content file
  try {
    const res = await fetchWithTimeout(`${origin}/llms-full.txt`, { method: 'HEAD' });
    if (res.ok) {
      return {
        outcome: OUTCOME.WARN,
        finding: '/llms-full.txt present (site-wide LLM content) but no per-page markdown version found.',
        remediation: 'For documentation pages, also expose per-page markdown via <link rel="alternate" type="text/markdown" href="page.md"> or a .md URL equivalent.',
      };
    }
  } catch { /* timeout */ }

  return {
    outcome: OUTCOME.FAIL,
    finding: 'No markdown content discoverable (no link tag, content negotiation, .md URL, or /llms-full.txt).',
    remediation: 'Expose a markdown version so agents can read clean content without parsing HTML. Options: add <link rel="alternate" type="text/markdown" href="/page.md">, serve .md URLs, or publish /llms-full.txt.',
  };
}

/**
 * CHECK-PL6: AI exclusion signals (noai / noimageai meta directives)
 * Informational: surfaces whether the site has opted out of AI training.
 * PASS = no exclusion signals (AI access permitted)
 * WARN = exclusion directive found (agents should be aware)
 */
export async function checkAiExclusionSignals(url, robotsMeta) {
  const AI_EXCLUSION = /\b(noai|noimageai|noaimagetraining|ai-no-training)\b/i;

  // 1. DOM: <meta name="robots" content="...,noai,...">
  if (robotsMeta && AI_EXCLUSION.test(robotsMeta)) {
    const matched = robotsMeta.match(AI_EXCLUSION)?.[0] || 'noai';
    return {
      outcome: OUTCOME.WARN,
      finding: `AI exclusion directive in <meta name="robots">: "${matched}". Agents should respect this training-exclusion signal.`,
      remediation: null,
    };
  }

  // 2. HTTP: X-Robots-Tag response header
  try {
    const res = await fetchWithTimeout(url, { method: 'HEAD' });
    const xRobotsTag = res.headers.get('x-robots-tag') || '';
    if (xRobotsTag && AI_EXCLUSION.test(xRobotsTag)) {
      const matched = xRobotsTag.match(AI_EXCLUSION)?.[0] || 'noai';
      return {
        outcome: OUTCOME.WARN,
        finding: `AI exclusion directive in X-Robots-Tag header: "${matched}". Agents should respect this training-exclusion signal.`,
        remediation: null,
      };
    }
    // No exclusion signals — site permits AI access
    return {
      outcome: OUTCOME.PASS,
      finding: 'No AI exclusion signals (noai, noimageai) found in meta tags or X-Robots-Tag header.',
      remediation: null,
    };
  } catch {
    if (robotsMeta && !AI_EXCLUSION.test(robotsMeta)) {
      return { outcome: OUTCOME.PASS, finding: 'No AI exclusion signals in meta robots. (Could not check X-Robots-Tag header.)', remediation: null };
    }
    return { outcome: OUTCOME.NA, finding: 'Could not check AI exclusion headers.', remediation: null };
  }
}

/**
 * CHECK-P1: SSR content availability
 * Fetches the page HTML directly (no JS) and compares word count to rendered count.
 */
export async function checkSsrContent(url, renderedWordCount) {
  try {
    const res = await fetchWithTimeout(url, {
      method: 'GET',
      headers: { 'User-Agent': 'GetAgentReadyAuditor/1.0 (no-js check)' },
    });
    if (!res.ok) {
      return {
        outcome: OUTCOME.WARN,
        finding: `Could not fetch static page HTML (HTTP ${res.status}).`,
        remediation: null,
      };
    }
    const html = await res.text();
    // Strip HTML tags to get text content
    const staticText = html.replace(/<script[\s\S]*?<\/script>/gi, '')
                            .replace(/<style[\s\S]*?<\/style>/gi, '')
                            .replace(/<[^>]+>/g, ' ')
                            .replace(/\s+/g, ' ');
    const staticWords = countWords(staticText);
    if (renderedWordCount === 0) {
      return { outcome: OUTCOME.NA, finding: 'Could not determine rendered word count.', remediation: null };
    }
    const ratio = staticWords / renderedWordCount;
    if (ratio >= 0.8) {
      return {
        outcome: OUTCOME.PASS,
        finding: `Static HTML contains ~${Math.round(ratio * 100)}% of rendered content (${staticWords} vs ${renderedWordCount} words).`,
        remediation: null,
      };
    }
    if (ratio >= 0.3) {
      return {
        outcome: OUTCOME.WARN,
        finding: `Partial SSR: static HTML has ~${Math.round(ratio * 100)}% of rendered content (${staticWords} vs ${renderedWordCount} words).`,
        remediation: 'Consider full SSR or SSG so agents fetching page HTML without JS see the complete content.',
      };
    }
    return {
      outcome: OUTCOME.FAIL,
      finding: `CSR-only: static HTML has only ~${Math.round(ratio * 100)}% of rendered content (${staticWords} vs ${renderedWordCount} words). Agents see an empty shell.`,
      remediation: 'Implement server-side rendering (SSR) or static site generation (SSG). Agents using HTTP GET without JS will see almost no content.',
    };
  } catch {
    return {
      outcome: OUTCOME.WARN,
      finding: 'Could not fetch static HTML for SSR comparison.',
      remediation: 'Ensure pages are server-rendered for agent compatibility.',
    };
  }
}
