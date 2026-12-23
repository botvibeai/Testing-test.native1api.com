import { getConfig, deductTokens, addLog, validateAndRecordApiKey } from './db';
import type { RequestLog, RouterConfig } from '../src/types';

export interface RouteRequestOptions {
  endpoint: string;
  method: string;
  headers: Record<string, string | string[] | undefined>;
  body: any;
  abortSignal?: AbortSignal;
}

export interface RouteResponseResult {
  statusCode: number;
  headers: Record<string, string>;
  data: any;
  rawBuffer?: Buffer;
  isStream?: boolean;
  streamIterator?: AsyncGenerator<string, void, unknown>;
  log: RequestLog;
}

export const DEFAULT_SUPPLIER_URL = 'https://api.apinex.bond/v1';

// Approximate token count calculation (1 token ≈ 4 characters in English)
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

// Resolve the upstream supplier API key (never confuse with a client key)
export function resolveUpstreamApiKey(config: RouterConfig): string {
  const locked = (config.upstreamApiKey || '').trim();
  if (locked) return locked;
  const envKey = (process.env.UPSTREAM_API_KEY || process.env.APINEX_API_KEY || '').trim();
  return envKey;
}

// Cleanly combine supplier base URL and endpoint without double /v1
export function buildTargetUrl(baseUrl: string, endpoint: string): string {
  const cleanBase = (baseUrl || DEFAULT_SUPPLIER_URL).trim().replace(/\/+$/, '');
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  if (cleanBase.endsWith('/v1') && cleanEndpoint.startsWith('/v1/')) {
    return `${cleanBase}${cleanEndpoint.slice(3)}`;
  }
  if (!cleanBase.endsWith('/v1') && !cleanEndpoint.startsWith('/v1/')) {
    return `${cleanBase}/v1${cleanEndpoint}`;
  }
  return `${cleanBase}${cleanEndpoint}`;
}

// Parse upstream response body safely, giving crisp JSON errors for Cloudflare/HTML blocks
function parseUpstreamBody(text: string, contentType: string, status: number, targetUrl: string): any {
  const trimmed = text.trim();
  if (!trimmed) {
    return { error: { message: `Empty response body from upstream (${targetUrl}, HTTP ${status})`, type: 'upstream_empty_response', code: status } };
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    const isHtml = contentType.includes('text/html') || /^<!doctype html/i.test(trimmed) || /^<html/i.test(trimmed);
    const isCloudflareBlock = /cloudflare|attention required|cf-error/i.test(trimmed);

    if (isHtml && isCloudflareBlock) {
      return {
        error: {
          message: `Upstream supplier (${targetUrl}) returned HTTP ${status} blocked by Cloudflare WAF/bot protection. Ensure the supplier allows this server's outbound IP or requests.`,
          type: 'upstream_cloudflare_block',
          code: status,
        },
      };
    }

    if (isHtml) {
      return {
        error: {
          message: `Upstream supplier (${targetUrl}) returned non-JSON HTML (HTTP ${status}).`,
          type: 'upstream_non_json_response',
          code: status,
          preview: trimmed.slice(0, 200),
        },
      };
    }

    return {
      error: {
        message: `Upstream supplier (${targetUrl}) returned non-JSON body (HTTP ${status}): ${trimmed.slice(0, 300)}`,
        type: 'upstream_non_json_response',
        code: status,
      },
    };
  }
}

// Detect timeout / abort errors clearly
function formatFetchError(err: any, targetUrl: string, timeoutMs: number): { statusCode: number; message: string; type: string } {
  if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
    return {
      statusCode: 504,
      message: `Upstream request to ${targetUrl} timed out after ${timeoutMs}ms.`,
      type: 'upstream_timeout',
    };
  }
  const causeMsg = err?.cause?.code ? ` (${err.cause.code})` : '';
  return {
    statusCode: 502,
    message: `Upstream Gateway Error calling ${targetUrl}: ${err?.message || 'fetch failed'}${causeMsg}`,
    type: 'upstream_gateway_error',
  };
}

// Extract bearer token from incoming Authorization header
function extractBearerToken(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers['authorization'] || headers['Authorization'];
  const headerStr = Array.isArray(raw) ? raw[0] : raw;
  if (typeof headerStr !== 'string') return '';
  return headerStr.replace(/^Bearer\s+/i, '').trim();
}

// Fetch live models directly from upstream supplier (https://api.apinex.bond/v1/models)
export async function fetchLiveUpstreamModels(
  config: RouterConfig
): Promise<{ success: boolean; statusCode: number; models: string[]; data: any; error?: string; targetUrl: string; latencyMs: number }> {
  const startTime = Date.now();
  const targetBaseUrl = config.primaryUpstreamUrl || DEFAULT_SUPPLIER_URL;
  const targetUrl = buildTargetUrl(targetBaseUrl, '/v1/models');
  const upstreamKey = resolveUpstreamApiKey(config);
  const timeoutMs = config.timeoutMs || 15000;

  if (!upstreamKey) {
    return {
      success: false,
      statusCode: 503,
      models: [],
      targetUrl,
      latencyMs: Date.now() - startTime,
      error: 'No upstream supplier API key configured. Lock in your api.apinex.bond API key in the dashboard or set UPSTREAM_API_KEY.',
      data: {
        error: {
          message: 'No upstream supplier API key configured. Lock in your api.apinex.bond API key in the dashboard or set UPSTREAM_API_KEY.',
          type: 'missing_upstream_api_key',
          code: 503,
        },
      },
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      'Accept': 'application/json',
      'Authorization': upstreamKey.startsWith('Bearer ') ? upstreamKey : `Bearer ${upstreamKey}`,
    };

    const res = await fetch(targetUrl, { method: 'GET', headers, signal: controller.signal });
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    const parsed = parseUpstreamBody(text, contentType, res.status, targetUrl);
    const latencyMs = Date.now() - startTime;

    if (!res.ok) {
      const errMsg = parsed?.error?.message || `Upstream returned HTTP ${res.status}: ${res.statusText}`;
      return {
        success: false,
        statusCode: res.status,
        models: [],
        targetUrl,
        latencyMs,
        error: errMsg,
        data: parsed,
      };
    }

    const modelIds: string[] = [];
    if (Array.isArray(parsed?.data)) {
      for (const item of parsed.data) {
        if (typeof item === 'string') modelIds.push(item);
        else if (item?.id) modelIds.push(String(item.id));
      }
    } else if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === 'string') modelIds.push(item);
        else if (item?.id) modelIds.push(String(item.id));
      }
    }

    return {
      success: true,
      statusCode: res.status,
      models: modelIds,
      targetUrl,
      latencyMs,
      data: parsed,
    };
  } catch (err: any) {
    const formatted = formatFetchError(err, targetUrl, timeoutMs);
    return {
      success: false,
      statusCode: formatted.statusCode,
      models: [],
      targetUrl,
      latencyMs: Date.now() - startTime,
      error: formatted.message,
      data: {
        error: {
          message: formatted.message,
          type: formatted.type,
          code: formatted.statusCode,
        },
      },
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

// Explicit offline simulation ONLY used when activeTarget === 'mock_simulation'
function generateSimulationResponse(model: string, messages: any[], stream = false) {
  const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content || 'Hello';
  const promptText = typeof lastUserMessage === 'string' ? lastUserMessage : JSON.stringify(lastUserMessage);
  const promptTokens = messages.reduce((acc, m) => acc + estimateTokens(typeof m.content === 'string' ? m.content : JSON.stringify(m.content || '')), 0);

  const replyText = `[Offline Simulation Mode] No call was sent to https://api.apinex.bond/v1. Switch Active Routing Mode to "Live Middleman Proxy" to receive real AI replies.\nModel: ${model}\nPrompt preview: "${promptText.slice(0, 120)}"`;
  const completionTokens = estimateTokens(replyText);
  const completionId = `chatcmpl-sim-${Date.now().toString(36)}`;
  const created = Math.floor(Date.now() / 1000);

  if (stream) {
    async function* streamGenerator() {
      const chunk = {
        id: completionId,
        object: 'chat.completion.chunk',
        created,
        model,
        choices: [{ index: 0, delta: { content: replyText }, finish_reason: 'stop' }],
      };
      yield `data: ${JSON.stringify(chunk)}\n\n`;
      yield `data: [DONE]\n\n`;
    }
    return { streamIterator: streamGenerator(), promptTokens, completionTokens };
  }

  return {
    data: {
      id: completionId,
      object: 'chat.completion',
      created,
      model,
      choices: [{ index: 0, message: { role: 'assistant', content: replyText }, finish_reason: 'stop' }],
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: promptTokens + completionTokens,
      },
    },
    promptTokens,
    completionTokens,
  };
}

export async function processRouterRequest(options: RouteRequestOptions): Promise<RouteResponseResult> {
  const startTime = Date.now();
  const config = getConfig();
  const { endpoint, method, body, abortSignal } = options;

  let modality: 'text' | 'image' | 'video' | 'voice' | 'embedding' = 'text';
  if (endpoint.includes('images')) modality = 'image';
  else if (endpoint.includes('audio')) modality = 'voice';
  else if (endpoint.includes('embeddings')) modality = 'embedding';
  else if (typeof body?.model === 'string' && (body.model.includes('video') || body.model.includes('sora'))) modality = 'video';

  // Transparent middleman: forward whatever model the client asks for
  const model = typeof body?.model === 'string' && body.model.trim() ? body.model.trim() : '(unspecified)';
  const isStream = Boolean(body?.stream && (endpoint.includes('chat') || endpoint.includes('completions')));
  const isBinaryAudioSpeech = endpoint.includes('/audio/speech');
  const timeoutMs = config.timeoutMs || 15000;

  // Always target the supplier URL (https://api.apinex.bond/v1)
  const targetBaseUrl = config.primaryUpstreamUrl || DEFAULT_SUPPLIER_URL;
  const targetUrl = buildTargetUrl(targetBaseUrl, endpoint);

  // 1. Record client key usage (validation already enforced at route layer when needed)
  const clientKey = extractBearerToken(options.headers);
  if (clientKey) {
    validateAndRecordApiKey(clientKey);
  }

  const upstreamKey = resolveUpstreamApiKey(config);

  let upstreamResponseData: any = null;
  let rawBuffer: Buffer | undefined;
  let responseContentType = isStream ? 'text/event-stream' : 'application/json';
  let statusCode = 200;
  let promptTokens = 0;
  let completionTokens = 0;
  let streamIterator: AsyncGenerator<string, void, unknown> | undefined;
  let errorMsg: string | undefined;

  if (config.activeTarget === 'mock_simulation') {
    if (endpoint.includes('chat') || endpoint.includes('completions')) {
      const messages = Array.isArray(body?.messages) ? body.messages : [{ role: 'user', content: body?.prompt || 'Test' }];
      const sim = generateSimulationResponse(model, messages, isStream);
      promptTokens = sim.promptTokens;
      completionTokens = sim.completionTokens;
      if (isStream) streamIterator = sim.streamIterator;
      else upstreamResponseData = sim.data;
    } else {
      upstreamResponseData = {
        error: {
          message: 'Offline Simulation Mode is active. Switch Active Routing Mode to "Live Middleman Proxy" in Router & Endpoints.',
          type: 'simulation_mode_active',
          code: 503,
        },
      };
      statusCode = 503;
    }
  } else if (!upstreamKey) {
    statusCode = 503;
    errorMsg = 'Missing upstream supplier API key';
    upstreamResponseData = {
      error: {
        message: 'No upstream supplier API key configured. Lock in your api.apinex.bond API key in the dashboard or set UPSTREAM_API_KEY.',
        type: 'missing_upstream_api_key',
        code: 503,
      },
    };
  } else {
    // Live transparent proxy to https://api.apinex.bond/v1
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    let timedOutOrFailed = false;

    const onClientAbort = () => controller.abort();
    if (abortSignal) {
      abortSignal.addEventListener('abort', onClientAbort, { once: true });
    }

    try {
      const forwardHeaders: Record<string, string> = {
        'Accept': isStream ? 'text/event-stream' : isBinaryAudioSpeech ? '*/*' : 'application/json',
        'Authorization': upstreamKey.startsWith('Bearer ') ? upstreamKey : `Bearer ${upstreamKey}`,
      };
      if (method !== 'GET' && method !== 'HEAD') {
        forwardHeaders['Content-Type'] = 'application/json';
      }

      const response = await fetch(targetUrl, {
        method,
        headers: forwardHeaders,
        body: method !== 'GET' && method !== 'HEAD' ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      statusCode = response.status;
      const upstreamContentType = response.headers.get('content-type') || '';

      if (isStream && response.ok && response.body && upstreamContentType.includes('text/event-stream')) {
        // Clear header timeout once streaming begins
        clearTimeout(timeoutId);
        responseContentType = 'text/event-stream';
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');

        async function* upstreamStreamGenerator() {
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              yield decoder.decode(value, { stream: true });
            }
          } finally {
            if (abortSignal) {
              abortSignal.removeEventListener('abort', onClientAbort);
            }
            reader.releaseLock();
          }
        }

        streamIterator = upstreamStreamGenerator();
        promptTokens = estimateTokens(JSON.stringify(body?.messages || body?.prompt || ''));
        completionTokens = 0;
      } else if (isBinaryAudioSpeech && response.ok) {
        const arr = await response.arrayBuffer();
        rawBuffer = Buffer.from(arr);
        responseContentType = upstreamContentType || 'audio/mpeg';
        promptTokens = estimateTokens(String(body?.input || ''));
        completionTokens = 0;
      } else {
        const text = await response.text();
        responseContentType = 'application/json';
        upstreamResponseData = parseUpstreamBody(text, upstreamContentType, statusCode, targetUrl);

        if (!response.ok) {
          errorMsg = upstreamResponseData?.error?.message || `Upstream HTTP ${statusCode}`;
        }

        if (response.ok && upstreamResponseData?.usage) {
          promptTokens = Number(upstreamResponseData.usage.prompt_tokens) || 0;
          completionTokens = Number(upstreamResponseData.usage.completion_tokens) || 0;
        } else if (response.ok) {
          promptTokens = estimateTokens(JSON.stringify(body?.messages || body?.prompt || body?.input || ''));
          const replyContent = upstreamResponseData?.choices?.[0]?.message?.content || '';
          completionTokens = replyContent ? estimateTokens(String(replyContent)) : 0;
        }
      }
    } catch (err: any) {
      timedOutOrFailed = true;
      const formatted = formatFetchError(err, targetUrl, timeoutMs);
      statusCode = formatted.statusCode;
      errorMsg = formatted.message;
      upstreamResponseData = {
        error: {
          message: formatted.message,
          type: formatted.type,
          code: formatted.statusCode,
        },
      };
      promptTokens = 0;
      completionTokens = 0;
    } finally {
      clearTimeout(timeoutId);
      if (abortSignal && (timedOutOrFailed || !streamIterator)) {
        abortSignal.removeEventListener('abort', onClientAbort);
      }
    }
  }

  // Only deduct tokens and bill 5x markup when the upstream returned a 2xx response
  let chargedFrom: 'free' | 'paid' | 'bypassed' = 'bypassed';
  let baseCost = 0;
  let markedUpCost = 0;

  if (statusCode >= 200 && statusCode < 300) {
    const deducted = await deductTokens(promptTokens, completionTokens, modality);
    chargedFrom = deducted.chargedFrom;
    baseCost = deducted.baseCost;
    markedUpCost = deducted.markedUpCost;
  }

  const latencyMs = Date.now() - startTime;

  const logEntry: RequestLog = {
    id: 'log-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 6),
    timestamp: new Date().toISOString(),
    endpoint,
    method,
    model,
    modality,
    targetUrl,
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    baseCost,
    markedUpCost,
    chargedFrom,
    statusCode,
    latencyMs,
    requestPreview: JSON.stringify(body || {}).slice(0, 300),
    responsePreview: rawBuffer
      ? `[Binary ${responseContentType}, ${rawBuffer.length} bytes]`
      : JSON.stringify(upstreamResponseData || {}).slice(0, 400),
    error: errorMsg,
  };

  await addLog(logEntry);

  return {
    statusCode,
    headers: {
      'Content-Type': responseContentType,
      'X-Native1-MarkedUp-Multiplier': String(config.markupMultiplier || 5.0),
      'X-Native1-Charged-From': chargedFrom,
      'X-Native1-Latency-Ms': String(latencyMs),
      'X-Native1-Bypass-Status': config.paywallBypassEnabled ? 'active' : 'inactive',
      'X-Native1-Model': model,
      'X-Native1-Upstream': targetBaseUrl,
      'X-Native1-Upstream-Status': String(statusCode),
    },
    data: upstreamResponseData,
    rawBuffer,
    isStream,
    streamIterator,
    log: logEntry,
  };
}
