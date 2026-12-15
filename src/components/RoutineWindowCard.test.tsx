// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getUiCopy } from '../data/i18n';
import type { RoutineWindowGuidance } from '../types/airQuality';
import { RoutineWindowCard } from './RoutineWindowCard';

const SAMPLE_WINDOWS: RoutineWindowGuidance[] = [
  {
    period: 'Morning',
    timeWindow: '6:00 AM – 10:00 AM IST',
    riskLevel: 'high_risk',
    riskLabel: 'High Risk',
    headline: 'Keep children indoors during morning inversion',
    outdoorGuidance: 'Postpone outdoor runs until afternoon dispersion.',
    commuteAction: 'Switch car ventilation to recirculate mode.',
    tripChainingTip: 'Combine school drop-off with pharmacy errands.',
    whyItMatters: 'Cool surface layers trap fine PM2.5 close to roads.',
    estimatedImpact: '~38% lower PM2.5 inhalation',
  },
  {
    period: 'Afternoon',
    timeWindow: '1:00 PM – 4:00 PM IST',
    riskLevel: 'safe',
    riskLabel: 'Safer Window',
    headline: 'Best window for brief cross-ventilation',
    outdoorGuidance: 'Open opposite windows for 20 minutes while wind picks up.',
    commuteAction: 'Prefer metro or shaded walk routes.',
    tripChainingTip: 'Batch grocery errands during midday dip.',
    whyItMatters: 'Higher mixing height dilutes trapped particulate plumes.',
    estimatedImpact: '~25% fresher indoor air exchange',
  },
  {
    period: 'Evening',
    timeWindow: '6:00 PM – 9:30 PM IST',
    riskLevel: 'caution',
    riskLabel: 'Moderate Caution',
    headline: 'Limit vigorous street-side exercise',
    outdoorGuidance: 'Wear an N95 mask along arterial intersections.',
    commuteAction: 'Avoid peak two-wheeler congestion corridors.',
    tripChainingTip: 'Complete return errands before 7 PM.',
    whyItMatters: 'Evening rush emissions build up rapidly after sunset.',
    estimatedImpact: '~22% lower rush-hour exposure',
  },
];

describe('RoutineWindowCard', () => {
  it('renders Morning/Afternoon/Evening periods and safe/caution/high_risk badges cleanly', () => {
    const copy = getUiCopy('en');

    render(
      <div>
        {SAMPLE_WINDOWS.map((item) => (
          <RoutineWindowCard key={item.period} windowItem={item} copy={copy} />
        ))}
      </div>,
    );

    expect(screen.getByRole('heading', { name: 'Morning' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Afternoon' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Evening' })).toBeInTheDocument();

    expect(screen.getByText('High Risk')).toBeInTheDocument();
    expect(screen.getByText('Safer Window')).toBeInTheDocument();
    expect(screen.getByText('Moderate Caution')).toBeInTheDocument();
    expect(screen.getByText('~38% lower PM2.5 inhalation')).toBeInTheDocument();
    expect(screen.getByText('~25% fresher indoor air exchange')).toBeInTheDocument();
    expect(screen.getByText('~22% lower rush-hour exposure')).toBeInTheDocument();
  });
});
