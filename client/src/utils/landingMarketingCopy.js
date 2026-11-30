/**
 * Canonical user-facing marketing copy for the landing page and shared SEO strings.
 */

export const SEO_DEFAULT_DESCRIPTION =
  'A free online White Elephant gift exchange, or Dirty Santa, played live in your browser on Zoom, Teams, or Meet. Guests join with a link or party code.';

export const HOME_SEO_TITLE = 'Virtual White Elephant for Remote Teams';

export const LANDING_COPY = {
  heroHeadline: 'Virtual White Elephant for remote teams, played live on your call.',
  heroSubhead:
    'Play an online White Elephant, or Dirty Santa, in your browser during Zoom, Teams, or Meet. Guests join with a link or party code. The game handles turns, steals, and the rules.',
  primaryCta: 'Host a free game',
  secondaryCta: 'See how it works',
  // [S:home.microline] (party-code spec Rev 3, Copywriter final)
  microline: 'Free to host. Guests join with a link or a party code.',
  // [S:home.hero.headline_mobile] / [S:home.hero.subhead_mobile], below `sm` only
  heroHeadlineMobile: 'White Elephant, played live on your call.',
  heroSubheadMobile: 'Play in your browser on any video call. The game runs the turns and steals.',
  sectionHeading: "Built for the call you're already on",
  calloutZoom: 'Works alongside Zoom, Teams, or Meet.',
  calloutTimezone: 'Works for distributed teams. Everyone just needs to be on the same call.',
  calloutHr:
    'HR-friendly: you set the price limit and the rules, and everyone sees them before the game starts.',
  headerTagline: 'Virtual White Elephant for remote teams',
  demoToastFrozen: "Gaming Pass is frozen ❄️ (3 steals). It's safe now.",
};

export const FEATURE_CARDS = [
  {
    emoji: '⚡',
    title: 'Live Reactions & Rivalries',
    body: 'Watch the action unfold instantly. Send live emoji reactions and taunts without unmuting your mic.',
  },
  {
    emoji: '✨',
    title: 'Easy Setup',
    body: "Guests paste a link from Amazon or Etsy and the gift card builds itself. If a link won't load, they can type the details in.",
  },
  {
    emoji: '✈️',
    title: 'Auto-Pilot Logistics',
    body: 'When the game ends, each winner adds a shipping address right on the end screen for the person mailing the gift. It auto-deletes 30 days later.',
  },
];

export const FOOTER_TAGLINE =
  'A free virtual White Elephant for remote teams. Play live on your call.';
export const FOOTER_FREE_LINE = 'Free to host.';

export const SIGNED_IN_COPY = {
  heading: 'Your games',
  subheading: 'Parties you host or have joined.',
  emptyTitle: 'Host your first game',
  emptyBody: 'Have a party code from your host? Enter it above to join, or host your own game.',
  createModalTitle: 'Host a free game',
  partyPlaceholder: 'e.g., Team holiday exchange',
  createSubmit: 'Create game',
};

export const RULES_SEO = {
  rulesTitle: 'How to Play White Elephant: The Rules',
  rulesDescription:
    'How to play White Elephant, plus StealOrReveal White Elephant rules: turns, steal limits, frozen gifts, the first player\'s final turn, and boomerang mode.',
  howToPlayTitle: 'How to Play Virtual White Elephant',
  howToPlayDescription:
    'How to host and play a virtual White Elephant or Dirty Santa on a video call. Guests join with a link or party code. Turns, steals, freezes, and shipping.',
  /** @deprecated use rulesDescription / howToPlayDescription */
  description:
    'How to play a virtual White Elephant, or Dirty Santa, on StealOrReveal. Turns, steals, frozen gifts, and how shipping works after the game.',
};

export const VIRTUAL_WE_SEO = {
  title: 'Host a Free Virtual White Elephant on Zoom',
  description:
    'Host a free virtual White Elephant, or a Zoom White Elephant, live in your browser. Works on Zoom, Teams, or Meet. Guests join with a link or party code.',
};

export const DIRTY_SANTA_SEO = {
  title: 'Dirty Santa Online or Virtual Dirty Santa',
  description:
    "Play Dirty Santa online, or virtual Dirty Santa, in your browser. It's the same game as White Elephant or Yankee Swap. Free to host on any video call.",
};

export const INVITE_SEO = {
  description:
    'Join this virtual White Elephant (or Dirty Santa). Open the link, add a gift, and play live on the call.',
  fallbackTitle: "You're invited to a StealOrReveal White Elephant",
};


export const HOME_BODY_LINKS = [
  {
    path: '/dirty-santa-online',
    text: "Looking for Dirty Santa online? It's the same game.",
  },
  {
    path: '/virtual-white-elephant',
    text: 'Host a free virtual White Elephant on Zoom, Teams, or Meet.',
  },
  {
    path: '/how-to-play',
    text: 'See how to play on a video call.',
  },
];

export const DIRTY_SANTA_SECTION = {
  heading: 'Play Dirty Santa on any video call',
  paragraphs: [
    'StealOrReveal is a free Dirty Santa game you play in the browser on any video call, including Zoom, Teams, or Meet. The host signs in with Google to start the party. Guests need no account. They join with a link or an 8-character party code.',
    "Dirty Santa, Yankee Swap, and White Elephant are the same steal-and-swap gift exchange. Gifts start wrapped. On your turn you pick a wrapped one or steal one that's been opened. After enough steals (the host sets the limit, default 3), a gift freezes and cannot be stolen again.",
  ],
};

export const VIRTUAL_WE_HOST_STEPS = [
  'Start your Zoom, Teams, or Meet call the way you usually do.',
  "On StealOrReveal, host a free game. You'll sign in with Google, then paste the invite link or 8-character party code in the call chat.",
  'Share your screen with the live board, or ask everyone to open the board in their own browser.',
  'Guests open the link or enter the party code in the browser, then add a gift. They need no account.',
  'Play live. The board shows whose turn it is, which gifts are frozen, and who holds what.',
  'After the last steal, the first player in standard mode gets one final turn. The game ends when there are no turns and no wrapped gifts left. Each winner then adds a shipping address on the end screen for the person mailing the gift. Addresses auto-delete 30 days later.',
];

export const LEGAL_LAST_UPDATED = 'November 11, 2026';

/** Privacy Policy only — bump when Privacy changes without a Terms update. */
export const PRIVACY_LAST_UPDATED = 'November 12, 2026';
