import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  FEATURE_CARDS,
  LEGAL_LAST_UPDATED,
  PRIVACY_LAST_UPDATED,
} from '../../utils/landingMarketingCopy.js';

const clientSrc = join(dirname(fileURLToPath(import.meta.url)), '../..');

const rulesSource = readFileSync(join(clientSrc, 'components/RulesContent.jsx'), 'utf8');
const privacySource = readFileSync(join(clientSrc, 'pages/Privacy.jsx'), 'utf8');
const termsSource = readFileSync(join(clientSrc, 'pages/Terms.jsx'), 'utf8');

const AUTO_PILOT_BODY =
  'When the game ends, each winner adds a shipping address right on the end screen for the person mailing the gift. It auto-deletes 30 days later.';

const RULES_AFTER_GAME =
  'After the game, add your shipping address on the end screen so the person mailing your gift can ship it. It auto-deletes 30 days after the game ends.';

const PRIVACY_PER_GAME_RECORD_AFTER_DELETION =
  "After that, we keep one record for each game with only counts, times, and the outcome: how many spots it had and how many were active, whether it finished, was abandoned, was cancelled, or was a test game, and when it was created, started, and ended. It holds no names, emails, game titles, or gift details, it isn't linked to your account, and it isn't visible in the app. We use these records to understand how the Service is used and what it costs to run, and we haven't set an end date for keeping them yet.";

describe('Copywriter shipping / retention strings', () => {
  it('Auto-Pilot Logistics card body', () => {
    const autopilot = FEATURE_CARDS.find((c) => c.title === 'Auto-Pilot Logistics');
    expect(autopilot?.body).toBe(AUTO_PILOT_BODY);
  });

  it('Rules After the game paragraph', () => {
    expect(rulesSource).toContain(RULES_AFTER_GAME);
  });

  it('Privacy Fulfillment Information bullet', () => {
    expect(privacySource).toContain(
      'Shipping addresses you provide for gift fulfillment. The person mailing your gift uses this address to ship. It auto-deletes 30 days after the game ends.',
    );
  });

  it('Privacy With Other Participants bullet', () => {
    expect(privacySource).toContain(
      'Your name and email may be visible to other participants in the same gift exchange party. After the game, the person mailing your gift uses your shipping address to ship. That address auto-deletes 30 days after the game ends.',
    );
  });

  it('Privacy Data Retention: per-game record after 30-day deletion', () => {
    expect(privacySource).toContain(PRIVACY_PER_GAME_RECORD_AFTER_DELETION);
  });

  it('Privacy page renders per-game record paragraph in section 5', async () => {
    const { Privacy } = await import('../../pages/Privacy.jsx');
    render(
      <HelmetProvider>
        <MemoryRouter>
          <Privacy />
        </MemoryRouter>
      </HelmetProvider>,
    );
    expect(screen.getByText(PRIVACY_PER_GAME_RECORD_AFTER_DELETION)).toBeInTheDocument();
    expect(screen.getByText(/Last updated: December 6, 2026/)).toBeInTheDocument();
  });

  it('Privacy Data Retention bullets for game, fulfillment, and gift links', () => {
    expect(privacySource).toContain(
      '<strong>Game and Party Data:</strong> Auto-deletes 30 days after the game ends.',
    );
    expect(privacySource).toContain(
      '<strong>Fulfillment Information (Shipping Addresses):</strong> Auto-deletes 30 days after the game ends.',
    );
    expect(privacySource).toContain(
      '<strong>Gift Links:</strong> Auto-deletes 30 days after the game ends.',
    );
  });

  it('Privacy last updated uses PRIVACY_LAST_UPDATED; Terms still uses shared LEGAL_LAST_UPDATED', () => {
    expect(LEGAL_LAST_UPDATED).toBe('November 11, 2026');
    expect(PRIVACY_LAST_UPDATED).toBe('December 6, 2026');
    expect(privacySource).toContain('Last updated: {PRIVACY_LAST_UPDATED}');
    expect(privacySource).not.toContain('LEGAL_LAST_UPDATED');
    expect(termsSource).toContain('Last updated: {LEGAL_LAST_UPDATED}');
  });

  it('Privacy Data Retention: no 90-day analytics auto-delete bullet; Service Providers analytics sharing remains', () => {
    expect(privacySource).not.toContain(
      '<strong>Analytics and Logs:</strong> Retained for 90 days, then automatically deleted',
    );
    expect(privacySource).toContain(
      'such as hosting, analytics, and email delivery.',
    );
  });

  it('does not retain removed email / sharing / 1-year claims', () => {
    const combined = [rulesSource, privacySource, AUTO_PILOT_BODY].join('\n');
    expect(combined).not.toMatch(/we email/i);
    expect(combined).not.toMatch(/only shared with the person assigned/i);
    expect(combined).not.toMatch(/fulfillment is confirmed/i);
    expect(combined).not.toMatch(/1 year after the game ends/i);
  });
  it('A0: no copy tells players to add an address in their profile or before the game', () => {
    const combined = [rulesSource, privacySource, termsSource, AUTO_PILOT_BODY].join('\n');
    expect(combined).not.toMatch(/in your profile/i);
    expect(combined).not.toMatch(/before the game, (you )?add a shipping address/i);
  });
});
