/**
 * Global client error reporting to GA4 (fire-and-forget, never throws).
 */
import { trackError } from './analytics.js';

const MAX_MESSAGE_LENGTH = 200;
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/g;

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
  text = text.replace(EMAIL_RE, '[email]').replace(/\s+/g, ' ').trim();
  if (!text) return 'unknown';
  return text.length > MAX_MESSAGE_LENGTH ? `${text.slice(0, MAX_MESSAGE_LENGTH)}…` : text;
}

function safeTrack(type, message, location) {
  try {
    trackError(type, sanitizeErrorMessage(message), location);
  } catch {
    // Analytics must never surface to the app.
  }
}

/**
 * Attach window error and unhandledrejection listeners (idempotent).
 */
export function installClientErrorReporting() {
  if (typeof window === 'undefined' || window.__sorClientErrorsInstalled) {
    return;
  }
  window.__sorClientErrorsInstalled = true;

  window.addEventListener('error', (event) => {
    const message = event?.message || event?.error?.message || 'unknown';
    safeTrack('uncaught_error', message, 'window');
  });

  window.addEventListener('unhandledrejection', (event) => {
    safeTrack('unhandled_rejection', event?.reason, 'window');
  });
}

/**
 * Use after a caught failure in user actions (never await analytics).
 */
export function reportCaughtActionFailure(errorType, error, location) {
  safeTrack(errorType, error, location);
}