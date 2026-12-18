/**
 * Host pre-game participant removal must log GA4 without blocking removal.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PartyLobby } from '../../components/PartyLobby.jsx';

const HOST_UID = 'host-uid';
const NAMED_GUEST = 'guest-named';
const UNNAMED_GUEST = 'guest-unnamed';
const PARTY_ID = 'party-pregame-remove';

const useAuthMock = vi.fn();
const usePartyMock = vi.fn();
const apiRequestMock = vi.fn();
const removeParticipantSeatMock = vi.fn();
const trackParticipantRemovedPregameMock = vi.fn();

vi.mock('../../hooks/useAuth.js', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('../../hooks/useParty.js', () => ({
  useParty: (partyId) => usePartyMock(partyId),
}));

vi.mock('../../hooks/useGameSocket.js', () => ({
  useGameSocket: () => ({ socket: null }),
}));

vi.mock('../../components/PartyManagement.jsx', () => ({
  PartyManagement: () => <div data-testid="party-management-stub" />,
}));

vi.mock('../../components/dev/SimulationControls.jsx', () => ({
  SimulationControls: () => null,
}));

vi.mock('../../utils/partyInvite.js', async () => {
  const actual = await vi.importActual('../../utils/partyInvite.js');
  return {
    ...actual,
    removeParticipantSeat: (...args) => removeParticipantSeatMock(...args),
  };
});

vi.mock('../../utils/analytics.js', () => ({
  trackSubmitGift: vi.fn(),
  trackStartGame: vi.fn(),
  trackInviteSent: vi.fn(),
  trackParticipantJoin: vi.fn(),
  trackError: vi.fn(),
  trackGameAbandoned: vi.fn(),
  trackParticipantRemovedPregame: (...args) => trackParticipantRemovedPregameMock(...args),
  minutesVsScheduled: vi.fn(() => null),
}));

vi.mock('../../utils/api.js', () => ({
  apiRequest: (...args) => apiRequestMock(...args),
  scrapeGiftUrl: vi.fn(),
  postPartyCode: vi.fn().mockResolvedValue({ ok: true, status: 200, body: { code: 'KX7P4MRB', token: 'a'.repeat(32) } }),
}));

vi.mock('../../utils/firebase.js', () => ({
  db: {},
}));

vi.mock('firebase/firestore', () => {
  const emptyDoc = { exists: false, data: () => ({}) };
  return {
    collection: vi.fn(),
    doc: vi.fn(() => ({
      get: vi.fn().mockResolvedValue(emptyDoc),
      set: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
    })),
    setDoc: vi.fn().mockResolvedValue(undefined),
    updateDoc: vi.fn().mockResolvedValue(undefined),
    getDoc: vi.fn().mockResolvedValue(emptyDoc),
    deleteDoc: vi.fn().mockResolvedValue(undefined),
    query: vi.fn(),
    where: vi.fn(),
    getDocs: vi.fn().mockResolvedValue({ docs: [] }),
    writeBatch: vi.fn(),
    deleteField: vi.fn(() => Symbol('deleteField')),
  };
});

function lobbyParty(overrides = {}) {
  return {
    id: PARTY_ID,
    adminId: HOST_UID,
    status: 'LOBBY',
    title: 'Holiday Swap',
    config: { maxSteals: 3, priceLimit: 40 },
    date: { toDate: () => new Date('2026-12-01') },
    ...overrides,
  };
}

function renderLobby(participants, gifts = []) {
  usePartyMock.mockReturnValue({
    party: lobbyParty(),
    participants,
    pendingInvites: [],
    gifts,
    loading: false,
    error: null,
  });
  render(<PartyLobby partyId={PARTY_ID} onStartGame={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /Add participants/i }));
}

async function confirmRemoveFromList(listRemoveIndex = 0) {
  const listRemoveButtons = await screen.findAllByRole('button', { name: /^Remove$/i });
  fireEvent.click(listRemoveButtons[listRemoveIndex]);
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: /^Remove$/i }));
}

describe('PartyLobby pre-game removal analytics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    removeParticipantSeatMock.mockResolvedValue(undefined);
    trackParticipantRemovedPregameMock.mockImplementation(() => {});
    useAuthMock.mockReturnValue({
      user: { uid: HOST_UID, displayName: 'Host', getIdToken: vi.fn() },
    });
    apiRequestMock.mockResolvedValue({ users: {} });
  });

  it('fires participant_removed_pregame for a named guest without a gift', async () => {
    renderLobby([
      { id: HOST_UID, status: 'GOING', ready: false, displayName: 'Host' },
      { id: NAMED_GUEST, status: 'GOING', ready: false, displayName: 'Alex' },
    ]);

    await waitFor(() => expect(screen.getAllByText('Alex').length).toBeGreaterThan(0));
    await confirmRemoveFromList(0);

    await waitFor(() => expect(removeParticipantSeatMock).toHaveBeenCalled());
    expect(trackParticipantRemovedPregameMock).toHaveBeenCalledWith(PARTY_ID, {
      hadDisplayName: true,
      hadGift: false,
    });
  });

  it('records had_gift when the guest submitted a gift', async () => {
    renderLobby(
      [
        { id: HOST_UID, status: 'GOING', ready: false, displayName: 'Host' },
        { id: UNNAMED_GUEST, status: 'GOING', ready: false, hasGift: true },
      ],
      [{ id: 'gift-1', submitterId: UNNAMED_GUEST, title: 'Mug' }],
    );

    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Remove$/i }).length).toBeGreaterThan(0));
    await confirmRemoveFromList(0);

    await waitFor(() => expect(trackParticipantRemovedPregameMock).toHaveBeenCalledWith(PARTY_ID, {
      hadDisplayName: false,
      hadGift: true,
    }));
  });

  it('still completes removal when analytics throws', async () => {
    trackParticipantRemovedPregameMock.mockImplementation(() => {
      throw new Error('analytics blocked');
    });
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

    renderLobby([
      { id: HOST_UID, status: 'GOING', ready: false, displayName: 'Host' },
      { id: NAMED_GUEST, status: 'GOING', ready: false, displayName: 'Alex' },
    ]);

    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Remove$/i }).length).toBeGreaterThan(0));
    await confirmRemoveFromList(0);

    await waitFor(() => expect(removeParticipantSeatMock).toHaveBeenCalled());
    expect(alertSpy).not.toHaveBeenCalledWith(expect.stringContaining('Failed to remove participant'));
    alertSpy.mockRestore();
  });
});