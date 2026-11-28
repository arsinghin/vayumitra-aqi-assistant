// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { HourlyAqiPoint } from '../types/airQuality';
import { HourlyTrajectoryChart } from './HourlyTrajectoryChart';

const SAMPLE_POINTS: HourlyAqiPoint[] = [
  {
    timeIso: '2026-11-27T08:00:00Z',
    hourLabelIst: '08:00',
    aqi: 185,
    category: 'Moderate',
    pm25: 85,
  },
  {
    timeIso: '2026-11-27T09:00:00Z',
    hourLabelIst: '09:00',
    aqi: 245,
    category: 'Poor',
    pm25: 105,
  },
  {
    timeIso: '2026-11-27T10:00:00Z',
    hourLabelIst: '10:00',
    aqi: 320,
    category: 'Very Poor',
    pm25: 148,
  },
];

describe('HourlyTrajectoryChart', () => {
  it('returns null when hourly forecast is empty', () => {
    const { container } = render(
      <HourlyTrajectoryChart title="12-Hour NAQI Trajectory" hourlyForecast={[]} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders accessible list items with AQI values and IST hour labels', () => {
    render(
      <HourlyTrajectoryChart
        title="12-Hour NAQI Trajectory"
        hourlyForecast={SAMPLE_POINTS}
      />,
    );

    expect(screen.getByText('12-Hour NAQI Trajectory')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(
      screen.getByRole('listitem', { name: '09:00: NAQI 245, Poor' }),
    ).toBeInTheDocument();
    expect(screen.getByText('320')).toBeInTheDocument();
  });
});
