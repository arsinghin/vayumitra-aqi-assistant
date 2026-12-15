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
let messageSequence = 0;

function createMessageId(prefix: 'u' | 'a'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  messageSequence += 1;
  return `${prefix}-${Date.now()}-${messageSequence}`;
}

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

interface PlanState {
  contextKey: string;
  guidance: AirQualityGuidance | null;
  loading: boolean;
  error: string | null;
}

interface ChatState {
  cityId: string;
  messages: FollowUpMessage[];
  asking: boolean;
  askError: string | null;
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
 * instead derives an immediate idle state on context switches and aborts in-flight calls.
 */
export function useRecommendations(
  selectedCityId: string,
  aqiData: AirQualityData | null,
  aqiLoading: boolean,
  profile: UserProfile,
  minQuestionLengthError = `Please enter at least ${MIN_FOLLOWUP_LENGTH} characters for your question.`,
): UseRecommendationsResult {
  const contextKey = useMemo(
    () => buildActiveContextKey(selectedCityId, aqiData, profile),
    [selectedCityId, aqiData, profile],
  );

  const [planState, setPlanState] = useState<PlanState>({
    contextKey,
    guidance: null,
    loading: false,
    error: null,
  });

  const [chatState, setChatState] = useState<ChatState>({
    cityId: selectedCityId,
    messages: [],
    asking: false,
    askError: null,
  });

  const guidanceControllerRef = useRef<AbortController | null>(null);
  const askControllerRef = useRef<AbortController | null>(null);

  const canGenerate = canGenerateGuidanceForCity(aqiData, selectedCityId, aqiLoading);

  // Abort any in-flight follow-up request when switching cities or unmounting
  useEffect(() => {
    const activeCity = selectedCityId;
    return () => {
      if (activeCity) {
        askControllerRef.current?.abort();
        askControllerRef.current = null;
      }
    };
  }, [selectedCityId]);

  // Abort any in-flight plan generation when contextKey changes or unmounting
  useEffect(() => {
    const activeKey = contextKey;
    return () => {
      if (activeKey) {
        guidanceControllerRef.current?.abort();
        guidanceControllerRef.current = null;
      }
    };
  }, [contextKey]);

  const triggerGuidance = useCallback(
    (forceRefresh: boolean): void => {
      if (!canGenerateGuidanceForCity(aqiData, selectedCityId, aqiLoading) || !aqiData) {
        return;
      }

      if (guidanceControllerRef.current) {
        guidanceControllerRef.current.abort();
        guidanceControllerRef.current = null;
      }

      if (!forceRefresh) {
        const cached = getCachedRecommendation(aqiData, profile);
        if (cached) {
          setPlanState({
            contextKey,
            guidance: cached,
            loading: false,
            error: null,
          });
          return;
        }
      }

      const controller = new AbortController();
      guidanceControllerRef.current = controller;
      setPlanState({
        contextKey,
        guidance: null,
        loading: true,
        error: null,
      });

      generateAirQualityGuidance(aqiData, profile, {
        signal: controller.signal,
        forceRefresh,
      })
        .then((result) => {
          if (!controller.signal.aborted) {
            setPlanState({
              contextKey,
              guidance: result,
              loading: false,
              error: null,
            });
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
          setPlanState({
            contextKey,
            guidance: null,
            loading: false,
            error: message,
          });
        });
    },
    [aqiData, aqiLoading, contextKey, profile, selectedCityId],
  );

  const generatePlan = useCallback((): void => {
    triggerGuidance(false);
  }, [triggerGuidance]);

  const regenerate = useCallback((): void => {
    triggerGuidance(true);
  }, [triggerGuidance]);

  const askQuestion = useCallback(
    async (rawQuestion: string): Promise<void> => {
      if (!canGenerateGuidanceForCity(aqiData, selectedCityId, aqiLoading) || !aqiData) {
        return;
      }

      const trimmed = rawQuestion.trim();
      if (trimmed.length < MIN_FOLLOWUP_LENGTH) {
        setChatState((prev) => ({
          cityId: selectedCityId,
          messages: prev.cityId === selectedCityId ? prev.messages : [],
          asking: false,
          askError: minQuestionLengthError,
        }));
        return;
      }

      if (askControllerRef.current) {
        askControllerRef.current.abort();
      }
      const controller = new AbortController();
      askControllerRef.current = controller;

      const userMsg: FollowUpMessage = {
        id: createMessageId('u'),
        role: 'user',
        text: trimmed,
        timestampIso: new Date().toISOString(),
      };

      setChatState((prev) => ({
        cityId: selectedCityId,
        messages: [...(prev.cityId === selectedCityId ? prev.messages : []), userMsg],
        asking: true,
        askError: null,
      }));

      try {
        const answer = await askAirQualityFollowUp(aqiData, profile, trimmed, {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          const assistantMsg: FollowUpMessage = {
            id: createMessageId('a'),
            role: 'assistant',
            text: answer,
            timestampIso: new Date().toISOString(),
          };
          setChatState((prev) => ({
            cityId: selectedCityId,
            messages: [
              ...(prev.cityId === selectedCityId ? prev.messages : []),
              assistantMsg,
            ],
            asking: false,
            askError: null,
          }));
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to answer your question right now.';
        setChatState((prev) => ({
          cityId: selectedCityId,
          messages: prev.cityId === selectedCityId ? prev.messages : [],
          asking: false,
          askError: message,
        }));
      }
    },
    [aqiData, aqiLoading, minQuestionLengthError, profile, selectedCityId],
  );

  const clearConversation = useCallback((): void => {
    setChatState({
      cityId: selectedCityId,
      messages: [],
      asking: false,
      askError: null,
    });
  }, [selectedCityId]);

  const isPlanSynced = planState.contextKey === contextKey;
  const isChatSynced = chatState.cityId === selectedCityId;

  return {
    guidance: isPlanSynced ? planState.guidance : null,
    loading: isPlanSynced ? planState.loading : false,
    error: isPlanSynced ? planState.error : null,
    canGenerate,
    generatePlan,
    regenerate,
    messages: isChatSynced ? chatState.messages : [],
    asking: isChatSynced ? chatState.asking : false,
    askError: isChatSynced ? chatState.askError : null,
    askQuestion,
    clearConversation,
  };
}
