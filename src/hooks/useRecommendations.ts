import { useCallback, useEffect, useRef, useState } from 'react';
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
 * Custom hook orchestrating Gemini-powered actionable guidance and follow-up Q&A.
 * Automatically deduplicates identical requests via the service cache and cancels
 * stale in-flight requests using AbortController.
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

  const cityId = aqiData?.city.id ?? '';
  const aqiCategory = aqiData?.naqi.category ?? '';
  const aqiScore = aqiData?.naqi.aqi ?? -1;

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
    if (!aqiData) {
      return;
    }

    const shouldForce = forceNextRef.current;
    forceNextRef.current = false;

    if (!shouldForce) {
      const cached = getCachedRecommendation(aqiData, profile);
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

    generateAirQualityGuidance(aqiData, profile, {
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
  }, [
    cityId,
    aqiCategory,
    aqiScore,
    profile.persona,
    profile.commuteMode,
    profile.routineFocus,
    profile.hasAirPurifier,
    profile.language,
    requestVersion,
    aqiData,
  ]);

  const regenerate = useCallback(() => {
    forceNextRef.current = true;
    setRequestVersion((v) => v + 1);
  }, []);

  const askQuestion = useCallback(
    async (rawQuestion: string) => {
      if (!aqiData) {
        return;
      }
      const trimmed = rawQuestion.trim();
      if (trimmed.length < 3) {
        setAskError('Please enter at least 3 characters for your question.');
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
        const answer = await askAirQualityFollowUp(aqiData, profile, trimmed, {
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
    },
    [aqiData, profile],
  );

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
