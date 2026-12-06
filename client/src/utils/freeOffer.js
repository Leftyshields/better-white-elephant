/**
 * Single source for the seasonal free claim and structured-data offer (Brian Dec 6).
 */

export const FREE_PERIOD = 'this holiday season';
export const FREE_YEAR = '2026';

/** Visible/meta phrase: "free and unlimited this holiday season" */
export const FREE_CLAIM = `free and unlimited ${FREE_PERIOD}`;

export const FREE_OFFER = {
  price: '0',
  priceCurrency: 'USD',
  description: 'Free and unlimited this holiday season',
  priceValidUntil: null,
};