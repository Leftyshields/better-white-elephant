/**
 * GA4 must not receive party names in page_view page_title on /party/ routes.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useLayoutEffect } from 'react';

// Matches App.jsx PageViewTracker timing so Helmet can set document.title first.

const firebaseAnalyticsMocks = vi.hoisted(() => ({
  logEvent: vi.fn(),
  setDefaultEventParameters: vi.fn(),
  setUserProperties: vi.fn(),
}));

vi.mock('firebase/analytics', () => ({
  logEvent: firebaseAnalyticsMocks.logEvent,
  setDefaultEventParameters: firebaseAnalyticsMocks.setDefaultEventParameters,
  setUserProperties: firebaseAnalyticsMocks.setUserProperties,
}));

vi.mock('../../utils/firebase.js', () => ({
  analytics: {},
  db: {},
  auth: { currentUser: null },
}));

const useAuthMock = vi.fn();
const usePartyMock = vi.fn();
const getDocMock = vi.fn();

vi.mock('../../hooks/useAuth.js', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('../../hooks/useParty.js', () => ({
  useParty: (...args) => usePartyMock(...args),
}));

vi.mock('../../hooks/useOwnSeatStatus.js', () => ({
  useOwnSeatStatus: () => 'not-seated',
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db, ...path) => ({ path: path.join('/') })),
  getDoc: (...args) => getDocMock(...args),
  setDoc: vi.fn(),
  addDoc: vi.fn(),
  collection: vi.fn(),
  updateDoc: vi.fn(),
}));

vi.mock('../../components/PartyLobby.jsx', () => ({
  PartyLobby: () => <div data-testid="party-lobby">Lobby</div>,
}));

vi.mock('../../pages/GameRoom.jsx', () => ({
  GameRoom: () => <div data-testid="game-room">Game</div>,
}));

import { trackPageView } from '../../utils/analytics.js';
import { Party } from '../../pages/Party.jsx';
import { SEO } from '../../components/SEO.jsx';

const { logEvent } = firebaseAnalyticsMocks;

const PARTY_ID = 'analytics-party-id';
const DISTINCTIVE_PARTY_TITLE = 'UltraSecretPartyNameForGaRegression';

function PageViewTracker() {
  const location = useLocation();
  useLayoutEffect(() => {
    let cancelled = false;
    let outerFrame = 0;
    let innerFrame = 0;
    outerFrame = requestAnimationFrame(() => {
      innerFrame = requestAnimationFrame(() => {
        if (!cancelled) {
          trackPageView(location.pathname);
        }
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(outerFrame);
      cancelAnimationFrame(innerFrame);
    };
  }, [location.pathname]);
  return null;
}

function MarketingStubPage({ title }) {
  return (
    <>
      <SEO title={title} description="Marketing page" url="/rules" />
      <h1>{title}</h1>
    </>
  );
}

function pageViewLogCalls() {
  return logEvent.mock.calls.filter((call) => call[1] === 'page_view');
}

function expectSanitizedPageView(params) {
  expect(params.page_title).toBe('Party | StealOrReveal');
  expect(params.page_title).not.toContain(DISTINCTIVE_PARTY_TITLE);
  expect(params.page_location).toMatch(new RegExp(`/party/${PARTY_ID}$`));
  expect(params.page_location).not.toMatch(/[?#]/);
}

describe('party route page_view analytics', () => {
  beforeEach(() => {
    logEvent.mockClear();
    document.title = '';
    getDocMock.mockResolvedValue({ exists: () => false, data: () => undefined });
    useAuthMock.mockReturnValue({ user: null, loading: false, ensureGuestSession: vi.fn() });
    usePartyMock.mockReturnValue({
      party: {
        title: DISTINCTIVE_PARTY_TITLE,
        status: 'LOBBY',
        adminId: 'host-1',
      },
      participants: [],
      loading: false,
      error: null,
    });
  });

  it('does not send party title in page_view after rendering a party route', async () => {
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={[`/party/${PARTY_ID}?invite=1#t=abc`]}>
          <PageViewTracker />
          <Routes>
            <Route path="/party/:partyId" element={<Party />} />
          </Routes>
        </MemoryRouter>
      </HelmetProvider>,
    );

    await waitFor(() => {
      expect(document.title).toContain(DISTINCTIVE_PARTY_TITLE);
    });

    await waitFor(async () => {
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
      expect(pageViewLogCalls().length).toBe(1);
    });

    const logPageViews = pageViewLogCalls();
    expect(logPageViews.length).toBe(1);
    for (const [, , params] of logPageViews) {
      expectSanitizedPageView(params);
    }

  });

  it('sends one normal page_view on a non-party route', async () => {
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/rules']}>
          <PageViewTracker />
          <Routes>
            <Route path="/rules" element={<MarketingStubPage title="Rules" />} />
          </Routes>
        </MemoryRouter>
      </HelmetProvider>,
    );

    await waitFor(async () => {
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
      const logPageViews = pageViewLogCalls();
      expect(logPageViews.length).toBe(1);
      expect(logPageViews[0][2].page_title).toBe('Rules | StealOrReveal');
    });

    const [, , params] = pageViewLogCalls()[0];
    expect(params.page_title).toBe('Rules | StealOrReveal');
    expect(params.page_title).not.toBe('Party | StealOrReveal');
    expect(params.page_location).toMatch(/\/rules$/);
    expect(params.page_location).not.toMatch(/[?#]/);

  });
});