/**
 * Cornerstone: dirty santa online synonym cluster
 */
import { Link, useNavigate } from 'react-router-dom';
import { SEO } from '../components/SEO.jsx';
import { Footer } from '../components/Footer.jsx';
import { useHostFreeGame } from '../hooks/useHostFreeGame.js';
import { DIRTY_SANTA_SEO, LANDING_COPY } from '../utils/landingMarketingCopy.js';
import { absoluteUrl } from '../seo/marketingRoutes.js';
import { faqPageJsonLd } from '../seo/jsonLd.js';

const FAQS = [
  {
    question: 'Is Dirty Santa the same as White Elephant?',
    answer:
      'For StealOrReveal, yes—Dirty Santa and White Elephant are the same steal-and-swap gift exchange. Hosts set the steal limit and optional boomerang round.',
  },
  {
    question: 'Can I play Dirty Santa online on a video call?',
    answer:
      'Yes. Open StealOrReveal in the browser during Zoom, Teams, or Meet. Guests join with a link or party code while you stay on the call.',
  },
  {
    question: 'Is Dirty Santa online free?',
    answer: 'Hosting on StealOrReveal is free. Guests do not need a paid account to join and play.',
  },
];

export function DirtySantaOnline() {
  const navigate = useNavigate();
  const { authLoading, queueHostCtaFromRules } = useHostFreeGame();
  const pageUrl = absoluteUrl('/dirty-santa-online');

  return (
    <>
      <SEO
        title={DIRTY_SANTA_SEO.title}
        description={DIRTY_SANTA_SEO.description}
        url="/dirty-santa-online"
        jsonLd={faqPageJsonLd(FAQS, pageUrl)}
      />
      <main className="min-h-screen bg-slate-950">
        <article className="max-w-3xl mx-auto pt-24 pb-16 px-4">
          <h1 className="text-4xl md:text-5xl font-extrabold text-white mb-6">
            Dirty Santa online — free steal-and-swap gift exchange
          </h1>
          <p className="text-lg text-slate-300 mb-8">
            Looking for Dirty Santa online? StealOrReveal runs the same game many teams call White
            Elephant or Yankee Swap: unwrap, steal, freeze, and laugh together—live in your browser on
            the call you already scheduled.
          </p>

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">Dirty Santa vs White Elephant</h2>
          <p className="text-slate-300 mb-8">
            Names vary by region, but the fun is the same. On StealOrReveal there is one engine: gifts
            start wrapped, players pick or steal, steal chains bounce the turn, and gifts freeze after
            enough steals. Optional boomerang mode adds a reverse pass for more chaos.
          </p>

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">Play on your existing call</h2>
          <p className="text-slate-300 mb-8">
            You do not need a second meeting tool. Share your screen or let everyone open the board on
            their laptop. The game tracks whose turn it is so remote and hybrid groups stay aligned.
          </p>

          <div id="faq" className="bg-white/5 border border-white/10 rounded-2xl p-8 mb-12">
            <h2 className="text-2xl font-bold text-white mb-6">FAQ</h2>
            <div className="space-y-6">
              {FAQS.map((item, index) => (
                <div
                  key={item.question}
                  className={index < FAQS.length - 1 ? 'border-b border-white/5 pb-4' : undefined}
                >
                  <h3 className="text-lg font-semibold text-white mb-2">{item.question}</h3>
                  <p className="text-slate-300">{item.answer}</p>
                </div>
              ))}
            </div>
          </div>

          <p className="text-slate-400 mb-10">
            <Link to="/virtual-white-elephant" className="text-purple-300 hover:text-white underline">
              Virtual White Elephant for remote teams
            </Link>
            {' · '}
            <Link to="/how-to-play" className="text-purple-300 hover:text-white underline">
              How to play
            </Link>
            {' · '}
            <Link to="/rules" className="text-purple-300 hover:text-white underline">
              Rules
            </Link>
          </p>

          <div className="text-center">
            <Link
              to="/"
              aria-disabled={authLoading}
              onClick={(event) => {
                event.preventDefault();
                if (!queueHostCtaFromRules('dirty_santa_cta')) return;
                navigate('/');
              }}
              className={`inline-block bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-lg px-12 py-4 rounded-full${authLoading ? ' pointer-events-none opacity-60 cursor-wait' : ''}`}
            >
              {LANDING_COPY.primaryCta}
            </Link>
          </div>
        </article>
        <Footer />
      </main>
    </>
  );
}
