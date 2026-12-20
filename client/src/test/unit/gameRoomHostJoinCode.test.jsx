/**
 * Host-only GameRoom join code: ACTIVE host sees and copies XXXX-XXXX.
 * Non-hosts, ended games, and a missing code stay hidden. The invite token is never shown.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { GameRoomHostJoinCode } from '../../components/GameRoomHostJoinCode.jsx';
import { PARTY_INVITE_COPY } from '../../utils/partyInviteCopy.js';

const PARTY_ID = 'party-game-room-code';
const CODE = 'KX7P4MRB';
const TOKEN = 'a'.repeat(32);

const getDocMock = vi.fn();

vi.mock('../../utils/firebase.js', () => ({
  db: {},
}));

vi.mock('firebase/firestore', () => ({
  doc: (...args) => ({ path: args.slice(1).join('/') }),
  getDoc: (...args) => getDocMock(...args),
}));

vi.mock('../../utils/analytics.js', () => ({
  trackShare: vi.fn(),
}));

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const gameRoomSource = readFileSync(join(root, 'pages/GameRoom.jsx'), 'utf8');

function inviteSnap({ code = CODE, token = TOKEN, exists = true } = {}) {
  return {
    exists: () => exists,
    data: () => (exists ? { code, token } : undefined),
  };
}

describe('GameRoomHostJoinCode', () => {
  beforeEach(() => {
    getDocMock.mockReset();
    getDocMock.mockResolvedValue(inviteSnap());
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });

  it('shows the formatted code for an enabled host and never renders the token', async () => {
    render(<GameRoomHostJoinCode partyId={PARTY_ID} enabled />);
    const value = await screen.findByTestId('game-room-host-join-code-value', {}, { timeout: 5000 });
    expect(value.textContent).toBe('KX7P-4MRB');
    expect(screen.getByTestId('game-room-host-join-code').textContent).not.toContain(TOKEN);
    expect(getDocMock).toHaveBeenCalledTimes(1);
  });

  it('hides the control and does not read invite when disabled', () => {
    render(<GameRoomHostJoinCode partyId={PARTY_ID} enabled={false} />);
    expect(screen.queryByTestId('game-room-host-join-code')).toBeNull();
    expect(getDocMock).not.toHaveBeenCalled();
  });

  it('hides the control when the invite has no usable code', async () => {
    getDocMock.mockResolvedValue(inviteSnap({ code: '' }));
    const { container } = render(<GameRoomHostJoinCode partyId={PARTY_ID} enabled />);
    await waitFor(() => expect(getDocMock).toHaveBeenCalled(), { timeout: 5000 });
    expect(screen.queryByTestId('game-room-host-join-code')).toBeNull();
    expect(container.textContent).not.toContain(TOKEN);
  });

  it('hides the control when the invite read fails', async () => {
    getDocMock.mockRejectedValue(new Error('permission-denied'));
    render(<GameRoomHostJoinCode partyId={PARTY_ID} enabled />);
    await waitFor(() => expect(getDocMock).toHaveBeenCalled(), { timeout: 5000 });
    expect(screen.queryByTestId('game-room-host-join-code')).toBeNull();
  });

  it('hides the control when the invite read throws before returning', () => {
    getDocMock.mockImplementation(() => {
      throw new Error('invalid-argument');
    });
    render(<GameRoomHostJoinCode partyId={PARTY_ID} enabled />);
    expect(screen.queryByTestId('game-room-host-join-code')).toBeNull();
  });

  it('copies the formatted code and shows the copied confirmation', async () => {
    render(<GameRoomHostJoinCode partyId={PARTY_ID} enabled />);
    await screen.findByTestId('game-room-host-join-code-value', {}, { timeout: 5000 });
    fireEvent.click(screen.getByRole('button', { name: PARTY_INVITE_COPY['host.share.code.copy_name'] }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('KX7P-4MRB'), { timeout: 5000 });
    expect(await screen.findByTestId('game-room-host-join-code-copied', {}, { timeout: 5000 })).toHaveTextContent(
      PARTY_INVITE_COPY['host.share.code.copy_done'],
    );
  }, 15000);
});

describe('GameRoom host join code wiring', () => {
  it('mounts the host code only for the admin on an ACTIVE party', () => {
    expect(gameRoomSource).toContain('GameRoomHostJoinCode');
    expect(gameRoomSource).toMatch(/enabled=\{isAdmin && party\?\.status === 'ACTIVE'\}/);
    expect(gameRoomSource).not.toContain('usePartyShareInvite');
    expect(gameRoomSource).not.toContain('private/invite');
  });
});
