import { CHECK_DEFS } from '../shared/constants.js';
import {
  checkHeadingHierarchy,
  checkJsonLd,
  checkMetaTags,
  checkAriaLandmarks,
  checkFormLabeling,
  checkAltTextCoverage,
  checkLinkDescriptiveness,
  checkStableIds,
  checkFormActions,
  checkFocusManagement,
  checkLastUpdatedDate,
  checkJsonLdDates,
  checkCopyrightNotice,
} from './dom-checks.js';
import {
  checkLlmsTxt,
  checkRobotsTxt,
  checkSitemap,
  checkOpenApiSpec,
  checkFeedAvailability,
  checkRateLimitHeaders,
  checkSsrContent,
  checkMcpServer,
  checkOpenApiValidity,
  checkGraphQL,
  checkOAuthWellKnown,
  checkAuthMethodDisclosure,
  checkApiKeyDocs,
  checkRobotsTxtPolicy,
  checkFreshnessSignals,
  checkCorsPolicy,
  checkTosAiClause,
  checkMarkdownContent,
  checkAiExclusionSignals,
} from './network-checks.js';

/**
 * Run all checks and return an array of check results.
 * domData comes from the content script.
 */
export async function runChecks(domData, url, origin) {
  // Parallel network checks — fire all at once
  const [
    d1, d2Full, d3, d4, d5, p1, p8, a1, a2, a3, au1, au2, pl2, pl3, pl4, pl6,
  ] = await Promise.all([
    checkLlmsTxt(origin),
    checkRobotsTxt(origin),           // returns extra.aiBots used by PL1
    checkSitemap(origin),
    checkOpenApiSpec(origin),
    checkMcpServer(origin),
    checkSsrContent(url, domData.renderedWordCount),
    checkMarkdownContent(url, origin, domData.metaTags?.markdownLink),
    checkOpenApiValidity(origin),
    checkFeedAvailability(origin, domData.feedLinks),
    checkGraphQL(origin),
    checkOAuthWellKnown(origin),
    checkAuthMethodDisclosure(url, domData.links?.authDocLinks),
    checkRateLimitHeaders(url),
    checkFreshnessSignals(url),
    checkCorsPolicy(origin),
    checkAiExclusionSignals(url, domData.metaTags?.robotsMeta),
  ]);

  // PL1 reuses aiBots data from D2 to avoid double-fetching robots.txt
  const pl1 = checkRobotsTxtPolicy(d2Full.extra?.aiBots || []);

  // PL5 and AU3 are pure data checks using domData
  const pl5 = await checkTosAiClause(origin, domData.links?.tosLink);
  const au3 = checkApiKeyDocs(domData.links?.authDocLinks);

  // DOM checks — synchronous
  const d2 = { outcome: d2Full.outcome, finding: d2Full.finding, remediation: d2Full.remediation };
  const p2  = checkHeadingHierarchy(domData.headings);
  const p3  = checkJsonLd(domData.jsonLd);
  const p4  = checkMetaTags(domData.metaTags);
  const p5  = checkAriaLandmarks(domData.landmarks);
  const p6  = checkAltTextCoverage(domData.images);
  const p7  = checkLinkDescriptiveness(domData.links);
  const p9  = checkLastUpdatedDate(domData.dateSignals);
  const p10 = checkJsonLdDates(domData.jsonLd);
  const p11 = checkCopyrightNotice(domData.copyright);
  const i1  = checkFormLabeling(domData.forms);
  const i2  = checkStableIds(domData.interactivity);
  const i3  = checkFormActions(domData.forms);
  const i4  = checkFocusManagement(domData.interactivity);

  const rawResults = [
    { id: 'D1', ...d1 },
    { id: 'D2', ...d2 },
    { id: 'D3', ...d3 },
    { id: 'D4', ...d4 },
    { id: 'D5', ...d5 },
    { id: 'P1', ...p1 },
    { id: 'P2', ...p2 },
    { id: 'P3', ...p3 },
    { id: 'P4', ...p4 },
    { id: 'P5', ...p5 },
    { id: 'P6', ...p6 },
    { id: 'P7', ...p7 },
    { id: 'P8', ...p8 },
    { id: 'P9', ...p9 },
    { id: 'P10', ...p10 },
    { id: 'P11', ...p11 },
    { id: 'A1', ...a1 },
    { id: 'A2', ...a2 },
    { id: 'A3', ...a3 },
    { id: 'AU1', ...au1 },
    { id: 'AU2', ...au2 },
    { id: 'AU3', ...au3 },
    { id: 'PL1', ...pl1 },
    { id: 'PL2', ...pl2 },
    { id: 'PL3', ...pl3 },
    { id: 'PL4', ...pl4 },
    { id: 'PL5', ...pl5 },
    { id: 'PL6', ...pl6 },
    { id: 'I1', ...i1 },
    { id: 'I2', ...i2 },
    { id: 'I3', ...i3 },
    { id: 'I4', ...i4 },
  ];

  // Merge with check definitions (name, domain, weight, description, ref)
  return rawResults.map(r => {
    const def = CHECK_DEFS.find(d => d.id === r.id);
    return { ...def, ...r };
  });
}
