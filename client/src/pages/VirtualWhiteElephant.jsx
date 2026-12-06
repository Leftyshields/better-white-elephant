/**
 * Cornerstone: virtual white elephant / remote teams
 */
import { Link, useNavigate } from 'react-router-dom';
import { SEO } from '../components/SEO.jsx';
import { Footer } from '../components/Footer.jsx';
import { useHostFreeGame } from '../hooks/useHostFreeGame.js';
import {
  LANDING_COPY,
  VIRTUAL_WE_FREE,
  VIRTUAL_WE_H1,
  VIRTUAL_WE_HOST_STEPS,
  VIRTUAL_WE_HOW_HEADING,
  VIRTUAL_WE_HOW_LEAD,
  VIRTUAL_WE_HR_BODY,
  VIRTUAL_WE_INTRO,
  VIRTUAL_WE_LAST_UPDATED,
  VIRTUAL_WE_SEO,
  VIRTUAL_WE_SHIP,
  VIRTUAL_WE_STEAL,
} from '../utils/landingMarketingCopy.js';
import { VIRTUAL_WE_FAQS } from '../seo/virtualWeFaq.js';
import { absoluteUrl } from '../seo/marketingRoutes.js';
import { faqPageJsonLd, howToJsonLd, webApplicationJsonLd } from '../seo/jsonLd.js';

const STEPS = {
  name: 'Host a virtual White Elephant for remote teams',
  description: VIRTUAL_WE_SEO.description,
  steps: VIRTUAL_WE_HOST_STEPS,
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
        jsonLd={[
          howToJsonLd(STEPS, pageUrl),
          faqPageJsonLd(VIRTUAL_WE_FAQS, pageUrl),
          webApplicationJsonLd({
            name: 'StealOrReveal',
            description: VIRTUAL_WE_SEO.description,
            url: pageUrl,
          }),
        ]}
      />
      <main className="min-h-screen bg-slate-950">
        <article className="max-w-3xl mx-auto pt-24 pb-16 px-4">
          <h1 className="text-4xl md:text-5xl font-extrabold text-white mb-6">{VIRTUAL_WE_H1}</h1>
          {VIRTUAL_WE_INTRO.map((paragraph) => (
            <p key={paragraph.slice(0, 40)} className="text-lg text-slate-300 mb-4">
              {paragraph}
            </p>
          ))}

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">{VIRTUAL_WE_FREE.heading}</h2>
          {VIRTUAL_WE_FREE.paragraphs.map((paragraph) => (
            <p key={paragraph.slice(0, 40)} className="text-slate-300 mb-4">
              {paragraph}
            </p>
          ))}

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">{VIRTUAL_WE_HOW_HEADING}</h2>
          <p className="text-slate-300 mb-4">{VIRTUAL_WE_HOW_LEAD}</p>
          <ol className="list-decimal pl-5 space-y-3 text-slate-300 mb-8">
            {STEPS.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">{VIRTUAL_WE_STEAL.heading}</h2>
          {VIRTUAL_WE_STEAL.paragraphs.map((paragraph) => (
            <p key={paragraph.slice(0, 40)} className="text-slate-300 mb-4">
              {paragraph}
            </p>
          ))}
          <p className="text-slate-300 mb-8">
            Want every detail? Read the{' '}
            <Link to="/rules" className="text-purple-300 hover:text-white underline">
              {VIRTUAL_WE_STEAL.rulesLinkText}
            </Link>
            .
          </p>

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">{VIRTUAL_WE_SHIP.heading}</h2>
          {VIRTUAL_WE_SHIP.paragraphs.map((paragraph) => (
            <p key={paragraph.slice(0, 40)} className="text-slate-300 mb-4">
              {paragraph}
            </p>
          ))}

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">Why teams use a live board</h2>
          <p className="text-slate-300 mb-4">
            Screen-sharing a slide deck or chat thread falls apart once steals start. A shared live
            board shows who holds what, which gifts are frozen, and whose turn it is so hybrid and
            remote parties stay fair.
          </p>

          <h2 className="text-2xl font-bold text-white mt-10 mb-4">HR-friendly defaults</h2>
          <p className="text-slate-300 mb-8">{VIRTUAL_WE_HR_BODY}</p>

          <div id="faq" className="mb-10">
            <h2 className="text-2xl font-bold text-white mb-6">Frequently asked questions</h2>
            <div className="space-y-6">
              {VIRTUAL_WE_FAQS.map((item, index) => (
                <div
                  key={item.question}
                  className={index < VIRTUAL_WE_FAQS.length - 1 ? 'border-b border-white/10 pb-4' : undefined}
                >
                  <h3 className="text-lg font-semibold text-white mb-2">{item.question}</h3>
                  <p className="text-slate-300">{item.answer}</p>
                </div>
              ))}
            </div>
          </div>

          <p className="text-slate-400 mb-10">
            Prefer step-by-step play help?{' '}
            <Link
              to="/how-to-play"
              className="inline-block py-2 text-purple-300 hover:text-white underline"
            >
              How to play
            </Link>
            {' · '}
            <Link
              to="/rules"
              className="inline-block py-2 text-purple-300 hover:text-white underline"
            >
              Full rules
            </Link>
            {' · '}
            <Link
              to="/dirty-santa-online"
              className="inline-block py-2 text-purple-300 hover:text-white underline"
            >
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
            <p className="text-sm text-slate-400 mt-4">Last updated {VIRTUAL_WE_LAST_UPDATED}</p>
          </div>
        </article>
        <Footer />
      </main>
    </>
  );
}