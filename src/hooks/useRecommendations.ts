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
  regenerate: () => void;
  messages: FollowUpMessage[];
  asking: boolean;
  askError: string | null;
  askQuestion: (question: string) => Promise<void>;
  clearConversation: () => void;
}

/**
 * Custom hook orchestrating actionable guidance and follow-up Q&A.
 * Triggers strictly on the deterministic 10-point AQI bucket + profile key,
 * skips all-null sensor outages, and cancels stale requests via AbortController.
 */
export function useRecommendations(
  aqiData: AirQualityData | null,
  profile: UserProfile,
): UseRecommendationsResult {
  const [guidance, setGuidance] = useState<AirQualityGuidance | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [requestVersion, setRequestVersion] = useState<number>(0);

  const [messages, setMessages] = useState<FollowUpMessage[]>([]);
  const [asking, setAsking] = useState<boolean>(false);
  const [askError, setAskError] = useState<string | null>(null);

  const forceNextRef = useRef<boolean>(false);
  const askControllerRef = useRef<AbortController | null>(null);
  const latestAqiRef = useRef<AirQualityData | null>(aqiData);
  const latestProfileRef = useRef<UserProfile>(profile);

  latestAqiRef.current = aqiData;
  latestProfileRef.current = profile;

  const cityId = aqiData?.city.id ?? '';
  const hasValidReading = aqiData?.naqi.hasValidReading ?? false;

  const recommendationKey = useMemo(() => {
    if (!aqiData || !aqiData.naqi.hasValidReading) {
      return '';
    }
    return buildRecommendationCacheKey(
      aqiData.city.id,
      aqiData.naqi.category,
      profile,
      aqiData.naqi.aqi,
    );
  }, [
    aqiData?.city.id,
    aqiData?.naqi.category,
    aqiData?.naqi.aqi,
    aqiData?.naqi.hasValidReading,
    profile.persona,
    profile.commuteMode,
    profile.routineFocus,
    profile.hasAirPurifier,
    profile.language,
  ]);

  useEffect(() => {
    if (askControllerRef.current) {
      askControllerRef.current.abort();
      askControllerRef.current = null;
    }
    setMessages([]);
    setAskError(null);
    setAsking(false);
  }, [cityId]);

  useEffect(() => {
    const currentAqi = latestAqiRef.current;
    const currentProfile = latestProfileRef.current;

    if (!recommendationKey || !currentAqi || !hasValidReading) {
      if (currentAqi && !hasValidReading) {
        setGuidance(null);
        setError(null);
        setLoading(false);
      }
      return;
    }

    const shouldForce = forceNextRef.current;
    forceNextRef.current = false;

    if (!shouldForce) {
      const cached = getCachedRecommendation(currentAqi, currentProfile);
      if (cached) {
        setGuidance(cached);
        setError(null);
        setLoading(false);
        return;
      }
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    generateAirQualityGuidance(currentAqi, currentProfile, {
      signal: controller.signal,
      forceRefresh: shouldForce,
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

    return () => {
      controller.abort();
    };
  }, [recommendationKey, hasValidReading, requestVersion]);

  const regenerate = useCallback(() => {
    forceNextRef.current = true;
    setRequestVersion((v) => v + 1);
  }, []);

  const askQuestion = useCallback(async (rawQuestion: string): Promise<void> => {
    const currentAqi = latestAqiRef.current;
    const currentProfile = latestProfileRef.current;
    if (!currentAqi || !currentAqi.naqi.hasValidReading) {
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

  const clearConversation = useCallback(() => {
    setMessages([]);
    setAskError(null);
  }, []);

  return {
    guidance,
    loading,
    error,
    regenerate,
    messages,
    asking,
    askError,
    askQuestion,
    clearConversation,
  };
}
