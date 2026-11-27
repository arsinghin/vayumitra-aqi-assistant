// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getUiCopy } from '../data/i18n';
import type { AirQualityData, IndianCity, UserProfile } from '../types/airQuality';
import { ActionPlanReadyCard } from './ActionPlanReadyCard';

const DELHI_CITY: IndianCity = {
  id: 'delhi',
  name: 'Delhi',
  nameHi: 'दिल्ली',
  state: 'Delhi NCT',
  latitude: 28.6139,
  longitude: 77.209,
};

const BASE_PROFILE: UserProfile = {
  persona: 'parents_young_children',
  commuteMode: 'car',
  routineFocus: 'morning',
  hasAirPurifier: true,
  language: 'en',
};

function makeAqi(hasValidReading = true): AirQualityData {
  return {
    city: DELHI_CITY,
    readings: {
      pm25: hasValidReading ? 115 : null,
      pm10: hasValidReading ? 190 : null,
      no2: 38,
      co: 1.1,
      o3: 32,
    },
    naqi: {
      aqi: hasValidReading ? 285 : 0,
      hasValidReading,
      category: hasValidReading ? 'Poor' : 'Good',
      dominantPollutant: 'pm25',
      dominantLabel: hasValidReading ? 'PM2.5' : 'Unavailable',
      subIndices: [],
    },
    hourlyForecast: [],
    source: 'Open-Meteo Air Quality',
    fetchedAtIso: '2026-11-27T10:00:00.000Z',
    measurementTimeIso: '2026-11-27T10:00:00.000Z',
    fromCache: false,
  };
}

describe('ActionPlanReadyCard component', () => {
  it('renders synced live AQI context and invokes onGenerate only when clicked', () => {
    const onGenerate = vi.fn();
    render(
      <ActionPlanReadyCard
        selectedCity={DELHI_CITY}
        aqiData={makeAqi(true)}
        aqiLoading={false}
        aqiError={null}
        profile={BASE_PROFILE}
        canGenerate={true}
        copy={getUiCopy('en')}
        onGenerate={onGenerate}
      />,
    );

    expect(screen.getByText('Delhi')).toBeInTheDocument();
    expect(screen.getByText('NAQI 285')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: /Generate Action Plan/i });
    expect(button).toBeEnabled();
    expect(onGenerate).not.toHaveBeenCalled();

    fireEvent.click(button);
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it('disables generation button and explains status while AQI is loading or sensors are offline', () => {
    const onGenerate = vi.fn();
    const { rerender } = render(
      <ActionPlanReadyCard
        selectedCity={DELHI_CITY}
        aqiData={null}
        aqiLoading={true}
        aqiError={null}
        profile={BASE_PROFILE}
        canGenerate={false}
        copy={getUiCopy('en')}
        onGenerate={onGenerate}
      />,
    );

    const loadingBtn = screen.getByRole('button', { name: /Generate Action Plan/i });
    expect(loadingBtn).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(/Loading live air quality/i);

    rerender(
      <ActionPlanReadyCard
        selectedCity={DELHI_CITY}
        aqiData={makeAqi(false)}
        aqiLoading={false}
        aqiError={null}
        profile={{ ...BASE_PROFILE, language: 'hi' }}
        canGenerate={false}
        copy={getUiCopy('hi')}
        onGenerate={onGenerate}
      />,
    );

    expect(screen.getByText('दिल्ली')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /कार्य योजना बनाएं/ })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(/ऑफ़लाइन/);
  });
});
