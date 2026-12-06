/**
 * Formal White Elephant rules page
 */
import { SEO } from '../components/SEO.jsx';
import { Footer } from '../components/Footer.jsx';
import { RulesContent } from '../components/RulesContent.jsx';
import { RULES_SEO } from '../utils/landingMarketingCopy.js';
import { RULES_FAQS } from '../seo/rulesFaq.js';
import { absoluteUrl } from '../seo/marketingRoutes.js';
import { faqPageJsonLd } from '../seo/jsonLd.js';

export function Rules() {
  return (
    <>
      <SEO
        title={RULES_SEO.rulesTitle}
        description={RULES_SEO.rulesDescription}
        url="/rules"
        jsonLd={faqPageJsonLd(RULES_FAQS, absoluteUrl('/rules'))}
      />
      <RulesContent variant="rules" />
      <Footer />
    </>
  );
}
