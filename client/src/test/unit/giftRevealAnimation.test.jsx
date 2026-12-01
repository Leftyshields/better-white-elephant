import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GiftCard } from '../../components/GiftCard.jsx';

describe('gift reveal animation', () => {
  it('starts on the mystery box when a just-picked gift is already flagged to reveal', () => {
    render(
      <GiftCard
        gift={{ id: 'g1', title: 'Wireless Charger for iPhone', submitterId: 'host' }}
        isWrapped={false}
        revealingGiftId="g1"
        currentPlayerId="guest"
        userId="host"
      />,
    );

    expect(screen.getByText(/mystery gift/i)).toBeInTheDocument();
    expect(screen.queryByText('Wireless Charger for iPhone')).not.toBeInTheDocument();
  });

  it('shows an already-opened gift immediately when nothing is revealing', () => {
    render(
      <GiftCard
        gift={{ id: 'g1', title: 'Wireless Charger for iPhone', submitterId: 'host' }}
        isWrapped={false}
        revealingGiftId={null}
        currentPlayerId="guest"
        userId="host"
      />,
    );

    expect(screen.getByText('Wireless Charger for iPhone')).toBeInTheDocument();
    expect(screen.queryByText(/mystery gift/i)).not.toBeInTheDocument();
  });
});
