import { isRecord, sanitizeServerText } from './validation.ts';

export interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }> | null;
      reasoning_content?: string | null;
    };
    delta?: {
      content?: string | Array<{ type?: string; text?: string }> | null;
      reasoning_content?: string | null;
    };
  }>;
  error?: {
    message?: string;
    code?: number | string;
  };
}

/**
 * Strips model reasoning tags (<think>...</think>) and markdown code fences from
 * OpenAI-compatible fallback model responses (such as NVIDIA Nemotron 3 Ultra).
 */
export function stripReasoningAndFences(rawText: string): string {
  return rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Extracts and validates the structured guidance JSON object returned by any AI provider.
 * Throws a fallback-eligible error if the model returned malformed or incomplete JSON.
 */
export function extractValidatedGuidanceJson(rawText: string): string {
  const cleaned = stripReasoningAndFences(rawText);
  if (!cleaned) {
    throw new Error('502 Empty structured JSON response from AI provider.');
  }

  let candidate = cleaned;
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidate = cleaned.slice(firstBrace, lastBrace + 1);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    throw new Error('502 Malformed JSON returned by AI provider.');
  }

  if (!isRecord(parsed)) {
    throw new Error('502 AI provider response must be a JSON object.');
  }

  const hasSummary =
    typeof parsed.executiveSummary === 'string' &&
    parsed.executiveSummary.trim().length > 0;
  const hasRoutine = Array.isArray(parsed.routinePlan) && parsed.routinePlan.length > 0;

  if (!hasSummary || !hasRoutine) {
    throw new Error('502 AI provider JSON missing required guidance fields.');
  }

  return JSON.stringify(parsed);
}

function extractTextFromContentField(
  rawContent: string | Array<{ type?: string; text?: string }> | null | undefined,
): string {
  if (typeof rawContent === 'string') {
    return rawContent;
  }
  if (Array.isArray(rawContent)) {
    return rawContent
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('');
  }
  return '';
}

export function readOpenAiMessageContent(payload: OpenAiChatResponse): string {
  const choice = payload.choices?.[0];
  const fromMessage = extractTextFromContentField(choice?.message?.content);
  if (fromMessage) {
    return fromMessage;
  }
  return extractTextFromContentField(choice?.delta?.content);
}

function parseSseDataLine(line: string, providerLabel: string): string {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith(':') || !trimmed.startsWith('data:')) {
    return '';
  }
  const dataPayload = trimmed.slice(5).trim();
  if (!dataPayload || dataPayload === '[DONE]') {
    return '';
  }

  let chunk: OpenAiChatResponse;
  try {
    chunk = JSON.parse(dataPayload) as OpenAiChatResponse;
  } catch (parseErr: unknown) {
    if (parseErr instanceof SyntaxError) {
      return '';
    }
    throw parseErr;
  }

  if (chunk.error?.message) {
    throw new Error(
      `502 ${providerLabel} stream error: ${sanitizeServerText(chunk.error.message, 180)}`,
    );
  }

  const choice = chunk.choices?.[0];
  const deltaText = extractTextFromContentField(choice?.delta?.content);
  if (deltaText) {
    return deltaText;
  }
  return extractTextFromContentField(choice?.message?.content);
}

/**
 * Parses an OpenAI-compatible Server-Sent Events (SSE) payload into final assistant text,
 * strictly collecting answer content tokens while ignoring reasoning_content traces.
 */
export function parseOpenAiSseText(
  rawSse: string,
  providerLabel = 'AI provider',
): string {
  const assembled: string[] = [];
  for (const line of rawSse.split(/\r?\n/)) {
    const piece = parseSseDataLine(line, providerLabel);
    if (piece) {
      assembled.push(piece);
    }
  }
  return assembled.join('');
}

const MAX_SSE_STREAM_BYTES = 512_000;

export async function readOpenAiSseStream(
  response: Response,
  providerLabel: string,
): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    return parseOpenAiSseText(text, providerLabel);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  const assembled: string[] = [];
  let buffer = '';
  let totalBytes = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      totalBytes += value.byteLength;
      if (totalBytes > MAX_SSE_STREAM_BYTES) {
        throw new Error(`502 ${providerLabel} stream exceeded maximum response size.`);
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const piece = parseSseDataLine(line, providerLabel);
        if (piece) {
          assembled.push(piece);
        }
      }
    }

    buffer += decoder.decode();
    if (buffer.trim().length > 0) {
      const piece = parseSseDataLine(buffer, providerLabel);
      if (piece) {
        assembled.push(piece);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return assembled.join('');
}
