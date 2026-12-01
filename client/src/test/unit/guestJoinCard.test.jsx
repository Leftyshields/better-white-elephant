/**
 * Guest one-screen card (batch 2 item 4): honest progress, one ready control, busy label,
 * error toast that keeps typed values, no address step.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  GuestJoinCard,
  clearGuestJoinDrafts,
  clearInflightGiftScrapes,
  GIFT_SCRAPE_TIMEOUT_MS,
  GIFT_URL_SCRAPE_DEBOUNCE_MS,
  titleFromGiftUrl,
} from '../../components/GuestJoinCard.jsx';
import { GUEST_JOIN_COPY as COPY, guestStepsHeader } from '../../utils/guestJoinCopy.js';
import { scrapeGiftUrl } from '../../utils/api.js';
import { REQUEST_TIMEOUT_MS } from '../../utils/withTimeout.js';

const updateDocMock = vi.fn();
const setDocMock = vi.fn();
const commitMock = vi.fn();
let batchOps = [];
const getDocsMock = vi.fn();
// Ready writes the gift and the seat in one batch (G26); a gift "add" is a batch set on gifts/.
const giftCreates = () => batchOps.filter((o) => o.op === 'set' && o.path.startsWith('gifts/'));
const flushMicrotasks = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

vi.mock('../../utils/firebase.js', () => ({ db: {} }));
vi.mock('../../utils/analytics.js', () => ({ trackSubmitGift: vi.fn() }));
vi.mock('../../utils/api.js', () => ({ scrapeGiftUrl: vi.fn() }));
vi.mock('firebase/firestore', () => ({
  // doc(collection) mints the new gift id 'gift-new'; doc(db, ...path) is a path ref.
  doc: vi.fn((first, ...path) => (path.length ? { path: path.join('/') } : { path: 'gifts/gift-new', id: 'gift-new' })),
  collection: vi.fn((_db, name) => ({ path: name })),
  setDoc: (...args) => setDocMock(...args),
  updateDoc: (...args) => updateDocMock(...args),
  deleteField: () => '__delete__',
  writeBatch: () => ({
    set: (ref, data) => batchOps.push({ op: 'set', path: ref.path, data }),
    update: (ref, data) => batchOps.push({ op: 'update', path: ref.path, data }),
    delete: (ref) => batchOps.push({ op: 'delete', path: ref.path }),
    commit: () => commitMock(),
  }),
  getDocs: (...args) => getDocsMock(...args),
  query: vi.fn((...args) => ({ args })),
  where: vi.fn((...args) => args),
  limit: vi.fn((n) => n),
}));

let seq = 0;
function renderCard(props = {}) {
  seq += 1;
  return render(
    <GuestJoinCard
      partyId={`party-${seq}`}
      partyTitle="Winter Swap"
      hostFirstName="Dana"
      user={{ uid: 'anon-1', isAnonymous: true, displayName: null }}
      participant={{ id: 'anon-1', status: 'GOING', ready: false }}
      gift={null}
      seated
      terminalMessage={null}
      {...props}
    />,
  );
}

const readyButton = () => screen.getByRole('button', { name: new RegExp(`^(${COPY.readyCta}|${COPY.readySaving})$`) });

describe('steps header copy', () => {
  it('says what is left, honestly, both ways', () => {
    expect(guestStepsHeader(2)).toBe('2 steps left');
    expect(guestStepsHeader(1)).toBe('1 step left');
    expect(guestStepsHeader(0)).toBe("Your name and gift are in. Tap I'm ready.");
    expect(COPY.stepArrived).toBe("You're here");
    expect(COPY.readySaving).toBe('Saving...');
    expect(COPY.joinFailedToast).toBe("We couldn't get you ready. Try again in a moment.");
    expect(COPY.giftChecking).toBe('Checking your gift link...');
    expect(COPY.giftLookupSlow).toBe('That link is taking too long. Add the details below, or try it again.');
    expect(COPY.giftTryUrl).toBe('Try the link again');
    expect(COPY.readyLockedSeat).toBe('Saving your spot...');
    expect(COPY.readySaveSlow).toBe("That's taking too long. Your name and gift are still here. Tap I'm ready to try again.");
    expect(COPY.readyUndoSlow).toBe("That's taking too long. Tap Not ready yet to try again.");
    expect(COPY.giftPending).toBe('Processing...');
  });
});


function fillNameAndManualGift({
  name = 'Sam Lee',
  url = 'https://example.com/socks',
  title = 'Wool socks',
  price = '25',
} = {}) {
  fireEvent.change(screen.getByLabelText(COPY.nameLabel), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: COPY.giftManualToggle }));
  fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), { target: { value: url } });
  fireEvent.change(screen.getByLabelText(COPY.giftTitleLabel), { target: { value: title } });
  fireEvent.change(screen.getByLabelText(COPY.giftPriceLabel), { target: { value: price } });
}

describe('titleFromGiftUrl', () => {
  it('reads the product slug before /dp/ on Amazon URLs', () => {
    expect(
      titleFromGiftUrl(
        'https://www.amazon.com/Aqara-Fingerprint-Touchscreen-Rechargeable-Assistant/dp/B0FRS6T6HL?th=1',
      ),
    ).toBe('Aqara Fingerprint Touchscreen Rechargeable Assistant');
    expect(
      titleFromGiftUrl(
        'https://www.amazon.com/addlon-Ceiling-3000-6000K-Dimmable-Fandelier/dp/B0FWJQZXJ5/ref=sr_1_4?th=1',
      ),
    ).toBe('addlon Ceiling 3000 6000K Dimmable Fandelier');
    expect(titleFromGiftUrl('https://www.amazon.com/dp/B0FRS6T6HL')).toBe('Amazon gift');
    expect(titleFromGiftUrl('https://example.com/socks')).toBe('');
  });
});

describe('GuestJoinCard', () => {
  afterEach(() => {
    clearGuestJoinDrafts();
    clearInflightGiftScrapes();
  });

  beforeEach(() => {
    clearInflightGiftScrapes();
    updateDocMock.mockReset().mockResolvedValue(undefined);
    setDocMock.mockReset().mockResolvedValue(undefined);
    commitMock.mockReset().mockResolvedValue(undefined);
    batchOps = [];
    scrapeGiftUrl.mockReset();
    getDocsMock.mockReset().mockResolvedValue({ empty: true, docs: [] });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it("credits You're here on arrival and counts down as name and gift land", () => {
    renderCard();
    const list = screen.getByRole('list');
    expect(within(list).getByText(COPY.stepArrived).closest('li')).toHaveAttribute('data-done', 'true');
    expect(screen.getAllByText('2 steps left').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText(COPY.nameLabel), { target: { value: 'Sam' } });
    expect(screen.getAllByText('1 step left').length).toBeGreaterThan(0);
    expect(screen.queryByText(/%|complete/i)).toBeNull();
  });

  it('has exactly one ready control, locked with a reason until name and gift are in', () => {
    renderCard();
    expect(screen.getAllByRole('button', { name: COPY.readyCta })).toHaveLength(1);
    expect(readyButton()).toBeDisabled();
    expect(screen.getByText(COPY.readyLockedName)).toBeInTheDocument();
    expect(screen.queryByText(/shipping address/i)).toBeNull();
  });

  it('rejects an email as a name', () => {
    renderCard();
    const name = screen.getByLabelText(COPY.nameLabel);
    fireEvent.change(name, { target: { value: 'sam@example.com' } });
    fireEvent.blur(name);
    expect(screen.getByText(COPY.nameError)).toBeInTheDocument();
    expect(readyButton()).toBeDisabled();
  });

  it('saves gift, name, ready and the seat hasGift link in one batch, showing Saving... while busy', async () => {
    let finish;
    commitMock.mockReturnValue(new Promise((r) => { finish = r; }));
    renderCard();
    fireEvent.change(screen.getByLabelText(COPY.nameLabel), { target: { value: 'Sam Lee' } });
    fireEvent.click(screen.getByRole('button', { name: COPY.giftManualToggle }));
    fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), { target: { value: 'https://example.com/socks' } });
    fireEvent.change(screen.getByLabelText(COPY.giftTitleLabel), { target: { value: 'Wool socks' } });
    expect(screen.getAllByText(COPY.allStepsDone).length).toBeGreaterThan(0);
    fireEvent.click(readyButton());
    await waitFor(() => expect(readyButton()).toHaveTextContent(COPY.readySaving));
    expect(readyButton()).toHaveAttribute('aria-busy', 'true');
    expect(readyButton()).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.getByText(COPY.readyDone)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: COPY.readyCta })).toBeNull();
    expect(commitMock).toHaveBeenCalledTimes(1);
    expect(batchOps).toHaveLength(2);
    expect(batchOps[0]).toMatchObject({
      op: 'set',
      path: 'gifts/gift-new',
      data: { submitterId: 'anon-1', title: 'Wool socks', url: 'https://example.com/socks' },
    });
    expect(batchOps[1].op).toBe('update');
    expect(batchOps[1].path).toMatch(/participants\/anon-1$/);
    expect(batchOps[1].data).toMatchObject({ ready: true, displayName: 'Sam', lastInitial: 'L', hasGift: true, giftId: 'gift-new' });
    // The seat carries the link only, never gift details.
    expect(batchOps[1].data).not.toHaveProperty('title');
    expect(batchOps[1].data).not.toHaveProperty('url');
    expect(updateDocMock).not.toHaveBeenCalled();
    expect(setDocMock).not.toHaveBeenCalled();
  });

  it('a failed save shows the toast and keeps every typed value', async () => {
    commitMock.mockRejectedValue(Object.assign(new Error('x'), { code: 'unavailable' }));
    renderCard();
    fireEvent.change(screen.getByLabelText(COPY.nameLabel), { target: { value: 'Sam' } });
    fireEvent.click(screen.getByRole('button', { name: COPY.giftManualToggle }));
    fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), { target: { value: 'https://example.com/socks' } });
    fireEvent.change(screen.getByLabelText(COPY.giftTitleLabel), { target: { value: 'Wool socks' } });
    fireEvent.click(readyButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(COPY.joinFailedToast);
    expect(screen.getByLabelText(COPY.nameLabel)).toHaveValue('Sam');
    expect(screen.getByLabelText(COPY.giftTitleLabel)).toHaveValue('Wool socks');
    expect(readyButton()).toBeEnabled();
  });

  it('refuses a store name as the gift title', () => {
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: COPY.giftManualToggle }));
    fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), { target: { value: 'https://www.amazon.com/dp/x' } });
    fireEvent.change(screen.getByLabelText(COPY.giftTitleLabel), { target: { value: 'Amazon' } });
    expect(screen.getByText(COPY.giftStoreName)).toBeInTheDocument();
  });

  it('cannot ready before the seat lands', () => {
    renderCard({ seated: false, participant: null });
    fireEvent.change(screen.getByLabelText(COPY.nameLabel), { target: { value: 'Sam' } });
    expect(readyButton()).toBeDisabled();
  });

  it('ready state swaps the welcome body for guest.welcome.done (host name) and keeps the title', () => {
    renderCard({ participant: { id: 'anon-1', ready: true, displayName: 'Sam' }, gift: { id: 'g1', title: 'Socks' } });
    expect(screen.getByText(COPY.welcomeTitle('Winter Swap'))).toBeInTheDocument();
    expect(screen.getByText('Dana here. Thanks for the gift. See you at the game.')).toBeInTheDocument();
    expect(screen.queryByText(COPY.welcomeBody('Dana'))).toBeNull();
  });

  it('ready state uses the no-name guest.welcome.done when the host name is not shared', () => {
    renderCard({ hostFirstName: null, participant: { id: 'anon-1', ready: true, displayName: 'Sam' }, gift: { id: 'g1', title: 'Socks' } });
    expect(screen.getByText('Thanks for the gift. Your host will see you at the game.')).toBeInTheDocument();
    expect(screen.queryByText(COPY.welcomeBody(null))).toBeNull();
  });

  it('before ready, the welcome body is unchanged', () => {
    renderCard();
    expect(screen.getByText(COPY.welcomeBody('Dana'))).toBeInTheDocument();
    expect(screen.queryByText(/Thanks for the gift/)).toBeNull();
  });

  it('manual gift entry shows the signed helper', () => {
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: COPY.giftManualToggle }));
    expect(screen.getByText("This store won't share its gift details with us. Add them below.")).toBeInTheDocument();
  });

  it('undo Ready changes only ready, so the seat keeps its hasGift link (pot count unchanged)', async () => {
    renderCard({
      participant: { id: 'anon-1', ready: true, displayName: 'Sam', hasGift: true, giftId: 'g1' },
      gift: { id: 'g1', title: 'Socks' },
    });
    fireEvent.click(screen.getByRole('button', { name: COPY.readyUndo }));
    await waitFor(() => expect(updateDocMock).toHaveBeenCalledTimes(1));
    const fields = updateDocMock.mock.calls[0][1];
    expect(Object.keys(fields).sort()).toEqual(['ready', 'updatedAt']);
    expect(fields.ready).toBe(false);
    expect(batchOps).toHaveLength(0);
  });

  it('shows the ready state with one way back', () => {
    renderCard({ participant: { id: 'anon-1', ready: true, displayName: 'Sam' }, gift: { id: 'g1', title: 'Socks' } });
    expect(screen.getByText(COPY.readyDone)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: COPY.readyUndo })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: COPY.readyCta })).toBeNull();
  });


  it('shows Saving your spot when name and gift are in but the seat is still pending', () => {
    renderCard({ seated: false, participant: null });
    fillNameAndManualGift();
    expect(readyButton()).toBeDisabled();
    expect(screen.getByText(COPY.readyLockedSeat)).toBeInTheDocument();
    expect(screen.getByText(COPY.readyLockedSeat)).toHaveAttribute('aria-live', 'polite');
    expect(screen.queryByText(/\bseat\b/i)).toBeNull();
  });

  it('keeps Ready clickable while the seat is pending when a seat retry is available', () => {
    const onRetrySeat = vi.fn(async () => true);
    renderCard({ seated: false, participant: null, onRetrySeat });
    fillNameAndManualGift();
    expect(screen.getByText(COPY.readyLockedSeat)).toBeInTheDocument();
    expect(readyButton()).toBeEnabled();
  });
});

describe('GuestJoinCard timeouts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearGuestJoinDrafts();
    clearInflightGiftScrapes();
    updateDocMock.mockReset().mockResolvedValue(undefined);
    commitMock.mockReset().mockResolvedValue(undefined);
    batchOps = [];
    getDocsMock.mockReset().mockResolvedValue({ empty: true, docs: [] });
    setDocMock.mockReset().mockResolvedValue(undefined);
    scrapeGiftUrl.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('looks up a gift URL after it settles, without blur or Enter', async () => {
    scrapeGiftUrl.mockResolvedValue({ title: 'Wool socks', image: null, price: null, error: null });
    renderCard();
    fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), { target: { value: 'https://example.com/socks' } });
    expect(scrapeGiftUrl).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GIFT_URL_SCRAPE_DEBOUNCE_MS);
    });
    expect(scrapeGiftUrl).toHaveBeenCalledTimes(1);
    await act(async () => {
      await flushMicrotasks();
    });
    expect(screen.getByTestId('gift-preview')).toHaveTextContent('Wool socks');
    expect(readyButton()).toBeDisabled(); // name still missing
  });

  it('uses the Amazon path slug when scrape only returns the store name', async () => {
    scrapeGiftUrl.mockResolvedValue({ title: 'Amazon.com', image: null, price: null });
    renderCard();
    const amazon =
      'https://www.amazon.com/Aqara-Fingerprint-Touchscreen-Rechargeable-Assistant/dp/B0FRS6T6HL?th=1';
    fireEvent.change(screen.getByLabelText(COPY.nameLabel), { target: { value: 'Joey' } });
    fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), { target: { value: amazon } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GIFT_URL_SCRAPE_DEBOUNCE_MS);
      await flushMicrotasks();
    });
    expect(screen.getByTestId('gift-preview')).toHaveTextContent(
      'Aqara Fingerprint Touchscreen Rechargeable Assistant',
    );
    expect(screen.queryByLabelText(COPY.giftTitleLabel)).toBeNull();
    expect(readyButton()).toBeEnabled();
  });

  it('shows an Amazon path-title preview immediately and allows Ready while scrape is still running', async () => {
    scrapeGiftUrl.mockReturnValue(new Promise(() => {}));
    renderCard();
    const amazon =
      'https://www.amazon.com/addlon-Ceiling-3000-6000K-Dimmable-Fandelier/dp/B0FWJQZXJ5?th=1';
    fireEvent.change(screen.getByLabelText(COPY.nameLabel), { target: { value: 'Brian' } });
    fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), { target: { value: amazon } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GIFT_URL_SCRAPE_DEBOUNCE_MS);
    });
    expect(screen.getByTestId('gift-lookup-spinner')).toBeInTheDocument();
    expect(screen.getByText(COPY.giftChecking)).toBeInTheDocument();
    expect(screen.getByTestId('gift-preview')).toHaveTextContent(
      'addlon Ceiling 3000 6000K Dimmable Fandelier',
    );
    expect(readyButton()).toBeEnabled();
  });

  it('shows a lookup spinner for bare /dp/ links and unlocks Ready with a provisional title', async () => {
    let finish;
    scrapeGiftUrl.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderCard();
    fireEvent.change(screen.getByLabelText(COPY.nameLabel), { target: { value: 'Brian' } });
    fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), {
      target: { value: 'https://www.amazon.com/dp/B0BW777LBK' },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GIFT_URL_SCRAPE_DEBOUNCE_MS);
    });
    expect(screen.getByTestId('gift-lookup-spinner')).toHaveTextContent(COPY.giftChecking);
    expect(screen.getByTestId('gift-preview')).toHaveTextContent('Amazon gift');
    expect(readyButton()).toBeEnabled();
    await act(async () => {
      finish({
        title: '10 Pairs 3pin JST SM Connectors',
        image: 'https://example.com/img.jpg',
        price: '$6.99',
      });
      await flushMicrotasks();
    });
    expect(screen.queryByTestId('gift-lookup-spinner')).toBeNull();
    expect(screen.getByTestId('gift-preview')).toHaveTextContent('10 Pairs 3pin JST SM Connectors');
    expect(readyButton()).toBeEnabled();
  });

  it('keeps the spinner after remount while a shared scrape is still in flight', async () => {
    scrapeGiftUrl.mockReturnValue(new Promise(() => {}));
    const url = 'https://www.amazon.com/dp/B0BW777LBK';
    const partyId = 'party-remount-scrape';
    const first = renderCard({ partyId });
    fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), { target: { value: url } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GIFT_URL_SCRAPE_DEBOUNCE_MS);
    });
    expect(screen.getByTestId('gift-lookup-spinner')).toBeInTheDocument();
    first.unmount();
    // Same partyId so the in-memory draft restores the URL on the new card instance.
    renderCard({ partyId, gift: null });
    expect(screen.getByLabelText(COPY.giftUrlLabel)).toHaveValue(url);
    await act(async () => {
      await flushMicrotasks();
    });
    expect(screen.getByTestId('gift-lookup-spinner')).toBeInTheDocument();
    expect(scrapeGiftUrl).toHaveBeenCalledTimes(1);
  });

  it('shows the spinner as soon as a gift URL is entered, before debounce fires', async () => {
    scrapeGiftUrl.mockReturnValue(new Promise(() => {}));
    renderCard();
    fireEvent.change(screen.getByLabelText(COPY.nameLabel), { target: { value: 'Brian' } });
    fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), {
      target: { value: 'https://www.amazon.com/dp/B0BW777LBK' },
    });
    expect(screen.getByTestId('gift-lookup-spinner')).toBeInTheDocument();
    expect(screen.getByTestId('gift-preview')).toHaveTextContent('Amazon gift');
    expect(readyButton()).toBeEnabled();
    expect(scrapeGiftUrl).not.toHaveBeenCalled();
  });

  it('dedupes paste + blur + debounce into one scrape HTTP call', async () => {
    scrapeGiftUrl.mockReturnValue(new Promise(() => {}));
    renderCard();
    const url = 'https://www.amazon.com/dp/B0BW777LBK';
    const urlField = screen.getByLabelText(COPY.giftUrlLabel);
    fireEvent.paste(urlField, { clipboardData: { getData: () => url } });
    fireEvent.blur(urlField);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GIFT_URL_SCRAPE_DEBOUNCE_MS);
    });
    expect(scrapeGiftUrl).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('gift-lookup-spinner')).toBeInTheDocument();
  });

  it('unlocks a hung gift lookup, opens manual entry, keeps the URL, and shows the slow line', async () => {
    scrapeGiftUrl.mockReturnValue(new Promise(() => {}));
    renderCard();
    const urlField = screen.getByLabelText(COPY.giftUrlLabel);
    fireEvent.change(urlField, { target: { value: 'https://example.com/socks' } });
    fireEvent.blur(urlField);
    expect(screen.getByTestId('gift-lookup-spinner')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText(COPY.giftChecking)).toBeInTheDocument();
    expect(screen.queryByText(COPY.giftPending)).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GIFT_SCRAPE_TIMEOUT_MS);
    });
    expect(screen.getByText(COPY.giftLookupSlow)).toBeInTheDocument();
    expect(screen.getByText(COPY.giftLookupSlow)).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByLabelText(COPY.giftUrlLabel)).toHaveValue('https://example.com/socks');
    expect(screen.getByLabelText(COPY.giftTitleLabel)).toBeInTheDocument();
    expect(screen.queryByText(COPY.giftChecking)).toBeNull();
  });

  it('retries a slow lookup and keeps typed values', async () => {
    scrapeGiftUrl.mockReturnValueOnce(new Promise(() => {}));
    scrapeGiftUrl.mockResolvedValueOnce({ title: 'Wool socks', image: null, price: '$25', error: null });
    renderCard();
    const urlField = screen.getByLabelText(COPY.giftUrlLabel);
    fireEvent.change(urlField, { target: { value: 'https://example.com/socks' } });
    fireEvent.blur(urlField);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GIFT_SCRAPE_TIMEOUT_MS);
    });
    fireEvent.change(screen.getByLabelText(COPY.giftTitleLabel), { target: { value: 'Kept title' } });
    fireEvent.change(screen.getByLabelText(COPY.giftPriceLabel), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: COPY.giftTryUrl }));
    expect(screen.getByText(COPY.giftChecking)).toBeInTheDocument();
    expect(screen.getByLabelText(COPY.giftUrlLabel)).toHaveValue('https://example.com/socks');
    expect(screen.getByLabelText(COPY.giftTitleLabel)).toHaveValue('Kept title');
    expect(screen.getByLabelText(COPY.giftPriceLabel)).toHaveValue('12');
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('gift-preview')).toHaveTextContent('Wool socks');
    expect(scrapeGiftUrl).toHaveBeenCalledTimes(2);
  });

  it('applies a late lookup result after the timeout when the URL is unchanged', async () => {
    let finish;
    scrapeGiftUrl.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderCard();
    const urlField = screen.getByLabelText(COPY.giftUrlLabel);
    fireEvent.change(urlField, { target: { value: 'https://example.com/socks' } });
    fireEvent.blur(urlField);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GIFT_SCRAPE_TIMEOUT_MS);
    });
    expect(screen.getByText(COPY.giftLookupSlow)).toBeInTheDocument();
    await act(async () => {
      finish({ title: 'Late Gift', image: null, price: null, error: null });
      await flushMicrotasks();
    });
    expect(screen.getByTestId('gift-preview')).toHaveTextContent('Late Gift');
    expect(screen.queryByText(COPY.giftLookupSlow)).toBeNull();
    expect(screen.getByLabelText(COPY.giftUrlLabel)).toHaveValue('https://example.com/socks');
  });

  it('unlocks a hung ready save at 10s, shows the slow line, and keeps typed values', async () => {
    commitMock.mockReturnValue(new Promise(() => {}));
    renderCard();
    fillNameAndManualGift();
    fireEvent.click(readyButton());
    expect(readyButton()).toHaveTextContent(COPY.readySaving);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    });
    expect(screen.getByText(COPY.readySaveSlow)).toBeInTheDocument();
    expect(screen.getByText(COPY.readySaveSlow)).toHaveAttribute('aria-live', 'polite');
    expect(readyButton()).toBeEnabled();
    expect(readyButton()).toHaveTextContent(COPY.readyCta);
    expect(screen.getByLabelText(COPY.nameLabel)).toHaveValue('Sam Lee');
    expect(screen.getByLabelText(COPY.giftUrlLabel)).toHaveValue('https://example.com/socks');
    expect(screen.getByLabelText(COPY.giftTitleLabel)).toHaveValue('Wool socks');
    expect(screen.getByLabelText(COPY.giftPriceLabel)).toHaveValue('25');
  });

  it('a late save plus a retry does not create a second gift doc', async () => {
    let finish;
    commitMock.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    updateDocMock.mockResolvedValue(undefined);
    renderCard();
    fillNameAndManualGift();
    fireEvent.click(readyButton());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    });
    expect(screen.getByText(COPY.readySaveSlow)).toBeInTheDocument();
    fireEvent.click(readyButton());
    await act(async () => {
      finish();
      await flushMicrotasks();
    });
    expect(giftCreates()).toHaveLength(1);
    expect(batchOps).toContainEqual({
      op: 'update',
      path: 'gifts/gift-new',
      data: expect.objectContaining({ title: 'Wool socks', url: 'https://example.com/socks' }),
    });
  });

  it('a timed-out save that later resolves does not overwrite a newer gift title', async () => {
    let finish;
    commitMock.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    updateDocMock.mockResolvedValue(undefined);
    renderCard();
    fillNameAndManualGift();
    fireEvent.click(readyButton());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    });
    fireEvent.change(screen.getByLabelText(COPY.giftTitleLabel), { target: { value: 'Cashmere socks' } });
    await act(async () => {
      finish();
      await flushMicrotasks();
    });
    expect(screen.queryByText(COPY.readyDone)).toBeNull();
    expect(screen.getByLabelText(COPY.giftTitleLabel)).toHaveValue('Cashmere socks');
    expect(screen.getByLabelText(COPY.nameLabel)).toHaveValue('Sam Lee');
    fireEvent.click(readyButton());
    await act(async () => {
      await flushMicrotasks();
    });
    expect(giftCreates()).toHaveLength(1);
    expect(batchOps).toContainEqual({
      op: 'update',
      path: 'gifts/gift-new',
      data: expect.objectContaining({ title: 'Cashmere socks' }),
    });
    expect(screen.getByText(COPY.readyDone)).toBeInTheDocument();
  });

  it('shows You are in only after the ready write resolves, not a local pending snapshot', async () => {
    commitMock.mockResolvedValue(undefined);
    updateDocMock.mockResolvedValue(undefined);
    const props = {
      partyId: 'party-ack',
      partyTitle: 'Winter Swap',
      hostFirstName: 'Dana',
      user: { uid: 'anon-1', isAnonymous: true, displayName: null },
      gift: null,
      seated: true,
      terminalMessage: null,
    };
    const { rerender } = render(
      <GuestJoinCard {...props} participant={{ id: 'anon-1', status: 'GOING', ready: false }} />,
    );
    fillNameAndManualGift();
    fireEvent.click(readyButton());
    rerender(
      <GuestJoinCard {...props} participant={{ id: 'anon-1', status: 'GOING', ready: true, hasPendingWrites: true }} />,
    );
    expect(screen.queryByText(COPY.readyDone)).toBeNull();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText(COPY.readyDone)).toBeInTheDocument();
  });

  it('switches off You are in when a timed-out undo write later lands in the server snapshot', async () => {
    vi.useFakeTimers();
    updateDocMock.mockReset().mockReturnValue(new Promise(() => {}));
    const props = {
      partyId: 'party-undo-late',
      partyTitle: 'Winter Swap',
      hostFirstName: 'Dana',
      user: { uid: 'anon-1', isAnonymous: true, displayName: null },
      gift: { id: 'g1', title: 'Socks', url: 'https://example.com/s' },
      seated: true,
      terminalMessage: null,
    };
    const { rerender } = render(
      <GuestJoinCard {...props} participant={{ id: 'anon-1', displayName: 'Sam', ready: true }} />,
    );
    fireEvent.click(screen.getByRole('button', { name: COPY.readyUndo }));
    rerender(
      <GuestJoinCard {...props} participant={{ id: 'anon-1', displayName: 'Sam', ready: false, hasPendingWrites: true }} />,
    );
    await act(async () => { vi.advanceTimersByTime(REQUEST_TIMEOUT_MS + 100); });
    expect(screen.getByText(COPY.readyDone)).toBeInTheDocument();
    expect(screen.getByText(COPY.readyUndoSlow)).toBeInTheDocument();
    // Confirmed server snapshot: the late un-ready write landed.
    rerender(
      <GuestJoinCard {...props} participant={{ id: 'anon-1', displayName: 'Sam', ready: false, hasPendingWrites: false }} />,
    );
    expect(screen.queryByText(COPY.readyDone)).toBeNull();
    expect(screen.queryByText(COPY.readyUndoSlow)).toBeNull();
    expect(screen.getByRole('button', { name: COPY.readyCta })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('keeps aria-live status mounted and hides the store helper while the link is checked', async () => {
    let finish;
    scrapeGiftUrl.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: COPY.giftManualToggle }));
    expect(screen.getByText(COPY.giftManualHelper)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(COPY.giftUrlLabel), { target: { value: 'https://example.com/socks' } });
    fireEvent.click(screen.getByRole('button', { name: COPY.giftTryUrl }));
    expect(screen.getByText(COPY.giftChecking)).toBeInTheDocument();
    expect(screen.queryByText(COPY.giftManualHelper)).toBeNull();
    const live = document.querySelectorAll('[aria-live="polite"]');
    expect(live.length).toBeGreaterThanOrEqual(3);
    await act(async () => {
      finish({ title: 'Wool socks', image: null, price: null, error: null });
      await Promise.resolve();
      await Promise.resolve();
    });
  });

  it('a fast lookup and a fast save are unchanged', async () => {
    scrapeGiftUrl.mockResolvedValue({ title: 'Wool socks', image: null, price: null, error: null });
    commitMock.mockResolvedValue(undefined);
    updateDocMock.mockResolvedValue(undefined);
    renderCard();
    fireEvent.change(screen.getByLabelText(COPY.nameLabel), { target: { value: 'Sam Lee' } });
    const urlField = screen.getByLabelText(COPY.giftUrlLabel);
    fireEvent.change(urlField, { target: { value: 'https://example.com/socks' } });
    fireEvent.blur(urlField);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId('gift-preview')).toHaveTextContent('Wool socks');
    expect(screen.queryByText(COPY.giftLookupSlow)).toBeNull();
    fireEvent.click(readyButton());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(giftCreates()).toHaveLength(1);
    expect(screen.queryByText(COPY.readySaveSlow)).toBeNull();
  });
});
