/**
 * Rules / how-to-play bodies — intent-differentiated by `variant`.
 * howto: host/player walkthrough + FAQ (AEO)
 * rules: formal rules aligned to docs/GAME_RULES.md
 */
import { Link, useNavigate } from 'react-router-dom';
import { useHostFreeGame } from '../hooks/useHostFreeGame.js';
import {
  UserGroupIcon,
  FireIcon,
  LockClosedIcon,
  ArrowPathIcon,
  TruckIcon,
  GiftIcon,
} from '@heroicons/react/24/outline';
import { HOW_TO_COPY, LANDING_COPY, RULES_TOPLINK } from '../utils/landingMarketingCopy.js';
import { HOW_TO_FAQS } from '../seo/howToFaq.js';
import { RULES_FAQS } from '../seo/rulesFaq.js';

function HostCta({ analyticsId }) {
  const navigate = useNavigate();
  const { authLoading, queueHostCtaFromRules } = useHostFreeGame();

  return (
    <div className="text-center">
      <Link
        to="/"
        aria-disabled={authLoading}
        onClick={(event) => {
          event.preventDefault();
          if (!queueHostCtaFromRules(analyticsId)) {
            return;
          }
          navigate('/');
        }}
        className={`inline-block bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-lg px-12 py-4 rounded-full shadow-[0_0_30px_rgba(139,92,246,0.5)] hover:shadow-[0_0_40px_rgba(139,92,246,0.7)] transform hover:scale-105 transition-all duration-300${authLoading ? ' pointer-events-none opacity-60 cursor-wait' : ''}`}
      >
        {LANDING_COPY.primaryCta}
      </Link>
    </div>
  );
}

function HowToBody() {
  return (
    <>
      <div className="text-center mb-16">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-6">
          <div className="text-6xl animate-bounce shrink-0">🎁</div>
          <h1 className="min-w-0 break-words text-4xl sm:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-purple-300 to-pink-300">
            {HOW_TO_COPY.h1}
          </h1>
        </div>
        <p className="text-xl text-slate-300 max-w-2xl mx-auto">{HOW_TO_COPY.intro}</p>
        <p className="text-slate-400 mt-4 max-w-2xl mx-auto">
          {HOW_TO_COPY.toplinkPrefix}
          <Link to="/virtual-white-elephant" className="text-purple-300 hover:text-white underline">
            {HOW_TO_COPY.toplinkLink}
          </Link>
          {HOW_TO_COPY.toplinkSuffix}
        </p>
      </div>

      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-8 mb-10">
        <h2 className="text-3xl font-bold text-white mb-4">Before the call</h2>
        <ol className="list-decimal pl-5 space-y-3 text-slate-300">
          <li>Create a free game and set your price limit and optional boomerang mode.</li>
          <li>Invite teammates with a link or share the party code.</li>
          <li>Everyone adds a gift (paste an Amazon or Etsy link, or enter details manually).</li>
          <li>Join Zoom, Teams, or Meet as usual, and open StealOrReveal beside the call.</li>
        </ol>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-16">
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="bg-purple-500/20 p-3 rounded-xl">
              <UserGroupIcon className="w-8 h-8 text-purple-300" />
            </div>
            <h2 className="text-2xl font-bold text-white">On your turn</h2>
          </div>
          <ul className="list-disc pl-5 space-y-2 text-slate-300">
            <li>
              On your turn, pick a wrapped gift or steal one that&apos;s been opened. Either one ends
              your turn.
            </li>
            <li>If someone steals your gift, you go next.</li>
            <li>You can&apos;t pick the gift you brought, unless it&apos;s the last one left.</li>
          </ul>
          <p className="mt-4 text-sm text-slate-400">
            When a gift is stolen from you, you can&apos;t steal it right back on your next turn. Pick
            a wrapped gift or steal a different one.
          </p>
        </div>

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="bg-red-500/20 p-3 rounded-xl">
              <FireIcon className="w-8 h-8 text-red-300" />
            </div>
            <h2 className="text-2xl font-bold text-white">Steals &amp; freezes</h2>
          </div>
          <p className="text-slate-300 leading-relaxed mb-4">
            Stealing passes the turn to the person you stole from. After enough steals, a gift is{' '}
            <strong className="text-cyan-300">frozen</strong> and cannot be stolen again.
          </p>
          <div className="flex items-center gap-2 pt-4 border-t border-white/5">
            <LockClosedIcon className="w-5 h-5 text-slate-400" />
            <p className="text-sm text-slate-400">
              Steal count does not reset when gifts swap in boomerang mode.
            </p>
          </div>
        </div>

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="bg-blue-500/20 p-3 rounded-xl">
              <ArrowPathIcon className="w-8 h-8 text-blue-300" />
            </div>
            <h2 className="text-2xl font-bold text-white">Standard vs boomerang</h2>
          </div>
          <p className="text-sm text-slate-400 mb-2">
            <strong className="text-slate-300">Standard:</strong> Everyone takes a turn, then the first
            player gets one final turn.
          </p>
          <p className="text-sm text-slate-400">
            <strong className="text-slate-300">Boomerang:</strong> After the forward pass, order runs in
            reverse so everyone can swap again.
          </p>
        </div>

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="bg-green-500/20 p-3 rounded-xl">
              <TruckIcon className="w-8 h-8 text-green-300" />
            </div>
            <h2 className="text-2xl font-bold text-white">After the game</h2>
          </div>
          <p className="text-slate-300 leading-relaxed">
            After the game, add your shipping address on the end screen so the person mailing your gift can ship it. It auto-deletes 30 days after the game ends.
          </p>
        </div>
      </div>

      <p className="text-center text-slate-400 mb-10">
        Need the formal rulebook?{' '}
        <Link to="/rules" className="text-purple-300 hover:text-white underline">
          Read White Elephant rules
        </Link>
        .
      </p>

      <div id="faq" className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-8 mb-16">
        <h2 className="text-3xl font-bold text-white mb-6">Frequently Asked Questions</h2>
        <div className="space-y-6">
          {HOW_TO_FAQS.map((item, index) => (
            <div
              key={item.question}
              className={index < HOW_TO_FAQS.length - 1 ? 'border-b border-white/5 pb-4' : undefined}
            >
              <h3 className="text-lg font-semibold text-white mb-2">{item.question}</h3>
              <p className="text-slate-300">{item.answer}</p>
            </div>
          ))}
        </div>
      </div>

      <HostCta analyticsId="howto_cta" />
    </>
  );
}

function RulesBody() {
  return (
    <>
      <div className="text-center mb-16">
        <div className="flex items-center justify-center gap-4 mb-6">
          <div className="text-6xl animate-bounce">🎁</div>
          <h1 className="text-5xl md:text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-purple-300 to-pink-300">
            White Elephant Rules
          </h1>
        </div>
        <p className="text-xl text-slate-300 max-w-2xl mx-auto">
          How StealOrReveal enforces White Elephant (Dirty Santa) play: one gift per person, steal
          chains, freezes, and the Player 1 final turn in standard mode.
        </p>
        <p className="text-slate-400 mt-4 max-w-2xl mx-auto">
          {RULES_TOPLINK.prefix}
          <Link to="/virtual-white-elephant" className="text-purple-300 hover:text-white underline">
            {RULES_TOPLINK.link}
          </Link>
          {RULES_TOPLINK.suffix}
        </p>
      </div>

      <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-8 mb-16">
        <h2 className="text-3xl font-bold text-white mb-6 flex items-center gap-3">
          <GiftIcon className="w-8 h-8 text-purple-300" />
          Core Rules
        </h2>

        <div className="space-y-6">
          <div className="border-l-4 border-purple-500 pl-4">
            <h3 className="text-xl font-semibold text-white mb-2">One Gift Per Person</h3>
            <p className="text-slate-300 mb-2">
              In Standard Phase, if you already have a gift, you <strong>cannot</strong> pick or steal
              another one. You can skip your turn to keep your gift.
            </p>
            <p className="text-slate-400 text-sm">
              <strong>Exception:</strong> Player 1 gets a final turn at the end where they can act even
              if they have a gift (the &quot;bookend&quot; rule).
            </p>
          </div>

          <div className="border-l-4 border-red-500 pl-4">
            <h3 className="text-xl font-semibold text-white mb-2">Steal Chains</h3>
            <p className="text-slate-300 mb-2">
              When someone steals from you, <strong>you become the active player immediately</strong>.
              The turn order pauses until you pick a new gift or steal from someone else.
            </p>
            <p className="text-slate-400 text-sm">
              This creates steal chains where the action can bounce between players.
            </p>
          </div>

          <div className="border-l-4 border-blue-500 pl-4">
            <h3 className="text-xl font-semibold text-white mb-2">U-Turn Prevention</h3>
            <p className="text-slate-300 mb-2">
              You <strong>cannot</strong> immediately steal back a gift that was just stolen from you
              on the same turn.
            </p>
            <p className="text-slate-400 text-sm">
              Pick a wrapped gift or steal a different one instead.
            </p>
          </div>

          <div className="border-l-4 border-cyan-500 pl-4">
            <h3 className="text-xl font-semibold text-white mb-2">Frozen Gifts &amp; Steal Count</h3>
            <p className="text-slate-300 mb-2">
              After the configured steal limit (default 3), a gift is frozen and cannot be stolen.
              Steal count never resets on a swap.
            </p>
            <p className="text-slate-400 text-sm">
              The game never ends while wrapped gifts remain.
            </p>
          </div>

          <div className="border-l-4 border-green-500 pl-4">
            <h3 className="text-xl font-semibold text-white mb-2">Boomerang Phase</h3>
            <p className="text-slate-300 mb-2">
              In Boomerang Mode, players can <strong>swap</strong> gifts even if they already have one.
            </p>
            <p className="text-slate-400 text-sm">
              Turn order reverses after the forward pass, giving everyone another chance to improve
              their gift.
            </p>
          </div>
        </div>
      </div>

      <div id="faq" className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-8 mb-16">
        <h2 className="text-3xl font-bold text-white mb-6">Frequently Asked Questions</h2>
        <div className="space-y-6">
          {RULES_FAQS.map((item, index) => (
            <div
              key={item.question}
              className={index < RULES_FAQS.length - 1 ? 'border-b border-white/5 pb-4' : undefined}
            >
              <h3 className="text-lg font-semibold text-white mb-2">{item.question}</h3>
              <p className="text-slate-300">{item.answer}</p>
            </div>
          ))}
        </div>
      </div>

      <p className="text-center text-slate-400 mb-10">
        New to hosting?{' '}
        <Link to="/how-to-play" className="text-purple-300 hover:text-white underline">
          See how to play on a video call
        </Link>
        .
      </p>

      <HostCta analyticsId="rules_cta" />
    </>
  );
}

export function RulesContent({ variant = 'howto' }) {
  return (
    <div className="min-h-screen bg-slate-950">
      <div className="max-w-4xl mx-auto pt-24 pb-16 px-4">
        {variant === 'rules' ? <RulesBody /> : <HowToBody />}
      </div>
    </div>
  );
}
