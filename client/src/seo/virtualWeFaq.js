import { FREE_CLAIM } from '../utils/freeOffer.js';

/** Visible FAQ + JSON-LD source of truth for /virtual-white-elephant ([S:vwe.faq]). */
export const VIRTUAL_WE_FAQS = [
  {
    question: 'Is a virtual White Elephant free on StealOrReveal?',
    answer: `Yes. Hosting is ${FREE_CLAIM}. Guests do not need an account to join and play.`,
  },
  {
    question: 'Do guests need an account?',
    answer:
      'No. Guests open the link or enter the 8-character party code, then add a gift. Only the host signs in with Google.',
  },
  {
    question: 'How many people can play?',
    answer:
      'A party needs at least 2 players and can hold up to 30 spots. Guests join with a link or an 8-character party code.',
  },
  {
    question: 'Does it work with Zoom, Teams, and Meet?',
    answer:
      "Yes. StealOrReveal runs in the browser alongside Zoom, Teams, or Meet. Guests don't need any app besides the video call.",
  },
  {
    question: 'Is a virtual White Elephant the same as Dirty Santa?',
    answer:
      'Yes. Dirty Santa, Yankee Swap, and White Elephant are the same steal-and-swap gift exchange. On StealOrReveal, the host sets the steal limit and whether boomerang mode is on.',
  },
  {
    question: 'How many times can a gift be stolen?',
    answer:
      'The host sets the steal limit before the game starts. The default is 3. Once a gift hits that limit, it freezes and cannot be stolen again.',
  },
  {
    question: 'How do gifts get to the winners?',
    answer:
      'When the game ends, each winner adds a shipping address on the end screen for the person mailing the gift. Addresses auto-delete 30 days later.',
  },
];