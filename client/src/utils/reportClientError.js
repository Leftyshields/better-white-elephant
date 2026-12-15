/**
 * Global client error reporting to GA4 (fire-and-forget, never throws).
 */
import { trackError } from './analytics.js';

export { sanitizeErrorMessage } from './sanitizeErrorMessage.js';

function safeTrack(type, message, location) {
  try {
    trackError(type, message, location);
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
    console.error('❌ Global error:', event.error);
    const message = event?.message || event?.error?.message || 'unknown';
    safeTrack('uncaught_error', message, 'window');
  });

  window.addEventListener('unhandledrejection', (event) => {
    console.error('❌ Unhandled promise rejection:', event.reason);
    safeTrack('unhandled_rejection', event?.reason, 'window');
  });
}

/**
 * Use after a caught failure in user actions (never await analytics).
 */
export function reportCaughtActionFailure(errorType, error, location) {
  safeTrack(errorType, error, location);
}