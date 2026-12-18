/**
 * Party create must succeed even when analytics localStorage throws (PR 179 UX).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { PartyModalProvider } from '../../contexts/PartyModalContext.jsx';
import { Home } from '../../pages/Home.jsx';
import { LANDING_COPY, SIGNED_IN_COPY } from '../../utils/landingMarketingCopy.js';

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

const { onSnapshot, authState, createPartyWithInviteToken, navigate, GOOGLE_USER } = vi.hoisted(() => {
  const user = {
    uid: 'host-uid',
    email: 'host@example.com',
    displayName: 'Host',
    isAnonymous: false,
    providerData: [{ providerId: 'google.com' }],
  };
  return {
    onSnapshot: vi.fn(),
    authState: { user },
    GOOGLE_USER: user,
    createPartyWithInviteToken: vi.fn(),
    navigate: vi.fn(),
  };
});

vi.mock('../../hooks/useAuth.js', () => ({
  useAuth: () => ({
    user: authState.user,
    loading: false,
    signInWithGoogle: vi.fn(),
  }),
}));

vi.mock('../../utils/partyInvite.js', () => ({
  createPartyWithInviteToken: (...args) => createPartyWithInviteToken(...args),
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    collection: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
    query: vi.fn((ref) => ({ path: ref.path })),
    where: vi.fn(),
    orderBy: vi.fn(),
    collectionGroup: vi.fn(),
    doc: vi.fn((...args) => ({ path: args.join('/') })),
    addDoc: vi.fn(),
    setDoc: vi.fn(),
    updateDoc: vi.fn(),
    getDoc: vi.fn(),
    getDocs: vi.fn(),
    deleteDoc: vi.fn(),
    onSnapshot,
  };
});

function partyDoc({ id, ...data }) {
  return {
    id,
    data: () => ({
      status: 'LOBBY',
      adminId: authState.user?.uid,
      participantCount: 1,
      createdAt: { toDate: () => new Date('2026-01-01') },
      ...data,
    }),
  };
}

function captureAdminListener() {
  const admin = { onNext: null };
  onSnapshot.mockImplementation((ref, onNext) => {
    if (ref.path === 'parties') admin.onNext = onNext;
    return vi.fn();
  });
  return admin;
}

function renderHome() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/']}>
        <PartyModalProvider>
          <Home />
        </PartyModalProvider>
      </MemoryRouter>
    </HelmetProvider>,
  );
}

function phoneCreateButton() {
  return screen
    .queryAllByRole('button', { name: LANDING_COPY.primaryCta })
    .find((b) => b.className.includes('md:hidden'));
}

describe('Home create party when localStorage throws', () => {
  beforeEach(() => {
    onSnapshot.mockReset();
    navigate.mockReset();
    createPartyWithInviteToken.mockReset();
    createPartyWithInviteToken.mockResolvedValue('new-party-id');
    authState.user = GOOGLE_USER;
    firebaseAnalyticsMocks.logEvent.mockClear();

    const deny = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: deny, setItem: deny, removeItem: deny });

    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('still completes create (navigate, no failure alert) after analytics runs', async () => {
    const admin = captureAdminListener();
    renderHome();
    await waitFor(() => expect(admin.onNext).toEqual(expect.any(Function)));
    act(() => {
      admin.onNext({ docs: [partyDoc({ id: 'p1', title: 'Existing' })] });
    });

    await screen.findByText('Existing');
    fireEvent.click(phoneCreateButton());
    const title = await screen.findByPlaceholderText(SIGNED_IN_COPY.partyPlaceholder);
    fireEvent.change(title, { target: { value: 'New game' } });
    fireEvent.click(screen.getByRole('button', { name: SIGNED_IN_COPY.createSubmit }));

    await waitFor(() => {
      expect(createPartyWithInviteToken).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith('/party/new-party-id');
    });

    const partyPayload = createPartyWithInviteToken.mock.calls[0][2];
    expect(partyPayload.config).toMatchObject({
      maxSteals: 3,
      returnToStart: false,
      priceLimit: null,
    });

    expect(window.alert).not.toHaveBeenCalledWith(expect.stringContaining('Failed to create party'));
    expect(screen.queryByPlaceholderText(SIGNED_IN_COPY.partyPlaceholder)).toBeNull();
  });
});