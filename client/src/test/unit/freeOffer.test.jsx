import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FREE_CLAIM, FREE_OFFER, FREE_PERIOD, FREE_YEAR } from '../../utils/freeOffer.js';
import { VIRTUAL_WE_FAQS } from '../../seo/virtualWeFaq.js';
import {
  VIRTUAL_WE_FREE,
  VIRTUAL_WE_SEO,
} from '../../utils/landingMarketingCopy.js';
import { webApplicationJsonLd } from '../../seo/jsonLd.js';

const FORBIDDEN = /forever|always free|for life|never charge|no paywall/i;

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');

describe('freeOffer.js', () => {
  it('exports the Dec 6 seasonal free claim', () => {
    expect(FREE_PERIOD).toBe('this holiday season');
    expect(FREE_YEAR).toBe('2026');
    expect(FREE_CLAIM).toBe('free and unlimited this holiday season');
    expect(FREE_OFFER).toEqual({
      price: '0',
      priceCurrency: 'USD',
      description: 'Free and unlimited this holiday season',
      priceValidUntil: null,
    });
  });

  it('has no forbidden forever/always strings in freeOffer.js source', () => {
    const source = readFileSync(join(root, 'src/utils/freeOffer.js'), 'utf8');
    expect(source).not.toMatch(FORBIDDEN);
  });

  it('rejects forbidden paywall language in new SEO copy, FAQ, and JSON-LD', () => {
    const blobs = [
      FREE_CLAIM,
      FREE_OFFER.description,
      VIRTUAL_WE_SEO.description,
      ...VIRTUAL_WE_FREE.paragraphs,
      ...VIRTUAL_WE_FAQS.map((f) => `${f.question} ${f.answer}`),
      JSON.stringify(webApplicationJsonLd({ name: 'StealOrReveal', description: VIRTUAL_WE_SEO.description, url: 'https://stealorreveal.com/virtual-white-elephant' })),
    ];
    for (const text of blobs) {
      expect(text).not.toMatch(FORBIDDEN);
    }
  });

  it('WebApplication JSON-LD uses offer price 0 from freeOffer.js', () => {
    const ld = webApplicationJsonLd({
      name: 'StealOrReveal',
      description: VIRTUAL_WE_SEO.description,
      url: 'https://stealorreveal.com/virtual-white-elephant',
    });
    expect(ld.offers.price).toBe('0');
    expect(ld.offers.priceCurrency).toBe('USD');
    expect(ld.offers.description).toBe(FREE_OFFER.description);
    expect(ld.offers).not.toHaveProperty('priceValidUntil');
  });
});