import { SITE_ORIGIN } from './marketingRoutes.js';
import { FREE_OFFER } from '../utils/freeOffer.js';

export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'StealOrReveal',
    url: SITE_ORIGIN,
    logo: `${SITE_ORIGIN}/og-card.png`,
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

/**
 * @param {{ name: string, description: string, url: string, offer?: typeof FREE_OFFER }} params
 */
export function webApplicationJsonLd({ name, description, url, offer = FREE_OFFER }) {
  const offers = {
    '@type': 'Offer',
    price: offer.price,
    priceCurrency: offer.priceCurrency,
    description: offer.description,
    availability: 'https://schema.org/InStock',
  };
  if (offer.priceValidUntil != null) {
    offers.priceValidUntil = offer.priceValidUntil;
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name,
    url,
    description,
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    offers,
  };
}
