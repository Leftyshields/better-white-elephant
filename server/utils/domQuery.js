/**
 * Minimal HTML query helper using htmlparser2 + css-select (domutils 4.x compatible).
 */
import { parseDocument } from 'htmlparser2';
import { selectOne, selectAll } from 'css-select';
import { getAttributeValue, getText } from 'domutils';

/**
 * @param {string} html
 */
export function parseHtml(html) {
  const root = parseDocument(html);

  return {
    /**
     * @param {string} selector
     */
    one(selector) {
      return selectOne(selector, root);
    },
    /**
     * @param {string} selector
     */
    all(selector) {
      return selectAll(selector, root);
    },
    /**
     * @param {import('domhandler').Element | null | undefined} el
     * @param {string} name
     */
    attr(el, name) {
      if (!el) return undefined;
      return getAttributeValue(el, name);
    },
    /**
     * @param {import('domhandler').Element | null | undefined} el
     */
    text(el) {
      if (!el) return '';
      return getText(el).trim();
    },
  };
}