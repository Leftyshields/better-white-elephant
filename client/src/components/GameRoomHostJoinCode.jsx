/**
 * Host-only join code on the active GameRoom HUD.
 * Reads parties/{partyId}/private/invite.code. Never keeps or shows the invite token.
 */
import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { DocumentDuplicateIcon } from '@heroicons/react/24/outline';
import { CheckIcon } from '@heroicons/react/24/solid';
import { db } from '../utils/firebase.js';
import { formatPartyCode, isCompletePartyCode, normalizePartyCodeInput } from '../utils/partyCode.js';
import { PARTY_INVITE_COPY as COPY } from '../utils/partyInviteCopy.js';
import { useShareClipboard } from '../hooks/usePartyShareInvite.js';

const FOCUS_RING =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950';

function readInviteCode(data) {
  const normalized = normalizePartyCodeInput(data?.code).code;
  return isCompletePartyCode(normalized) ? normalized : '';
}

export function GameRoomHostJoinCode({ partyId, enabled = false }) {
  const [code, setCode] = useState('');
  const { codeCopied, codeCopyFailed, codeTextRef, copyCode } = useShareClipboard({ partyId });

  useEffect(() => {
    setCode('');
    if (!enabled || !partyId) return undefined;
    let cancelled = false;
    try {
      getDoc(doc(db, 'parties', partyId, 'private', 'invite'))
        .then((snap) => {
          if (cancelled) return;
          setCode(snap.exists() ? readInviteCode(snap.data()) : '');
        })
        .catch(() => {
          if (!cancelled) setCode('');
        });
    } catch {
      setCode('');
    }
    return () => {
      cancelled = true;
    };
  }, [enabled, partyId]);

  if (!enabled || !code) return null;

  const formatted = formatPartyCode(code);

  return (
    <div
      data-testid="game-room-host-join-code"
      className="inline-flex items-center gap-1.5 bg-slate-700/50 text-slate-200 border border-white/10 pl-3 pr-1 py-0.5 rounded-full"
    >
      <span className="text-[11px] uppercase tracking-wide text-slate-400">Code</span>
      <span
        ref={codeTextRef}
        data-testid="game-room-host-join-code-value"
        className="font-mono text-xs tracking-[0.08em] text-white select-all"
      >
        {formatted}
      </span>
      <button
        type="button"
        aria-label={COPY['host.share.code.copy_name']}
        onClick={() => copyCode(formatted)}
        className={`inline-flex items-center justify-center h-9 w-9 shrink-0 rounded-full text-white hover:bg-white/10 ${FOCUS_RING}`}
      >
        {codeCopied ? (
          <CheckIcon className="w-4 h-4" aria-hidden="true" />
        ) : (
          <DocumentDuplicateIcon className="w-4 h-4" aria-hidden="true" />
        )}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {codeCopied ? COPY['host.share.code.copy_status'] : ''}
      </span>
      {codeCopied && (
        <span data-testid="game-room-host-join-code-copied" className="pr-2 text-[11px] text-emerald-300">
          {COPY['host.share.code.copy_done']}
        </span>
      )}
      <span
        data-testid="game-room-host-join-code-copy-failed"
        aria-live="polite"
        className={codeCopyFailed ? 'pr-2 text-[11px] text-amber-200' : 'sr-only'}
      >
        {codeCopyFailed ? COPY['host.share.copy_failed'] : ''}
      </span>
    </div>
  );
}
