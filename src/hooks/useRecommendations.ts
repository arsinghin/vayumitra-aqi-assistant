import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AirQualityData,
  AirQualityGuidance,
  FollowUpMessage,
  UserProfile,
} from '../types/airQuality';
import {
  askAirQualityFollowUp,
  generateAirQualityGuidance,
  getCachedRecommendation,
} from '../services/geminiService';
import { buildRecommendationCacheKey } from '../utils/formatters';

const MIN_FOLLOWUP_LENGTH = 3;

export interface UseRecommendationsResult {
  guidance: AirQualityGuidance | null;
  loading: boolean;
  error: string | null;
  canGenerate: boolean;
  generatePlan: () => void;
  regenerate: () => void;
  messages: FollowUpMessage[];
  asking: boolean;
  askError: string | null;
  askQuestion: (question: string) => Promise<void>;
  clearConversation: () => void;
}

/**
 * Pure guard verifying that loaded telemetry matches the active city and has
 * at least one valid pollutant sensor reading before triggering AI guidance.
 */
export function canGenerateGuidanceForCity(
  aqiData: AirQualityData | null,
  selectedCityId: string,
  aqiLoading: boolean,
): boolean {
  if (aqiLoading || !aqiData) {
    return false;
  }
  return aqiData.city.id === selectedCityId && aqiData.naqi.hasValidReading;
}

/**
 * Pure context key used to detect city, AQI bucket, profile, or language
 * transitions so stale AI plans are cleared immediately without auto-fetching.
 */
export function buildActiveContextKey(
  selectedCityId: string,
  aqiData: AirQualityData | null,
  profile: UserProfile,
): string {
  if (!aqiData || aqiData.city.id !== selectedCityId || !aqiData.naqi.hasValidReading) {
    return [
      selectedCityId,
      profile.persona,
      profile.commuteMode,
      profile.routineFocus,
      profile.hasAirPurifier ? 'purifier' : 'no-purifier',
      profile.language,
    ].join('|');
  }
  return buildRecommendationCacheKey(
    aqiData.city.id,
    aqiData.naqi.category,
    profile,
    aqiData.naqi.aqi,
  );
}

/**
 * Custom hook orchestrating strictly on-demand AI action plans and follow-up Q&A.
 * Never triggers an AI request on mount or on city/profile/language changes;
 * instead clears any previous plan and waits for an explicit user trigger.
 */
export function useRecommendations(
  selectedCityId: string,
  aqiData: AirQualityData | null,
  aqiLoading: boolean,
  profile: UserProfile,
): UseRecommendationsResult {
  const [guidance, setGuidance] = useState<AirQualityGuidance | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [messages, setMessages] = useState<FollowUpMessage[]>([]);
  const [asking, setAsking] = useState<boolean>(false);
  const [askError, setAskError] = useState<string | null>(null);

  const guidanceControllerRef = useRef<AbortController | null>(null);
  const askControllerRef = useRef<AbortController | null>(null);
  const latestCityIdRef = useRef<string>(selectedCityId);
  const latestAqiRef = useRef<AirQualityData | null>(aqiData);
  const latestAqiLoadingRef = useRef<boolean>(aqiLoading);
  const latestProfileRef = useRef<UserProfile>(profile);

  latestCityIdRef.current = selectedCityId;
  latestAqiRef.current = aqiData;
  latestAqiLoadingRef.current = aqiLoading;
  latestProfileRef.current = profile;

  const canGenerate = canGenerateGuidanceForCity(aqiData, selectedCityId, aqiLoading);

  const contextKey = useMemo(
    () => buildActiveContextKey(selectedCityId, aqiData, profile),
    [
      selectedCityId,
      aqiData?.city.id,
      aqiData?.naqi.category,
      aqiData?.naqi.aqi,
      aqiData?.naqi.hasValidReading,
      profile.persona,
      profile.commuteMode,
      profile.routineFocus,
      profile.hasAirPurifier,
      profile.language,
    ],
  );

  // Clear follow-up chat when switching cities
  useEffect(() => {
    if (askControllerRef.current) {
      askControllerRef.current.abort();
      askControllerRef.current = null;
    }
    setMessages([]);
    setAskError(null);
    setAsking(false);
  }, [selectedCityId]);

  // Clear any existing or in-flight action plan whenever city, AQI bucket, profile, or language changes
  useEffect(() => {
    if (guidanceControllerRef.current) {
      guidanceControllerRef.current.abort();
      guidanceControllerRef.current = null;
    }
    setGuidance(null);
    setError(null);
    setLoading(false);
  }, [contextKey]);

  // Abort any in-flight requests on unmount
  useEffect(() => {
    return () => {
      guidanceControllerRef.current?.abort();
      askControllerRef.current?.abort();
    };
  }, []);

  const triggerGuidance = useCallback((forceRefresh: boolean): void => {
    const currentCityId = latestCityIdRef.current;
    const currentAqi = latestAqiRef.current;
    const currentProfile = latestProfileRef.current;

    if (
      !canGenerateGuidanceForCity(
        currentAqi,
        currentCityId,
        latestAqiLoadingRef.current,
      ) ||
      !currentAqi
    ) {
      return;
    }

    if (guidanceControllerRef.current) {
      guidanceControllerRef.current.abort();
      guidanceControllerRef.current = null;
    }

    if (!forceRefresh) {
      const cached = getCachedRecommendation(currentAqi, currentProfile);
      if (cached) {
        setGuidance(cached);
        setError(null);
        setLoading(false);
        return;
      }
    }

    const controller = new AbortController();
    guidanceControllerRef.current = controller;
    setLoading(true);
    setError(null);

    generateAirQualityGuidance(currentAqi, currentProfile, {
      signal: controller.signal,
      forceRefresh,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setGuidance(result);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to generate personalized guidance right now.';
        setError(message);
        setLoading(false);
      });
  }, []);

  const generatePlan = useCallback((): void => {
    triggerGuidance(false);
  }, [triggerGuidance]);

  const regenerate = useCallback((): void => {
    triggerGuidance(true);
  }, [triggerGuidance]);

  const askQuestion = useCallback(async (rawQuestion: string): Promise<void> => {
    const currentCityId = latestCityIdRef.current;
    const currentAqi = latestAqiRef.current;
    const currentProfile = latestProfileRef.current;

    if (
      !canGenerateGuidanceForCity(
        currentAqi,
        currentCityId,
        latestAqiLoadingRef.current,
      ) ||
      !currentAqi
    ) {
      return;
    }

    const trimmed = rawQuestion.trim();
    if (trimmed.length < MIN_FOLLOWUP_LENGTH) {
      setAskError(
        `Please enter at least ${MIN_FOLLOWUP_LENGTH} characters for your question.`,
      );
      return;
    }

    if (askControllerRef.current) {
      askControllerRef.current.abort();
    }
    const controller = new AbortController();
    askControllerRef.current = controller;

    const userMsg: FollowUpMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestampIso: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setAsking(true);
    setAskError(null);

    try {
      const answer = await askAirQualityFollowUp(currentAqi, currentProfile, trimmed, {
        signal: controller.signal,
      });

      if (!controller.signal.aborted) {
        const assistantMsg: FollowUpMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: answer,
          timestampIso: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setAsking(false);
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to answer your question right now.';
      setAskError(message);
      setAsking(false);
    }
  }, []);

  const clearConversation = useCallback((): void => {
    setMessages([]);
    setAskError(null);
  }, []);

  return {
    guidance,
    loading,
    error,
    canGenerate,
    generatePlan,
    regenerate,
    messages,
    asking,
    askError,
    askQuestion,
    clearConversation,
  };
}
