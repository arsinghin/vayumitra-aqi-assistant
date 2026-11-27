// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getUiCopy } from '../data/i18n';
import type { AirQualityData } from '../types/airQuality';
import { AirQualityHero } from './AirQualityHero';

function createHeroData(hasValidReading: boolean): AirQualityData {
  return {
    city: {
      id: 'kochi',
      name: 'Kochi',
      nameHi: 'कोच्चि',
      state: 'Kerala',
      latitude: 9.9312,
      longitude: 76.2673,
    },
    readings: {
      pm25: hasValidReading ? 34 : null,
      pm10: hasValidReading ? 65 : null,
      no2: null,
      co: null,
      o3: null,
    },
    naqi: {
      aqi: hasValidReading ? 62 : 0,
      hasValidReading,
      category: hasValidReading ? 'Satisfactory' : 'Good',
      dominantPollutant: 'pm10',
      dominantLabel: hasValidReading ? 'PM10' : 'Unavailable',
      subIndices: [
        {
          pollutant: 'pm25',
          label: 'PM2.5',
          unit: 'µg/m³',
          concentration: hasValidReading ? 34 : null,
          subIndex: hasValidReading ? 57 : null,
          category: hasValidReading ? 'Satisfactory' : null,
        },
        {
          pollutant: 'pm10',
          label: 'PM10',
          unit: 'µg/m³',
          concentration: hasValidReading ? 65 : null,
          subIndex: hasValidReading ? 62 : null,
          category: hasValidReading ? 'Satisfactory' : null,
        },
      ],
    },
    hourlyForecast: [],
    source: 'Open-Meteo Air Quality',
    fetchedAtIso: '2026-11-27T10:00:00.000Z',
    measurementTimeIso: '2026-11-27T10:00:00.000Z',
    fromCache: false,
  };
}

describe('AirQualityHero component', () => {
  it('renders live NAQI score, provenance coordinates, and source metadata', () => {
    render(
      <AirQualityHero
        aqiData={createHeroData(true)}
        loading={false}
        error={null}
        language="en"
        copy={getUiCopy('en')}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Kochi' })).toBeInTheDocument();
    expect(screen.getByTestId('live-naqi-score')).toHaveTextContent('62');
    expect(screen.getByText(/Open-Meteo Air Quality/)).toBeInTheDocument();
    expect(screen.getByText(/9\.93°N, 76\.27°E/)).toBeInTheDocument();
  });

  it('displays explicit Sensor Unavailable badge with no fake zero score when all sensors are offline', () => {
    render(
      <AirQualityHero
        aqiData={createHeroData(false)}
        loading={false}
        error={null}
        language="en"
        copy={getUiCopy('en')}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText('Sensor Unavailable')).toBeInTheDocument();
    expect(screen.queryByText('Good')).not.toBeInTheDocument();
  });

  it('renders recoverable alert state with retry handler on fetch failure', () => {
    const onRetry = vi.fn();
    render(
      <AirQualityHero
        aqiData={null}
        loading={false}
        error="Upstream network error"
        language="en"
        copy={getUiCopy('en')}
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Upstream network error');
    fireEvent.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
