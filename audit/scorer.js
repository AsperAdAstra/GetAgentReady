import { OUTCOME_VALUE, DOMAIN_WEIGHTS, DOMAIN_ORDER, scoreBand } from '../shared/constants.js';

/**
 * Compute domain scores and composite score from check results.
 * Returns { composite, domains: { [domain]: score }, band }
 */
export function computeScores(checks) {
  const byDomain = {};
  for (const check of checks) {
    if (!byDomain[check.domain]) byDomain[check.domain] = [];
    byDomain[check.domain].push(check);
  }

  const domainScores = {};
  for (const domain of DOMAIN_ORDER) {
    const domainChecks = byDomain[domain] || [];
    const applicable = domainChecks.filter(c => c.outcome !== OUTCOME_VALUE && OUTCOME_VALUE[c.outcome] !== null);
    const weightedSum = applicable.reduce((sum, c) => {
      const val = OUTCOME_VALUE[c.outcome];
      return val !== null ? sum + c.weight * val : sum;
    }, 0);
    const maxSum = applicable.reduce((sum, c) => {
      const val = OUTCOME_VALUE[c.outcome];
      return val !== null ? sum + c.weight : sum;
    }, 0);
    domainScores[domain] = maxSum > 0 ? Math.round((weightedSum / maxSum) * 100) : null;
  }

  // Composite: weighted average of domain scores (exclude null domains)
  let weightedComposite = 0;
  let totalWeight = 0;
  for (const domain of DOMAIN_ORDER) {
    const score = domainScores[domain];
    if (score !== null) {
      const w = DOMAIN_WEIGHTS[domain];
      weightedComposite += score * w;
      totalWeight += w;
    }
  }
  const composite = totalWeight > 0 ? Math.round(weightedComposite / totalWeight) : 0;

  return {
    composite,
    domains: domainScores,
    band: scoreBand(composite),
  };
}
