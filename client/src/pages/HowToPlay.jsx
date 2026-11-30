/**
 * How to Play — host/player walkthrough + FAQ (AEO)
 */
import { SEO } from '../components/SEO.jsx';
import { Footer } from '../components/Footer.jsx';
import { RulesContent } from '../components/RulesContent.jsx';
import { RULES_SEO } from '../utils/landingMarketingCopy.js';
import { HOW_TO_FAQS } from '../seo/howToFaq.js';
import { absoluteUrl } from '../seo/marketingRoutes.js';
import { faqPageJsonLd, howToJsonLd } from '../seo/jsonLd.js';

const HOW_TO_STEPS = {
  name: 'How to play virtual White Elephant on StealOrReveal',
  description: RULES_SEO.howToPlayDescription,
  steps: [
    'Create a free game and set the price limit and rules.',
    'Invite guests with a link or party code.',
    'Everyone adds a gift link before or as the call starts.',
    'Play live on Zoom, Teams, or Meet: pick wrapped gifts or steal opened ones.',
    'After the game, winners add shipping addresses for mailing.',
  ],
};

export function HowToPlay() {
  const pageUrl = absoluteUrl('/how-to-play');
  return (
    <>
      <SEO
        title={RULES_SEO.howToPlayTitle}
        description={RULES_SEO.howToPlayDescription}
        url="/how-to-play"
        jsonLd={[faqPageJsonLd(HOW_TO_FAQS, pageUrl), howToJsonLd(HOW_TO_STEPS, pageUrl)]}
      />
      <RulesContent variant="howto" />
      <Footer />
    </>
  );
}
