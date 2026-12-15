// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { clearAqiCache } from './services/aqiService';
import { clearRecommendationCache } from './services/geminiService';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SAMPLE_AQI_PAYLOAD = {
  readings: { pm25: 112, pm10: 184, no2: 42, co: 1.2, o3: 36 },
  hourly: [],
  source: 'Open-Meteo Air Quality',
  measurementTimeIso: '2026-11-27T10:00:00+05:30',
  fetchedAtIso: '2026-11-27T04:30:00.000Z',
};

const SAMPLE_GUIDANCE_PAYLOAD = {
  executiveSummary: 'Keep strenuous outdoor play indoors during peak morning haze.',
  healthAlertNote: 'Sensitive groups should use an N95 mask along busy roads.',
  routinePlan: [
    {
      period: 'Morning',
      timeWindow: '6:00 AM – 10:00 AM',
      riskLevel: 'high_risk',
      riskLabel: 'High Risk',
      headline: 'Delay outdoor walks until midday dispersion',
      outdoorGuidance: 'Stay indoors while inversion traps particulate matter.',
      commuteAction: 'Switch to closed-cabin transit or metro where possible.',
      tripChainingTip: 'Combine school drop-off and pharmacy stops into one trip.',
      whyItMatters: 'Morning inversion spikes fine PM2.5 near street level.',
      estimatedImpact: 'Cuts commuter PM2.5 exposure by ~35%.',
    },
  ],
  indoorHacks: [
    {
      title: 'Run HEPA purifier on medium in bedrooms',
      action: 'Close exterior windows and seal door drafts before peak traffic.',
      timing: '6:00 AM – 11:00 AM',
      whyItMatters: 'Prevents outdoor PM2.5 infiltration.',
      estimatedImpact: 'Reduces indoor PM2.5 by up to 60%.',
    },
  ],
  sustainableAlternatives: [
    {
      currentHabit: 'Solo car errands',
      cleanerSwap: 'Metro + combined errands',
      whyItMatters: 'Eliminates cold-start tailpipe emissions.',
      estimatedImpact: 'Saves ~1.4 kg CO2 per round trip.',
    },
  ],
  communityBulletin: {
    title: 'RWA Daily Air Quality Advisory',
    safeWindowSummary: 'Best ventilation window: 1:30 PM – 3:30 PM IST',
    advisorySummary: 'Avoid open leaf burning and idle engines inside society gates.',
    communityActions: [
      'Pause dry sweeping near playgrounds',
      'Share carpools for school',
    ],
    shareText: 'RWA Advisory: Best outdoor window 1:30 PM - 3:30 PM IST.',
  },
  generatedAtIso: '2026-11-27T04:35:00.000Z',
};

describe('App on-demand AI workflow integration', () => {
  afterEach(() => {
    clearAqiCache();
    clearRecommendationCache();
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('loads only live AQI on mount and preset switch, reveals Indoor Care only after plan generation, and resets on language change', async () => {
    const calledUrls: string[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      calledUrls.push(url);
      if (url.startsWith('/api/air-quality')) {
        return jsonResponse(SAMPLE_AQI_PAYLOAD);
      }
      if (url.startsWith('/api/recommendations')) {
        return jsonResponse({ guidance: SAMPLE_GUIDANCE_PAYLOAD });
      }
      return jsonResponse({ error: 'Unexpected test route' }, 404);
    });

    render(<App />);

    // Live AQI loads automatically, while AI recommendations must NOT fire automatically
    await waitFor(() => {
      expect(screen.getByTestId('live-naqi-score')).toBeInTheDocument();
    });
    expect(calledUrls.some((u) => u.startsWith('/api/air-quality'))).toBe(true);
    expect(calledUrls.some((u) => u.startsWith('/api/recommendations'))).toBe(false);

    // Top bar shows Action Plan and hides Indoor Care before a plan is generated
    expect(screen.getByRole('link', { name: 'Action Plan' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Indoor Care' })).not.toBeInTheDocument();

    // Clicking a top scenario preset fetches AQI only and still does NOT trigger AI
    const presetButtons = screen.getAllByRole('button', { pressed: false });
    const mumbaiPreset = presetButtons.find((btn) =>
      /Mumbai/i.test(btn.textContent ?? ''),
    );
    expect(mumbaiPreset).toBeDefined();
    if (mumbaiPreset) {
      fireEvent.click(mumbaiPreset);
    }

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Mumbai' })).toBeInTheDocument();
    });
    expect(calledUrls.some((u) => u.startsWith('/api/recommendations'))).toBe(false);
    expect(screen.queryByRole('link', { name: 'Indoor Care' })).not.toBeInTheDocument();

    // Explicitly clicking Generate Action Plan triggers the AI agent once and reveals Indoor Care in header
    const generateButtons = screen.getAllByRole('button', {
      name: /Generate Action Plan/i,
    });
    fireEvent.click(generateButtons[0]);

    await waitFor(() => {
      expect(
        screen.getByText('Delay outdoor walks until midday dispersion'),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Indoor Care' })).toBeInTheDocument();
    expect(calledUrls.filter((u) => u.startsWith('/api/recommendations'))).toHaveLength(
      1,
    );

    // Switching language clears the old plan and hides Indoor Care again without auto-calling AI
    const hindiButtons = screen.getAllByRole('button', { name: 'हिंदी' });
    fireEvent.click(hindiButtons[0]);

    await waitFor(() => {
      expect(
        screen.queryByText('Delay outdoor walks until midday dispersion'),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'कार्य योजना' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'घर की हवा' })).not.toBeInTheDocument();
    expect(calledUrls.filter((u) => u.startsWith('/api/recommendations'))).toHaveLength(
      1,
    );
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('restores saved city and language across reloads while keeping AI generation strictly on-demand', async () => {
    const calledUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      calledUrls.push(url);
      if (url.startsWith('/api/air-quality')) {
        return jsonResponse(SAMPLE_AQI_PAYLOAD);
      }
      return jsonResponse({ error: 'Unexpected test route' }, 404);
    });

    const { unmount } = render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('live-naqi-score')).toBeInTheDocument();
    });

    const hindiButtons = screen.getAllByRole('button', { name: 'हिंदी' });
    fireEvent.click(hindiButtons[0]);

    const citySelect = screen.getByLabelText('त्वरित शहर चयन');
    fireEvent.change(citySelect, { target: { value: 'bengaluru' } });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Bengaluru/i })).toBeInTheDocument();
    });

    unmount();

    // Remount simulates a full browser refresh
    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Bengaluru/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'कार्य योजना' })).toBeInTheDocument();
    expect(calledUrls.some((u) => u.startsWith('/api/recommendations'))).toBe(false);
  });
});
