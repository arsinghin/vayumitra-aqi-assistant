// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getUiCopy } from '../data/i18n';
import type { CommunityBulletin } from '../types/airQuality';
import { CommunityBulletinCard } from './CommunityBulletinCard';

const COPY_EN = getUiCopy('en');

const SAMPLE_BULLETIN: CommunityBulletin = {
  title: 'Delhi RWA Smog Advisory',
  safeWindowSummary: 'Safest outdoor window: 2:00 PM – 4:00 PM IST.',
  advisorySummary: 'Avoid open waste burning and pause morning outdoor sports.',
  communityActions: ['Share school-run carpools', 'Sprinkle dust-prone pathways'],
  shareText: 'Delhi RWA Advisory: Keep kids indoors until 2 PM.',
};

describe('CommunityBulletinCard', () => {
  it('renders loading skeleton while loading and null when empty', () => {
    const { rerender, container } = render(
      <CommunityBulletinCard bulletin={null} loading={true} copy={COPY_EN} />,
    );
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');

    rerender(<CommunityBulletinCard bulletin={null} loading={false} copy={COPY_EN} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders bulletin content and copies share text to clipboard with confirmation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(
      <CommunityBulletinCard bulletin={SAMPLE_BULLETIN} loading={false} copy={COPY_EN} />,
    );

    expect(screen.getByText('Delhi RWA Smog Advisory')).toBeInTheDocument();
    expect(screen.getByText('Share school-run carpools')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: COPY_EN.copyBulletin }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(SAMPLE_BULLETIN.shareText);
      expect(screen.getAllByText(COPY_EN.copiedBulletin).length).toBeGreaterThan(0);
    });
  });

  it('shows accessible error alert when both clipboard API and fallback copy fail', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn().mockReturnValue(false),
    });

    render(
      <CommunityBulletinCard bulletin={SAMPLE_BULLETIN} loading={false} copy={COPY_EN} />,
    );

    fireEvent.click(screen.getByRole('button', { name: COPY_EN.copyBulletin }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Unable to copy automatically/i,
      );
    });
  });
});
