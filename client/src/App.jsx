/**
 * Main App Component
 */
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { useLayoutEffect } from 'react';
import { Header } from './components/Header.jsx';
import { Home } from './pages/Home.jsx';
import { Party } from './pages/Party.jsx';
import { Profile } from './pages/Profile.jsx';
import { Rules } from './pages/Rules.jsx';
import { HowToPlay } from './pages/HowToPlay.jsx';
import { VirtualWhiteElephant } from './pages/VirtualWhiteElephant.jsx';
import { DirtySantaOnline } from './pages/DirtySantaOnline.jsx';
import { Terms } from './pages/Terms.jsx';
import { Privacy } from './pages/Privacy.jsx';
import { Contact } from './pages/Contact.jsx';
import { trackPageView } from './utils/analytics.js';
import { PartyModalProvider } from './contexts/PartyModalContext.jsx';
import { SoundProvider } from './contexts/SoundContext.jsx';

// Component to track page views
function PageViewTracker() {
  const location = useLocation();

  useLayoutEffect(() => {
    let cancelled = false;
    let outerFrame = 0;
    let innerFrame = 0;
    outerFrame = requestAnimationFrame(() => {
      innerFrame = requestAnimationFrame(() => {
        if (!cancelled) {
          trackPageView(location.pathname);
        }
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(outerFrame);
      cancelAnimationFrame(innerFrame);
    };
  }, [location.pathname]);

  return null;
}

function App() {
  return (
    <SoundProvider>
      <PartyModalProvider>
        <BrowserRouter>
          <PageViewTracker />
          <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900 via-slate-900 to-black pt-24">
            <Header />
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/party/:partyId" element={<Party />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/rules" element={<Rules />} />
              <Route path="/how-to-play" element={<HowToPlay />} />
              <Route path="/virtual-white-elephant" element={<VirtualWhiteElephant />} />
              <Route path="/dirty-santa-online" element={<DirtySantaOnline />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/contact" element={<Contact />} />
            </Routes>
          </div>
        </BrowserRouter>
      </PartyModalProvider>
    </SoundProvider>
  );
}

export default App;


