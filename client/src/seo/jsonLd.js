import { SITE_ORIGIN } from './marketingRoutes.js';

export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'StealOrReveal',
    url: SITE_ORIGIN,
    logo: `${SITE_ORIGIN}/og-image.png`,
  };
}

export function webSiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'StealOrReveal',
    url: SITE_ORIGIN,
    description:
      'Free virtual White Elephant (Dirty Santa) gift exchange for remote teams, played live in the browser on your video call.',
  };
}

/**
 * @param {{ question: string, answer: string }[]} faqs
 * @param {string} pageUrl absolute or path — normalized by caller when needed
 */
export function faqPageJsonLd(faqs, pageUrl) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    url: pageUrl,
    mainEntity: faqs.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: answer,
      },
    })),
  };
}

/**
 * @param {{ name: string, description: string, steps: string[] }} howTo
 * @param {string} pageUrl
 */
export function howToJsonLd(howTo, pageUrl) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: howTo.name,
    description: howTo.description,
    url: pageUrl,
    step: howTo.steps.map((text, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      text,
    })),
  };
}
