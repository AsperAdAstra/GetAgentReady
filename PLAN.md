# GetAgentReady — AI Agent Compatibility Auditor

A Chrome extension that audits any website for AI agent compatibility, producing a 0–100 score across 6 domains — like Lighthouse, but for agents.

## 6 Audit Domains

| Domain | Weight | Checks |
|--------|--------|--------|
| Discoverability | 25% | llms.txt, robots.txt AI directives, sitemap.xml, OpenAPI spec, MCP server |
| Content Parseability | 30% | SSR detection, heading hierarchy, JSON-LD, meta tags, ARIA landmarks, alt text, link text |
| API & Integration | 20% | OpenAPI validity, feed availability, GraphQL |
| Authentication | 5% | OAuth well-known, auth method disclosure, API key docs |
| Agent Policy | 8% | robots.txt AI policy, rate limit headers, freshness signals, CORS, ToS AI clause |
| Interactability | 12% | Form field labeling, stable IDs, form actions, focus management |

## Phase 1 MVP Checks (12 checks)

CHECK-D1: llms.txt presence (weight 5)
CHECK-D2: robots.txt AI agent directives (weight 5)
CHECK-D3: sitemap.xml (weight 4)
CHECK-D4: OpenAPI spec linkage (weight 4)
CHECK-P1: SSR content availability (weight 5)
CHECK-P2: Semantic heading hierarchy (weight 5)
CHECK-P3: JSON-LD / Schema.org (weight 5)
CHECK-P4: Meta tag completeness (weight 4)
CHECK-P5: ARIA landmark roles (weight 4)
CHECK-I1: Form field labeling (weight 5)
CHECK-A2: Feed availability (weight 3)
CHECK-PL2: Rate limiting header disclosure (weight 3)

## Architecture

```
manifest.json           MV3, type:module service worker
background/
  service-worker.js     Network checks, orchestration, badge updates
content/
  content-script.js     DOM data extraction (self-contained, no imports)
audit/
  engine.js             Runs all checks against domData + networkData
  scorer.js             Computes domain + composite scores
  dom-checks.js         DOM analysis functions (called by engine)
  network-checks.js     Network fetch functions (called by service worker)
shared/
  constants.js          CHECK_DEFS, DOMAIN_WEIGHTS, OUTCOME enum
  utils.js              fetchWithTimeout, parseRobotsTxt, countWords
popup/
  popup.html/js/css     Score ring, domain bars, top issues, export
options/
  options.html/js/css   Settings: auto-run, badge, display mode
```

## Scoring

```
domain_score = Σ(weight × outcome_value) / Σ(weight) × 100
composite    = Σ(domain_score × domain_weight)

PASS=1.0  WARN=0.5  FAIL=0.0  N/A excluded
```

Bands: 90–100 Excellent · 70–89 Good · 50–69 Needs Work · 25–49 Poor · 0–24 Critical

## Verification Reference Sites

- stripe.com/docs — expected high score
- anthropic.com — check llms.txt
- CSR-only React app — low P1 score
- No-robots-txt site — D2 fail
