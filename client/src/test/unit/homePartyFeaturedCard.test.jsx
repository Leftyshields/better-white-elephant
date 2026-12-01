/**
 * One party on Home fills a featured card. Two or more stay in the compact grid.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { PartyModalProvider } from '../../contexts/PartyModalContext.jsx';
import { Home } from '../../pages/Home.jsx';
import { partyHomeNextStep } from '../../utils/partyUiCopy.js';

const mockUser = { uid: 'host-uid', email: 'host@example.com' };
const { onSnapshot } = vi.hoisted(() => ({ onSnapshot: vi.fn() }));

vi.mock('../../hooks/useAuth.js', () => ({
  useAuth: () => ({ user: mockUser, loading: false, signInWithGoogle: vi.fn(), ensureGuestSession: vi.fn() }),
}));
vi.mock('../../utils/analytics.js', () => ({
  trackButtonClick: vi.fn(),
  trackCreateParty: vi.fn(),
  trackSignUp: vi.fn(),
  trackLogin: vi.fn(),
  trackGameAbandoned: vi.fn(),
  trackError: vi.fn(),
}));
vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal()),
  collection: vi.fn(() => ({})),
  query: vi.fn(() => ({})),
  where: vi.fn(),
  orderBy: vi.fn(),
  collectionGroup: vi.fn(),
  doc: vi.fn((...args) => ({ path: args.join('/') })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  onSnapshot,
}));

function partyDoc(id, title) {
  return {
    id,
    data: () => ({
      title,
      status: 'LOBBY',
      adminId: mockUser.uid,
      participantCount: 1,
      date: { toDate: () => new Date(2026, 10, 15, 18, 30) },
      config: { maxSteals: 3, returnToStart: false },
    }),
  };
}

function stubParties(parties) {
  let delivered = false;
  onSnapshot.mockImplementation((_ref, onNext) => {
    if (!delivered) {
      delivered = true;
      onNext({ docs: parties });
    } else {
      onNext({ docs: [], size: 0 });
    }
    return vi.fn();
  });
}

function renderHome() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <PartyModalProvider>
          <Home />
        </PartyModalProvider>
      </MemoryRouter>
    </HelmetProvider>,
  );
}

describe('Home party cards', () => {
  beforeEach(() => {
    onSnapshot.mockReset();
  });

  it('fills one party with the next step and stored rules', async () => {
    stubParties([partyDoc('solo', 'Brian Test')]);
    renderHome();
    const list = await screen.findByTestId('home-party-list');
    expect(list).toHaveAttribute('data-layout', 'featured');
    expect(screen.getByRole('heading', { name: 'Brian Test' })).toBeInTheDocument();
    expect(screen.getByText(partyHomeNextStep('LOBBY'))).toBeInTheDocument();
    expect(screen.getByText('Steal limit')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('1 person joined')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open lobby' })).toHaveAttribute('href', '/party/solo');
  });

  it('keeps two parties in the compact grid', async () => {
    stubParties([partyDoc('a', 'Brian Test'), partyDoc('b', 'Office Party')]);
    renderHome();
    const list = await screen.findByTestId('home-party-list');
    expect(list).toHaveAttribute('data-layout', 'grid');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Office Party' })).toBeInTheDocument());
    expect(screen.queryByText(partyHomeNextStep('LOBBY'))).not.toBeInTheDocument();
    expect(screen.getAllByText('1 Joined')).toHaveLength(2);
  });
});
