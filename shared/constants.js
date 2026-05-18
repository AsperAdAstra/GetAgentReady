export const OUTCOME = Object.freeze({
  PASS: 'pass',
  WARN: 'warn',
  FAIL: 'fail',
  NA: 'na',
});

export const OUTCOME_VALUE = { pass: 1.0, warn: 0.5, fail: 0.0, na: null };

export const DOMAINS = Object.freeze({
  DISCOVERABILITY: 'discoverability',
  PARSEABILITY: 'parseability',
  API: 'api',
  AUTH: 'auth',
  POLICY: 'policy',
  INTERACTABILITY: 'interactability',
});

export const DOMAIN_WEIGHTS = {
  discoverability: 0.25,
  parseability: 0.30,
  api: 0.20,
  auth: 0.05,
  policy: 0.08,
  interactability: 0.12,
};

export const DOMAIN_LABELS = {
  discoverability: 'Discoverability',
  parseability: 'Content Parseability',
  api: 'API & Integration',
  auth: 'Authentication',
  policy: 'Agent Policy',
  interactability: 'Interactability',
};

export const DOMAIN_ORDER = [
  'discoverability',
  'parseability',
  'api',
  'auth',
  'policy',
  'interactability',
];

export const CHECK_DEFS = [
  {
    id: 'D1', domain: 'discoverability', weight: 5,
    name: 'llms.txt',
    description: 'Primary AI discoverability file for agents to understand what the site offers.',
    ref: 'https://llmstxt.org/',
  },
  {
    id: 'D2', domain: 'discoverability', weight: 5,
    name: 'robots.txt AI directives',
    description: 'Explicit policy for AI crawlers (GPTBot, ClaudeBot, PerplexityBot, etc.).',
    ref: 'https://developer.mozilla.org/en-US/docs/Glossary/Robots.txt',
  },
  {
    id: 'D3', domain: 'discoverability', weight: 4,
    name: 'sitemap.xml',
    description: 'Machine-readable list of URLs for agent discovery.',
    ref: 'https://www.sitemaps.org/protocol.html',
  },
  {
    id: 'D4', domain: 'discoverability', weight: 4,
    name: 'OpenAPI spec',
    description: 'Machine-readable API documentation linked from the page.',
    ref: 'https://spec.openapis.org/oas/latest.html',
  },
  {
    id: 'P1', domain: 'parseability', weight: 5,
    name: 'SSR content',
    description: 'Content available in static HTML without JavaScript execution.',
    ref: 'https://web.dev/rendering-on-the-web/',
  },
  {
    id: 'P2', domain: 'parseability', weight: 5,
    name: 'Heading hierarchy',
    description: 'Single h1, no skipped heading levels — primary navigation signal for agents.',
    ref: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/Heading_Elements',
  },
  {
    id: 'P3', domain: 'parseability', weight: 5,
    name: 'JSON-LD structured data',
    description: 'Schema.org vocabulary for machine-readable content understanding.',
    ref: 'https://schema.org/',
  },
  {
    id: 'P4', domain: 'parseability', weight: 4,
    name: 'Meta tag completeness',
    description: 'description, og:title, og:description, and canonical URL.',
    ref: 'https://ogp.me/',
  },
  {
    id: 'P5', domain: 'parseability', weight: 4,
    name: 'ARIA landmarks',
    description: 'Semantic landmark elements (main, nav, header, footer) for programmatic navigation.',
    ref: 'https://www.w3.org/WAI/ARIA/apg/patterns/landmarks/',
  },
  {
    id: 'A2', domain: 'api', weight: 3,
    name: 'Feed availability',
    description: 'RSS/Atom feed lets agents track content changes without crawling.',
    ref: 'https://www.rssboard.org/rss-specification',
  },
  {
    id: 'PL2', domain: 'policy', weight: 3,
    name: 'Rate limiting headers',
    description: 'X-RateLimit-* or Retry-After headers allow agents to self-throttle.',
    ref: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/',
  },
  {
    id: 'I1', domain: 'interactability', weight: 5,
    name: 'Form field labeling',
    description: 'All form fields have programmatic labels (label[for], aria-label, aria-labelledby).',
    ref: 'https://www.w3.org/WAI/tutorials/forms/labels/',
  },

  // Phase 2 checks
  {
    id: 'D5', domain: 'discoverability', weight: 3,
    name: 'MCP server',
    description: 'Model Context Protocol server discoverable via /.well-known/mcp or meta tag.',
    ref: 'https://modelcontextprotocol.io/',
  },
  {
    id: 'P6', domain: 'parseability', weight: 3,
    name: 'Alt text coverage',
    description: 'Non-decorative images in content regions have descriptive alt attributes.',
    ref: 'https://www.w3.org/WAI/tutorials/images/',
  },
  {
    id: 'P7', domain: 'parseability', weight: 3,
    name: 'Link descriptiveness',
    description: 'Links use descriptive text rather than "click here" or "read more".',
    ref: 'https://www.w3.org/WAI/WCAG21/Understanding/link-purpose-in-context.html',
  },
  {
    id: 'A1', domain: 'api', weight: 4,
    name: 'OpenAPI spec validity',
    description: 'Discovered OpenAPI spec is valid 3.x with documented paths and schemas.',
    ref: 'https://spec.openapis.org/oas/latest.html',
  },
  {
    id: 'A3', domain: 'api', weight: 1,
    name: 'GraphQL introspection',
    description: 'GraphQL endpoint presence and introspection availability.',
    ref: 'https://graphql.org/learn/introspection/',
  },
  {
    id: 'AU1', domain: 'auth', weight: 2,
    name: 'OAuth/OIDC well-known',
    description: '/.well-known/openid-configuration or oauth-authorization-server endpoint present.',
    ref: 'https://openid.net/specs/openid-connect-discovery-1_0.html',
  },
  {
    id: 'AU2', domain: 'auth', weight: 2,
    name: 'Auth method disclosure',
    description: 'WWW-Authenticate header or API auth documentation discoverable from page.',
    ref: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/WWW-Authenticate',
  },
  {
    id: 'AU3', domain: 'auth', weight: 2,
    name: 'API key documentation',
    description: 'API key or credentials documentation reachable within one hop from this page.',
    ref: 'https://swagger.io/docs/specification/authentication/',
  },
  {
    id: 'PL1', domain: 'policy', weight: 5,
    name: 'AI bot policy direction',
    description: 'robots.txt policy explicitly allows or blocks AI crawlers (informational).',
    ref: 'https://developer.mozilla.org/en-US/docs/Glossary/Robots.txt',
  },
  {
    id: 'PL3', domain: 'policy', weight: 2,
    name: 'Content freshness signals',
    description: 'Last-Modified and/or ETag headers enable agents to use conditional GETs.',
    ref: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Conditional_requests',
  },
  {
    id: 'PL4', domain: 'policy', weight: 2,
    name: 'CORS policy',
    description: 'CORS headers on API endpoints allow browser-based agent access.',
    ref: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS',
  },
  {
    id: 'PL5', domain: 'policy', weight: 1,
    name: 'ToS AI clause',
    description: 'Terms of Service contain explicit language about AI/automated access.',
    ref: 'https://en.wikipedia.org/wiki/Terms_of_service',
  },
  {
    id: 'I2', domain: 'interactability', weight: 1,
    name: 'Stable element IDs',
    description: 'Interactive elements have unique, stable IDs — no duplicate IDs in the DOM.',
    ref: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/id',
  },
  {
    id: 'I3', domain: 'interactability', weight: 3,
    name: 'Form action discoverability',
    description: 'Forms have explicit action and method attributes with a native submit mechanism.',
    ref: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/form',
  },
  {
    id: 'I4', domain: 'interactability', weight: 1,
    name: 'Focus management',
    description: 'No tabindex > 0 abuse; interactive elements are keyboard-accessible.',
    ref: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/tabindex',
  },

  {
    id: 'P9', domain: 'parseability', weight: 3,
    name: 'Last updated date',
    description: 'A visible "last updated" or publication date helps agents assess content freshness without fetching headers.',
    ref: 'https://schema.org/dateModified',
  },
  {
    id: 'P10', domain: 'parseability', weight: 3,
    name: 'JSON-LD date fields',
    description: 'datePublished and/or dateModified in structured data give agents a machine-readable freshness signal.',
    ref: 'https://schema.org/dateModified',
  },
  {
    id: 'P11', domain: 'parseability', weight: 2,
    name: 'Copyright notice',
    description: 'A copyright notice with year signals content ownership and age — useful context for agents citing or summarising content.',
    ref: 'https://schema.org/copyrightYear',
  },

  // New checks
  {
    id: 'P8', domain: 'parseability', weight: 4,
    name: 'Markdown content',
    description: 'Page exposes a Markdown version via link tag, content negotiation, .md URL, or /llms-full.txt — far easier for agents to parse than HTML.',
    ref: 'https://llmstxt.org/',
  },
  {
    id: 'PL6', domain: 'policy', weight: 2,
    name: 'AI exclusion signals',
    description: 'noai/noimageai directives in <meta name="robots"> or X-Robots-Tag header — informational: signals whether the site has opted out of AI training.',
    ref: 'https://www.metatags.org/all-meta-tags/robots/',
  },
];

export const SCORE_BANDS = [
  { min: 90, label: 'Excellent', color: '#0cce6b' },
  { min: 70, label: 'Good', color: '#4caf50' },
  { min: 50, label: 'Needs Work', color: '#ffa400' },
  { min: 25, label: 'Poor', color: '#ff6b35' },
  { min: 0,  label: 'Critical', color: '#ff4444' },
];

export function scoreBand(score) {
  return SCORE_BANDS.find(b => score >= b.min) || SCORE_BANDS[SCORE_BANDS.length - 1];
}
