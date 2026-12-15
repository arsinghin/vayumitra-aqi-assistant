import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { FALLBACK_JSON_CONTRACT, GUIDANCE_RESPONSE_SCHEMA } from './prompts.ts';
import {
  extractValidatedGuidanceJson,
  parseOpenAiSseText,
  readOpenAiMessageContent,
  readOpenAiSseStream,
  stripReasoningAndFences,
  type OpenAiChatResponse,
} from './responseParser.ts';
import { sanitizeServerText } from './validation.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_TIMEOUT_MS = 15_000;
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_OPENROUTER_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b:free';
const NVIDIA_NIM_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const DEFAULT_NVIDIA_NIM_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b';
const SECONDARY_NVIDIA_NIM_MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b';
const OPENROUTER_TIMEOUT_MS = 22_000;
const NVIDIA_NIM_PRIMARY_TIMEOUT_MS = 24_000;
const NVIDIA_NIM_SECONDARY_TIMEOUT_MS = 16_000;
/** Keeps the full 3-tier fallback chain safely below Vercel's 60s function timeout. */
const DEFAULT_TOTAL_DEADLINE_MS = 52_000;
const MIN_REMAINING_TIER_BUDGET_MS = 2_000;
const NO_AI_PROVIDER_ERROR_PREFIX = 'NO_AI_PROVIDER_CONFIGURED:';

const geminiClientCache = new Map<string, GoogleGenAI>();

export interface AiProviderEnv {
  GEMINI_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
  NVIDIA_NIM_API_KEY?: string;
  NVIDIA_API_KEY?: string;
  NVIDIA_NIM_MODEL?: string;
  APP_URL?: string;
}

export interface AiHandlerOptions {
  fetchImpl?: typeof fetch;
  env?: AiProviderEnv;
  totalDeadlineMs?: number;
  geminiInvoker?: (params: {
    prompt: string;
    systemInstruction: string;
    expectJson: boolean;
  }) => Promise<string>;
}

function isConfiguredSecret(
  value: string | undefined,
  placeholders: readonly string[] = [],
): boolean {
  const trimmed = value?.trim();
  if (!trimmed) {
    return false;
  }
  return !placeholders.includes(trimmed);
}

function computeTierTimeout(deadlineMs: number, tierCapMs: number): number {
  const remaining = deadlineMs - Date.now();
  if (remaining < MIN_REMAINING_TIER_BUDGET_MS) {
    return 0;
  }
  return Math.min(tierCapMs, remaining);
}

/**
 * Determines whether an upstream AI error is eligible to cascade to the next
 * configured fallback provider (OpenRouter -> NVIDIA NIM), covering quota limits,
 * transient outages, and invalid/unauthorized provider keys (401/403).
 */
export function isFallbackEligibleError(err: unknown): boolean {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const lower = raw.toLowerCase();

  return (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthorized') ||
    lower.includes('not configured') ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('504') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborterror') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('network')
  );
}

function getOrCreateGeminiClient(env: AiProviderEnv): GoogleGenAI {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!isConfiguredSecret(apiKey, ['MY_GEMINI_API_KEY']) || !apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  const cached = geminiClientCache.get(apiKey);
  if (cached) {
    return cached;
  }
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  // Bound client cache to avoid memory growth if keys rotate over long uptime
  if (geminiClientCache.size >= 4) {
    geminiClientCache.clear();
  }
  geminiClientCache.set(apiKey, client);
  return client;
}

async function executeOpenAiCompatibleRequest(params: {
  providerLabel: string;
  endpoint: string;
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  expectJson: boolean;
  stream: boolean;
  timeoutMs: number;
  extraHeaders?: Record<string, string>;
  extraBody?: Record<string, unknown>;
  fetchImpl: typeof fetch;
}): Promise<{ status: number; ok: boolean; content?: string; errorMessage?: string }> {
  const {
    providerLabel,
    endpoint,
    apiKey,
    model,
    systemInstruction,
    userPrompt,
    expectJson,
    stream,
    timeoutMs,
    extraHeaders,
    extraBody,
    fetchImpl,
  } = params;

  const fullSystemPrompt = expectJson
    ? `${systemInstruction}\n\n${FALLBACK_JSON_CONTRACT}`
    : systemInstruction;

  const requestBody: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: fullSystemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: expectJson ? 0.2 : 0.4,
    max_tokens: expectJson ? 1800 : 500,
    stream,
    ...(extraBody ?? {}),
  };

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      Accept: stream ? 'text/event-stream, application/json' : 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...(extraHeaders ?? {}),
    },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    let detail = '';
    const rawErrorText = await response
      .text()
      .catch((readErr: unknown) => (readErr instanceof Error ? readErr.message : ''));
    if (rawErrorText.trim().length > 0) {
      try {
        const errData = JSON.parse(rawErrorText) as OpenAiChatResponse;
        if (errData.error?.message) {
          detail = ` ${sanitizeServerText(errData.error.message, 200)}`;
        }
      } catch {
        detail = ` ${sanitizeServerText(rawErrorText, 160)}`;
      }
    }
    return {
      status: response.status,
      ok: false,
      errorMessage: `${providerLabel} returned HTTP ${response.status}.${detail}`,
    };
  }

  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  let content = '';

  if (contentType.includes('text/event-stream')) {
    content = await readOpenAiSseStream(response, providerLabel);
  } else {
    const rawText = await response.text();
    const trimmed = rawText.trim();
    if (trimmed.startsWith('data:') || trimmed.includes('\ndata:')) {
      content = parseOpenAiSseText(rawText, providerLabel);
    } else if (trimmed.length > 0) {
      let payload: OpenAiChatResponse;
      try {
        payload = JSON.parse(trimmed) as OpenAiChatResponse;
      } catch {
        throw new Error(`502 ${providerLabel} returned a non-JSON response.`);
      }
      if (payload.error?.message) {
        throw new Error(
          `502 ${providerLabel} error: ${sanitizeServerText(payload.error.message, 180)}`,
        );
      }
      content = readOpenAiMessageContent(payload);
    }
  }

  return { status: response.status, ok: true, content };
}

async function callOpenAiCompatibleProvider(params: {
  providerLabel: string;
  endpoint: string;
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  expectJson: boolean;
  stream?: boolean;
  timeoutMs: number;
  deadlineMs: number;
  extraHeaders?: Record<string, string>;
  extraBody?: Record<string, unknown>;
  fetchImpl: typeof fetch;
}): Promise<string> {
  const { providerLabel, expectJson, stream = false, extraBody, deadlineMs } = params;

  let result = await executeOpenAiCompatibleRequest({
    ...params,
    stream,
    extraBody,
  });

  // If the upstream rejects optional provider-specific body kwargs (400/422), retry once cleanly without them
  if (
    !result.ok &&
    extraBody &&
    Object.keys(extraBody).length > 0 &&
    (result.status === 400 || result.status === 422)
  ) {
    const retryTimeoutMs = computeTierTimeout(deadlineMs, params.timeoutMs);
    if (retryTimeoutMs > 0) {
      result = await executeOpenAiCompatibleRequest({
        ...params,
        timeoutMs: retryTimeoutMs,
        stream,
        extraBody: undefined,
      });
    }
  }

  if (!result.ok) {
    throw new Error(
      result.errorMessage ?? `${providerLabel} returned HTTP ${result.status}.`,
    );
  }

  const cleaned = stripReasoningAndFences(result.content ?? '');

  if (!cleaned) {
    throw new Error(`502 ${providerLabel} returned an empty response.`);
  }

  return expectJson ? extractValidatedGuidanceJson(cleaned) : cleaned;
}

function isNimSecondaryModelFailoverEligible(err: unknown): boolean {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const lower = raw.toLowerCase();

  // Do not waste latency retrying a different model on the same invalid API key
  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('unauthorized') ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied')
  ) {
    return false;
  }

  return (
    isFallbackEligibleError(err) || lower.includes('404') || lower.includes('not_found')
  );
}

async function invokeGeminiPrimary(params: {
  prompt: string;
  systemInstruction: string;
  expectJson: boolean;
  timeoutMs: number;
  env: AiProviderEnv;
  geminiInvoker?: AiHandlerOptions['geminiInvoker'];
}): Promise<string> {
  const { prompt, systemInstruction, expectJson, timeoutMs, env, geminiInvoker } = params;

  if (geminiInvoker) {
    const text = await geminiInvoker({ prompt, systemInstruction, expectJson });
    return expectJson
      ? extractValidatedGuidanceJson(text)
      : stripReasoningAndFences(text);
  }

  const ai = getOrCreateGeminiClient(env);
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(
      new Error(`504 Gemini primary model timed out after ${timeoutMs}ms.`),
    );
  }, timeoutMs);

  let response;
  try {
    response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: expectJson
        ? {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: GUIDANCE_RESPONSE_SCHEMA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: controller.signal,
          }
        : {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: controller.signal,
          },
    });
  } finally {
    clearTimeout(timer);
  }

  const text = response.text?.trim() ?? '';
  if (!text) {
    throw new Error('502 Empty response returned by Gemini.');
  }

  return expectJson ? extractValidatedGuidanceJson(text) : stripReasoningAndFences(text);
}

/**
 * Executes the 3-tier resilient AI provider chain within a shared 52s deadline budget
 * so sequential failovers never exceed Vercel's 60s serverless function limit:
 *   1. Primary:    Gemini (gemini-4-hydrogen)
 *   2. Fallback 1: OpenRouter (nvidia/nemotron-3-ultra-550b-a55b:free, fast non-thinking mode)
 *   3. Fallback 2: NVIDIA NIM (nvidia/nemotron-3-ultra-550b-a55b -> 3.5 Lightning failover)
 */
export async function executeWithFallbackChain(params: {
  prompt: string;
  systemInstruction: string;
  expectJson: boolean;
  options?: AiHandlerOptions;
}): Promise<string> {
  const { prompt, systemInstruction, expectJson, options } = params;
  const env: AiProviderEnv = options?.env ?? process.env;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const deadlineMs = Date.now() + (options?.totalDeadlineMs ?? DEFAULT_TOTAL_DEADLINE_MS);

  const hasGemini =
    Boolean(options?.geminiInvoker) ||
    isConfiguredSecret(env.GEMINI_API_KEY, ['MY_GEMINI_API_KEY']);
  const openRouterKey = isConfiguredSecret(env.OPENROUTER_API_KEY)
    ? env.OPENROUTER_API_KEY?.trim()
    : undefined;
  const nvidiaNimKey = isConfiguredSecret(env.NVIDIA_NIM_API_KEY)
    ? env.NVIDIA_NIM_API_KEY?.trim()
    : isConfiguredSecret(env.NVIDIA_API_KEY)
      ? env.NVIDIA_API_KEY?.trim()
      : undefined;

  let attemptedProviders = 0;
  let lastError: unknown;

  // Tier 1: Gemini Primary (only invoked when GEMINI_API_KEY or test invoker is present)
  if (hasGemini) {
    const tierTimeout = computeTierTimeout(deadlineMs, GEMINI_TIMEOUT_MS);
    if (tierTimeout > 0) {
      attemptedProviders += 1;
      try {
        return await invokeGeminiPrimary({
          prompt,
          systemInstruction,
          expectJson,
          timeoutMs: tierTimeout,
          env,
          geminiInvoker: options?.geminiInvoker,
        });
      } catch (err) {
        lastError = err;
        if (!isFallbackEligibleError(err) || (!openRouterKey && !nvidiaNimKey)) {
          throw err;
        }
      }
    }
  }

  // Tier 2: OpenRouter — NVIDIA Nemotron 3 Ultra (default :free, fast non-thinking mode)
  if (openRouterKey) {
    const tierTimeout = computeTierTimeout(deadlineMs, OPENROUTER_TIMEOUT_MS);
    if (tierTimeout > 0) {
      attemptedProviders += 1;
      const openRouterModel = env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;
      const referer =
        env.APP_URL && env.APP_URL !== 'MY_APP_URL'
          ? env.APP_URL
          : 'https://vayumitra.vercel.app';
      try {
        return await callOpenAiCompatibleProvider({
          providerLabel: 'OpenRouter Nemotron',
          endpoint: OPENROUTER_API_URL,
          apiKey: openRouterKey,
          model: openRouterModel,
          systemInstruction,
          userPrompt: prompt,
          expectJson,
          stream: false,
          timeoutMs: tierTimeout,
          deadlineMs,
          extraHeaders: {
            'HTTP-Referer': referer,
            'X-Title': 'VayuMitra',
          },
          extraBody: {
            reasoning: { enabled: false, effort: 'none', exclude: true },
          },
          fetchImpl,
        });
      } catch (err) {
        lastError = err;
        if (!isFallbackEligibleError(err) || !nvidiaNimKey) {
          throw err;
        }
      }
    }
  }

  // Tier 3: NVIDIA NIM — Primary Nemotron 3 Ultra (SSE streaming, non-thinking)
  // with automatic same-key fast failover to Nemotron 3.5 Lightning on timeout/5xx/429
  if (nvidiaNimKey) {
    const primaryTimeout = computeTierTimeout(deadlineMs, NVIDIA_NIM_PRIMARY_TIMEOUT_MS);
    if (primaryTimeout > 0) {
      attemptedProviders += 1;
      const customNimModel = env.NVIDIA_NIM_MODEL?.trim();
      const primaryNimModel = customNimModel || DEFAULT_NVIDIA_NIM_MODEL;

      try {
        return await callOpenAiCompatibleProvider({
          providerLabel: 'NVIDIA NIM Nemotron',
          endpoint: NVIDIA_NIM_API_URL,
          apiKey: nvidiaNimKey,
          model: primaryNimModel,
          systemInstruction,
          userPrompt: prompt,
          expectJson,
          stream: true,
          timeoutMs: primaryTimeout,
          deadlineMs,
          extraBody: {
            chat_template_kwargs: { enable_thinking: false },
          },
          fetchImpl,
        });
      } catch (err) {
        lastError = err;
        const secondaryTimeout = computeTierTimeout(
          deadlineMs,
          NVIDIA_NIM_SECONDARY_TIMEOUT_MS,
        );
        const canUseFastNimModel =
          secondaryTimeout > 0 &&
          !customNimModel &&
          primaryNimModel !== SECONDARY_NVIDIA_NIM_MODEL &&
          isNimSecondaryModelFailoverEligible(err);

        if (!canUseFastNimModel) {
          throw err;
        }

        return await callOpenAiCompatibleProvider({
          providerLabel: 'NVIDIA NIM Nemotron Lightning',
          endpoint: NVIDIA_NIM_API_URL,
          apiKey: nvidiaNimKey,
          model: SECONDARY_NVIDIA_NIM_MODEL,
          systemInstruction,
          userPrompt: prompt,
          expectJson,
          stream: true,
          timeoutMs: secondaryTimeout,
          deadlineMs,
          extraBody: {
            chat_template_kwargs: { enable_thinking: false },
          },
          fetchImpl,
        });
      }
    }
  }

  if (attemptedProviders === 0) {
    throw new Error(
      `${NO_AI_PROVIDER_ERROR_PREFIX} No AI provider API key is configured on the server. Configure GEMINI_API_KEY, OPENROUTER_API_KEY, or NVIDIA_NIM_API_KEY.`,
    );
  }

  throw lastError ?? new Error('504 AI provider deadline exceeded.');
}

export function formatAiErrorMessage(err: unknown): { status: number; message: string } {
  const raw =
    err instanceof Error ? `${err.name}: ${err.message}` : 'Unexpected AI service error.';
  const msg = err instanceof Error ? err.message : raw;
  const lower = raw.toLowerCase();

  if (msg.startsWith(NO_AI_PROVIDER_ERROR_PREFIX)) {
    return {
      status: 503,
      message: msg.slice(NO_AI_PROVIDER_ERROR_PREFIX.length).trim(),
    };
  }
  if (msg.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      message:
        'No AI provider API key is configured on the server. Configure GEMINI_API_KEY, OPENROUTER_API_KEY, or NVIDIA_NIM_API_KEY.',
    };
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthorized') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      message:
        'Invalid or unauthorized AI provider API key. Verify your server environment variables.',
    };
  }
  if (
    lower.includes('resource_exhausted') ||
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      status: 429,
      message:
        'AI guidance quota reached temporarily across configured providers. Please wait a moment and try again.',
    };
  }
  if (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborterror') ||
    lower.includes('504')
  ) {
    return {
      status: 504,
      message:
        'AI provider timed out while generating guidance. Please try again in a moment.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'Configured AI model is unavailable for this API key.',
    };
  }
  if (lower.includes('http 400') || lower.includes('http 422')) {
    return {
      status: 502,
      message:
        'Configured AI provider rejected the request parameters. Verify your model configuration and try again.',
    };
  }
  return {
    status: 502,
    message: 'Unable to generate air quality guidance right now. Please try again.',
  };
}
