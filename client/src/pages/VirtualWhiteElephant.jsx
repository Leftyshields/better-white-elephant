/**
 * Cornerstone: virtual white elephant / remote teams
 */
import { Link, useNavigate } from 'react-router-dom';
import { SEO } from '../components/SEO.jsx';
import { Footer } from '../components/Footer.jsx';
import { useHostFreeGame } from '../hooks/useHostFreeGame.js';
import { LANDING_COPY, VIRTUAL_WE_SEO } from '../utils/landingMarketingCopy.js';
import { absoluteUrl } from '../seo/marketingRoutes.js';
import { howToJsonLd } from '../seo/jsonLd.js';

const STEPS = {
  name: 'Host a virtual White Elephant for remote teams',
  description: VIRTUAL_WE_SEO.description,
  steps: [
    'Open StealOrReveal and host a free game.',
    'Share the invite link or party code with your distributed team.',
    'Join your usual Zoom, Teams, or Meet call; play in the browser beside it.',
    'Run steals and reveals live—the board tracks turns and frozen gifts.',
    'Collect shipping addresses on the end screen after the game.',
  ],
};

export function VirtualWhiteElephant() {
  const navigate = useNavigate();
  const { authLoading, queueHostCtaFromRules } = useHostFreeGame();
  const pageUrl = absoluteUrl('/virtual-white-elephant');

  return (
    <>
      <SEO
        title={VIRTUAL_WE_SEO.title}
        description={VIRTUAL_WE_SEO.description}
        url="/virtual-white-elephant"
        jsonLd={howToJsonLd(STEPS, pageUrl)}
      />
      <main className="min-h-screen bg-slate-950">
        <article className="max-w-3xl mx-auto pt-24 pb-16 px-4">
          <h1 className="text-4xl md:text-5xl font-extrabold text-white mb-6">
            Virtual White Elephant for remote teams
          </h1>
          <p className="text-lg text-slate-300 mb-8">
            StealOrReveal is a free online White Elephant gift exchange built for distributed teams.
            Everyone stays on the Zoom, Teams, or Meet call they already planned—the game runs in the
            browser, keeps turn order honest, and handles steals without a spreadsheet.
          </p>

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">Why teams use a live board</h2>
          <p className="text-slate-300 mb-4">
            Screen-sharing a slide deck or chat thread falls apart once steals start. A shared live
            board shows who holds what, which gifts are frozen, and whose turn it is so hybrid and
            remote parties stay fair.
          </p>

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">How a remote exchange works</h2>
          <ol className="list-decimal pl-5 space-y-3 text-slate-300 mb-8">
            {STEPS.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">HR-friendly defaults</h2>
          <p className="text-slate-300 mb-8">
            Set a price limit and rules before kickoff so everyone sees the same expectations. Guests
            join with a link or party code—no separate install. When you are done, shipping addresses
            live on the end screen and auto-delete later.
          </p>

          <p className="text-slate-400 mb-10">
            Prefer step-by-step play help?{' '}
            <Link to="/how-to-play" className="text-purple-300 hover:text-white underline">
              How to play
            </Link>
            {' · '}
            <Link to="/rules" className="text-purple-300 hover:text-white underline">
              Full rules
            </Link>
            {' · '}
            <Link to="/dirty-santa-online" className="text-purple-300 hover:text-white underline">
              Dirty Santa online
            </Link>
          </p>

          <div className="text-center">
            <Link
              to="/"
              aria-disabled={authLoading}
              onClick={(event) => {
                event.preventDefault();
                if (!queueHostCtaFromRules('virtual_we_cta')) return;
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
