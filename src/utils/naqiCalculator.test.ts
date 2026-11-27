import { describe, expect, it } from 'vitest';
import {
  calculateIndianNaqi,
  calculatePollutantSubIndex,
  getNaqiCategory,
} from './naqiCalculator';

describe('CPCB Indian NAQI Calculator', () => {
  it('maps NAQI scores to official CPCB categories at exact boundaries', () => {
    expect(getNaqiCategory(0)).toBe('Good');
    expect(getNaqiCategory(50)).toBe('Good');
    expect(getNaqiCategory(51)).toBe('Satisfactory');
    expect(getNaqiCategory(100)).toBe('Satisfactory');
    expect(getNaqiCategory(101)).toBe('Moderate');
    expect(getNaqiCategory(200)).toBe('Moderate');
    expect(getNaqiCategory(201)).toBe('Poor');
    expect(getNaqiCategory(300)).toBe('Poor');
    expect(getNaqiCategory(301)).toBe('Very Poor');
    expect(getNaqiCategory(400)).toBe('Very Poor');
    expect(getNaqiCategory(401)).toBe('Severe');
    expect(getNaqiCategory(500)).toBe('Severe');
  });

  it('computes accurate sub-indices across PM2.5, PM10, NO2, CO, and O3', () => {
    // PM2.5 exact band ceilings and +0.1 step-crossing transitions
    expect(calculatePollutantSubIndex('pm25', 30)).toBe(50);
    expect(calculatePollutantSubIndex('pm25', 30.1)).toBe(51);
    expect(calculatePollutantSubIndex('pm25', 60)).toBe(100);
    expect(calculatePollutantSubIndex('pm25', 60.1)).toBe(101);
    expect(calculatePollutantSubIndex('pm25', 90)).toBe(200);
    expect(calculatePollutantSubIndex('pm25', 90.1)).toBe(201);
    expect(calculatePollutantSubIndex('pm25', 120)).toBe(300);
    expect(calculatePollutantSubIndex('pm25', 120.1)).toBe(301);
    expect(calculatePollutantSubIndex('pm25', 250)).toBe(400);
    expect(calculatePollutantSubIndex('pm25', 250.1)).toBe(401);
    expect(calculatePollutantSubIndex('pm25', 420)).toBe(500);

    // PM10: 50 -> 50, 250 -> 200, 430 -> 400
    expect(calculatePollutantSubIndex('pm10', 50)).toBe(50);
    expect(calculatePollutantSubIndex('pm10', 250)).toBe(200);
    expect(calculatePollutantSubIndex('pm10', 430)).toBe(400);

    // NO2: 40 -> 50, 180 -> 200
    expect(calculatePollutantSubIndex('no2', 40)).toBe(50);
    expect(calculatePollutantSubIndex('no2', 180)).toBe(200);

    // CO (mg/m³): 1.0 -> 50, 2.0 -> 100, 10.0 -> 200
    expect(calculatePollutantSubIndex('co', 1.0)).toBe(50);
    expect(calculatePollutantSubIndex('co', 2.0)).toBe(100);
    expect(calculatePollutantSubIndex('co', 10.0)).toBe(200);

    // O3 (µg/m³): 50 -> 50, 168 -> 200, 208 -> 300
    expect(calculatePollutantSubIndex('o3', 50)).toBe(50);
    expect(calculatePollutantSubIndex('o3', 168)).toBe(200);
    expect(calculatePollutantSubIndex('o3', 208)).toBe(300);
  });

  it('handles missing or invalid pollutant values safely', () => {
    expect(calculatePollutantSubIndex('pm25', null)).toBeNull();
    expect(calculatePollutantSubIndex('pm25', undefined)).toBeNull();
    expect(calculatePollutantSubIndex('pm25', -5)).toBeNull();
    expect(calculatePollutantSubIndex('pm25', Number.NaN)).toBeNull();
  });

  it('selects the maximum sub-index and identifies the dominant pollutant', () => {
    const result = calculateIndianNaqi({
      pm25: 185, // Very Poor (~351)
      pm10: 210, // Moderate (~174)
      no2: 45,
      co: 1.2,
      o3: 32,
    });

    expect(result.hasValidReading).toBe(true);
    expect(result.dominantPollutant).toBe('pm25');
    expect(result.dominantLabel).toBe('PM2.5');
    expect(result.category).toBe('Very Poor');
    expect(result.aqi).toBeGreaterThan(300);
    expect(result.aqi).toBeLessThanOrEqual(400);
    expect(result.subIndices).toHaveLength(5);
  });

  it('flags complete all-null sensor outages via hasValidReading: false instead of fabricating a Good reading', () => {
    const outage = calculateIndianNaqi({
      pm25: null,
      pm10: null,
      no2: null,
      co: null,
      o3: null,
    });

    expect(outage.hasValidReading).toBe(false);
    expect(outage.subIndices.every((item) => item.subIndex === null)).toBe(true);
  });
});
