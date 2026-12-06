import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Header } from '../../components/Header.jsx';
import { SEO } from '../../components/SEO.jsx';
import { DirtySantaOnline } from '../../pages/DirtySantaOnline.jsx';
import { HowToPlay } from '../../pages/HowToPlay.jsx';
import { Rules } from '../../pages/Rules.jsx';
import { VirtualWhiteElephant } from '../../pages/VirtualWhiteElephant.jsx';
import { HOW_TO_COPY, RULES_TOPLINK } from '../../utils/landingMarketingCopy.js';
import { PartyModalProvider } from '../../contexts/PartyModalContext.jsx';
import { SoundProvider } from '../../contexts/SoundContext.jsx';
import { RULES_FAQS } from '../../seo/rulesFaq.js';
import {
  DIRTY_SANTA_SECTION,
  DIRTY_SANTA_SEO,
  HOME_BODY_LINKS,
  HOME_SEO_TITLE,
  RULES_SEO,
  SEO_DEFAULT_DESCRIPTION,
  VIRTUAL_WE_HOST_STEPS,
  VIRTUAL_WE_SEO,
} from '../../utils/landingMarketingCopy.js';

vi.mock('../../hooks/useAuth.js', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    signInWithGoogle: vi.fn(),
  }),
}));

vi.mock('../../hooks/useParty.js', () => ({
  useParty: () => ({ party: null, loading: false }),
}));

const firebaseJson = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../../firebase.json'), 'utf8'),
);
const sitemap = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../../public/sitemap.xml'),
  'utf8',
);
const homeSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../pages/Home.jsx'),
  'utf8',
);
const howToSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../pages/HowToPlay.jsx'),
  'utf8',
);
const footerSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../components/Footer.jsx'),
  'utf8',
);
const rulesContentSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../components/RulesContent.jsx'),
  'utf8',
);

function renderWithApp(ui, { route = '/' } = {}) {
  return render(
    <HelmetProvider>
      <SoundProvider>
        <PartyModalProvider>
          <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
        </PartyModalProvider>
      </SoundProvider>
    </HelmetProvider>,
  );
}

describe('SEO page copy (Copywriter draft Nov 30)', () => {
  it('keeps titles and meta descriptions word for word from section 1', () => {
    expect(HOME_SEO_TITLE).toBe('Virtual White Elephant for Remote Teams');
    expect(SEO_DEFAULT_DESCRIPTION).toBe(
      'A free online White Elephant gift exchange, or Dirty Santa, played live in your browser on Zoom, Teams, or Meet. Guests join with a link or party code.',
    );
    expect(DIRTY_SANTA_SEO.title).toBe('Dirty Santa Online or Virtual Dirty Santa');
    expect(DIRTY_SANTA_SEO.description).toBe(
      "Play Dirty Santa online, or virtual Dirty Santa, in your browser. It's the same game as White Elephant or Yankee Swap. Free to host on any video call.",
    );
    expect(VIRTUAL_WE_SEO.title).toBe('Free Virtual White Elephant Game on Zoom');
    expect(VIRTUAL_WE_SEO.description).toBe(
      'Host a virtual White Elephant on Zoom, Teams, or Meet, free and unlimited this holiday season. Guests join with a link or party code.',
    );
    expect(RULES_SEO.howToPlayTitle).toBe('How to Play StealOrReveal: Turns and Steals');
    expect(RULES_SEO.howToPlayDescription).toBe(
      'How to host and play a White Elephant or Dirty Santa game on a video call. Guests join with a link or party code. Turns, steals, freezes, and shipping.',
    );
    expect(RULES_SEO.rulesTitle).toBe('How to Play White Elephant: The Rules');
    expect(RULES_SEO.rulesDescription).toBe(
      "How to play White Elephant, plus StealOrReveal White Elephant rules: turns, steal limits, frozen gifts, the first player's final turn, and boomerang mode.",
    );
  });

  it('keeps Dirty Santa section 2 and the virtual host script word for word', () => {
    expect(DIRTY_SANTA_SECTION.heading).toBe('Play Dirty Santa on any video call');
    expect(DIRTY_SANTA_SECTION.paragraphs).toEqual([
      'StealOrReveal is a free Dirty Santa game you play in the browser on any video call, including Zoom, Teams, or Meet. The host signs in with Google to start the party. Guests need no account. They join with a link or an 8-character party code.',
      "Dirty Santa, Yankee Swap, and White Elephant are the same steal-and-swap gift exchange. Gifts start wrapped. On your turn you pick a wrapped one or steal one that's been opened. After enough steals (the host sets the limit, default 3), a gift freezes and cannot be stolen again.",
    ]);
    expect(VIRTUAL_WE_HOST_STEPS).toEqual([
      'Start your Zoom, Teams, or Meet call the way you usually do.',
      "On StealOrReveal, host a free game. You'll sign in with Google, then paste the invite link or 8-character party code in the call chat.",
      'Share your screen with the live board, or ask everyone to open the board in their own browser.',
      'Guests open the link or enter the party code in the browser, then add a gift. They need no account.',
      'Play live. The board shows whose turn it is, which gifts are frozen, and who holds what.',
      'After the last steal, the first player in standard mode gets one final turn. The game ends when there are no turns and no wrapped gifts left. Each winner then adds a shipping address on the end screen for the person mailing the gift. Addresses auto-delete 30 days later.',
    ]);
  });

  it('uses the section 5 home body link text and leaves footer labels unchanged', () => {
    expect(HOME_BODY_LINKS).toEqual([
      { path: '/dirty-santa-online', text: "Looking for Dirty Santa online? It's the same game." },
      {
        path: '/virtual-white-elephant',
        text: 'Host a free virtual White Elephant on Zoom, Teams, or Meet.',
      },
      { path: '/how-to-play', text: 'See how to play on a video call.' },
    ]);
    expect(homeSource).toContain('HOME_BODY_LINKS');
    expect(footerSource).toContain('to="/how-to-play"');
    expect(footerSource).toContain('How to Play');
    expect(footerSource).toContain('to="/virtual-white-elephant"');
    expect(footerSource).toContain('Virtual White Elephant');
    expect(footerSource).toContain('to="/dirty-santa-online"');
    expect(footerSource).toContain('Dirty Santa Online');
  });
});

describe('trailing slash policy', () => {
  it('sets Hosting trailingSlash to false and keeps sitemap locs without a trailing slash', () => {
    expect(firebaseJson.hosting.trailingSlash).toBe(false);
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(locs.length).toBeGreaterThan(0);
    for (const loc of locs) {
      if (loc === 'https://stealorreveal.com/') continue;
      expect(loc).not.toMatch(/\/$/);
    }
  });
});

describe('header logo and noindex', () => {
  it('does not use an H1 for the site logo', () => {
    renderWithApp(<Header />, { route: '/' });
    expect(document.querySelector('header h1')).toBeNull();
    expect(document.querySelector('header a[href="/"]')).not.toBeNull();
  });

  it('emits a robots noindex tag when the robots prop is set', async () => {
    renderWithApp(
      <SEO title="Your Profile" description="Manage your StealOrReveal display name." url="/profile" robots="noindex, nofollow" />,
    );
    await waitFor(() => {
      const robots = document.querySelector('meta[name="robots"]');
      expect(robots?.getAttribute('content')).toBe('noindex, nofollow');
    });
  });
});

describe('how-to-play mobile hero layout', () => {
  it('uses wrap-safe responsive classes on the how-to-play H1 row', () => {
    const h1Idx = rulesContentSource.indexOf('{HOW_TO_COPY.h1}');
    expect(h1Idx).toBeGreaterThan(-1);
    const block = rulesContentSource.slice(h1Idx - 400, h1Idx + 80);
    expect(block).toMatch(/flex-col sm:flex-row/);
    expect(block).toMatch(/text-4xl sm:text-5xl/);
    expect(block).toMatch(/min-w-0/);
    expect(block).toMatch(/break-words/);
  });
});

describe('how-to-play footer and /rules FAQ', () => {
  it('renders the site footer on /how-to-play', () => {
    expect(howToSource).toContain('<Footer />');
    renderWithApp(<HowToPlay />, { route: '/how-to-play' });
    expect(document.querySelector('footer')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Dirty Santa Online' })).toHaveAttribute(
      'href',
      '/dirty-santa-online',
    );
  });

  it('renders the site footer on /rules', () => {
    renderWithApp(<Rules />, { route: '/rules' });
    expect(document.querySelector('footer')).not.toBeNull();
  });

  it('shows the section 4 FAQ on /rules and matches FAQPage JSON-LD word for word', async () => {
    renderWithApp(<Rules />, { route: '/rules' });

    for (const { question, answer } of RULES_FAQS) {
      expect(screen.getByRole('heading', { name: question })).toBeInTheDocument();
      expect(screen.getByText(answer)).toBeInTheDocument();
    }

    await waitFor(() => {
      const scripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
      expect(scripts.length).toBeGreaterThanOrEqual(1);
      const parsed = JSON.parse(scripts[0].textContent);
      expect(parsed['@type']).toBe('FAQPage');
      expect(parsed.mainEntity).toHaveLength(RULES_FAQS.length);
      parsed.mainEntity.forEach((entity, index) => {
        expect(entity.name).toBe(RULES_FAQS[index].question);
        expect(entity.acceptedAnswer.text).toBe(RULES_FAQS[index].answer);
      });
    });
  });
});

const DASHES = /[\u2013\u2014]/;

function visibleText() {
  return document.body.textContent.replace(/\s+/g, ' ');
}

function jsonLdText() {
  return [...document.querySelectorAll('script[type="application/ld+json"]')]
    .map((script) => script.textContent)
    .join('\n');
}

describe('Copywriter dash cleanup (Nov 30)', () => {
  it('uses the new Dirty Santa H1 and FAQ answer, with the FAQ matching its JSON-LD', async () => {
    renderWithApp(<DirtySantaOnline />, { route: '/dirty-santa-online' });
    expect(screen.getByRole('heading', { level: 1 }).textContent.trim()).toBe('Play Dirty Santa online');
    const answer =
      'For StealOrReveal, yes. Dirty Santa and White Elephant are the same steal-and-swap gift exchange. Hosts set the steal limit and optional boomerang round.';
    expect(screen.getByText(answer)).toBeInTheDocument();
    expect(visibleText()).not.toMatch(DASHES);

    await waitFor(() => {
      const parsed = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
      expect(parsed['@type']).toBe('FAQPage');
      const entity = parsed.mainEntity.find((item) => item.name === 'Is Dirty Santa the same as White Elephant?');
      expect(entity.acceptedAnswer.text).toBe(answer);
      for (const item of parsed.mainEntity) {
        expect(screen.getByText(item.acceptedAnswer.text)).toBeInTheDocument();
      }
    });
    expect(jsonLdText()).not.toMatch(DASHES);
  });

  it('uses the approved virtual White Elephant copy (Dec 6)', async () => {
    renderWithApp(<VirtualWhiteElephant />, { route: '/virtual-white-elephant' });
    const text = visibleText();
    expect(text).toContain(
      "On your turn, you reveal a wrapped gift or steal one that's already open.",
    );
    expect(text).toContain(
      'Everyone stays on the Zoom, Teams, or Meet call they already planned. The game runs in the browser, keeps turn order honest, and handles steals without a spreadsheet.',
    );
    expect(text).toContain('free and unlimited this holiday season');
    expect(screen.getByRole('heading', { level: 1 }).textContent.trim()).toBe(
      'Free virtual White Elephant for remote teams',
    );
    expect(text).not.toMatch(DASHES);
    await waitFor(() => expect(jsonLdText()).not.toBe(''));
    expect(jsonLdText()).not.toMatch(DASHES);
  });

  it('uses the approved how-to-play intro without virtual White Elephant in title path', async () => {
    renderWithApp(<HowToPlay />, { route: '/how-to-play' });
    const text = visibleText();
    expect(text).toContain(HOW_TO_COPY.intro);
    expect(text).not.toContain('Host a virtual White Elephant on the video call');
    expect(screen.getByRole('link', { name: HOW_TO_COPY.toplinkLink })).toHaveAttribute(
      'href',
      '/virtual-white-elephant',
    );
    expect(screen.getByText('Join Zoom, Teams, or Meet as usual, and open StealOrReveal beside the call.')).toBeInTheDocument();
    expect(text).not.toMatch(DASHES);
    await waitFor(() => expect(jsonLdText()).not.toBe(''));
    expect(jsonLdText()).not.toMatch(DASHES);
  });

  it('shows rules top link to /virtual-white-elephant', () => {
    renderWithApp(<Rules />, { route: '/rules' });
    expect(screen.getByRole('link', { name: RULES_TOPLINK.link })).toHaveAttribute(
      'href',
      '/virtual-white-elephant',
    );
    expect(visibleText()).not.toMatch(DASHES);
  });
});
