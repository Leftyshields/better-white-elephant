import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { VirtualWhiteElephant } from '../../pages/VirtualWhiteElephant.jsx';
import { VIRTUAL_WE_FAQS } from '../../seo/virtualWeFaq.js';
import { PartyModalProvider } from '../../contexts/PartyModalContext.jsx';
import { SoundProvider } from '../../contexts/SoundContext.jsx';

vi.mock('../../hooks/useAuth.js', () => ({
  useAuth: () => ({ user: null, loading: false, signInWithGoogle: vi.fn() }),
}));

vi.mock('../../hooks/useParty.js', () => ({
  useParty: () => ({ party: null, loading: false }),
}));

function renderPage() {
  return render(
    <HelmetProvider>
      <SoundProvider>
        <PartyModalProvider>
          <MemoryRouter initialEntries={['/virtual-white-elephant']}>
            <VirtualWhiteElephant />
          </MemoryRouter>
        </PartyModalProvider>
      </SoundProvider>
    </HelmetProvider>,
  );
}

describe('VIRTUAL_WE_FAQS', () => {
  it('matches FAQPage JSON-LD word for word', async () => {
    renderPage();
    for (const { question, answer } of VIRTUAL_WE_FAQS) {
      const heading = screen.getByRole('heading', { name: question });
      expect(heading).toBeInTheDocument();
      expect(heading.parentElement?.textContent).toContain(answer);
    }

    await waitFor(() => {
      const scripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
      expect(scripts.length).toBeGreaterThanOrEqual(1);
      const parsed = JSON.parse(scripts[0].textContent);
      const graph = parsed['@graph'] ?? [parsed];
      const faq = graph.find((node) => node['@type'] === 'FAQPage');
      expect(faq).toBeDefined();
      expect(faq.mainEntity).toHaveLength(VIRTUAL_WE_FAQS.length);
      faq.mainEntity.forEach((entity, index) => {
        expect(entity.name).toBe(VIRTUAL_WE_FAQS[index].question);
        expect(entity.acceptedAnswer.text).toBe(VIRTUAL_WE_FAQS[index].answer);
      });
    });
  });
});