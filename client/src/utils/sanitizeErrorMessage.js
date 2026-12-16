const MAX_MESSAGE_LENGTH = 200;
/** Cap before regex work so pathological strings cannot freeze the tab (N6). */
const MAX_SANITIZE_INPUT_LENGTH = 1000;
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const URL_RE = /https?:\/\/\S+/gi;
const TOKEN_LIKE_RE = /[A-Za-z0-9_-]{24,}/g;

/** Strip common PII patterns and cap length for analytics. */
export function sanitizeErrorMessage(input) {
  if (input == null) return 'unknown';
  let text = '';
  if (typeof input === 'string') {
    text = input;
  } else if (input instanceof Error) {
    text = input.message || input.name || 'Error';
  } else {
    try {
      text = String(input);
    } catch {
      return 'unknown';
    }
  }
  if (text.length > MAX_SANITIZE_INPUT_LENGTH) {
    text = text.slice(0, MAX_SANITIZE_INPUT_LENGTH);
  }
  text = text
    .replace(EMAIL_RE, '[email]')
    .replace(URL_RE, '[url]')
    .replace(TOKEN_LIKE_RE, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return 'unknown';
  return text.length > MAX_MESSAGE_LENGTH ? `${text.slice(0, MAX_MESSAGE_LENGTH)}…` : text;
}