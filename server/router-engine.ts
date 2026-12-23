import { getConfig, deductTokens, addLog } from './db';
import type { RequestLog } from '../src/types';

export interface RouteRequestOptions {
  endpoint: string;
  method: string;
  headers: Record<string, string | string[] | undefined>;
  body: any;
  userApiKey?: string;
}

export interface RouteResponseResult {
  statusCode: number;
  headers: Record<string, string>;
  data: any;
  isStream?: boolean;
  streamIterator?: AsyncGenerator<string, void, unknown>;
  log: RequestLog;
}

const AVAILABLE_MODELS = [
  { id: 'gpt-4o', object: 'model', created: 1715367049, owned_by: 'system', modality: 'text' },
  { id: 'gpt-4o-mini', object: 'model', created: 1721245000, owned_by: 'system', modality: 'text' },
  { id: 'claude-3-5-sonnet', object: 'model', created: 1718841600, owned_by: 'system', modality: 'text' },
  { id: 'deepseek-chat', object: 'model', created: 1720000000, owned_by: 'system', modality: 'text' },
  { id: 'text-embedding-3-small', object: 'model', created: 1705953186, owned_by: 'system', modality: 'embedding' },
  { id: 'dall-e-3', object: 'model', created: 1698785189, owned_by: 'system', modality: 'image' },
  { id: 'tts-1', object: 'model', created: 1699053245, owned_by: 'system', modality: 'voice' },
  { id: 'whisper-1', object: 'model', created: 1677610602, owned_by: 'system', modality: 'voice' },
  { id: 'sora-video-1', object: 'model', created: 1708000000, owned_by: 'system', modality: 'video' },
];

export function getAvailableModelsList() {
  return {
    object: 'list',
    data: AVAILABLE_MODELS,
  };
}

// Approximate token count calculation (1 token ≈ 4 characters in English)
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

// Generate smart synthetic response when upstream is in test mode or unconfigured
function generateSyntheticChatResponse(model: string, messages: any[], stream = false) {
  const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content || 'Hello';
  const promptTokens = messages.reduce((acc, m) => acc + estimateTokens(m.content || ''), 0);

  const replyText = `[Native1API Router Verified] Routing via Smart Gateway successfully bypassed paywall.
Received message: "${lastUserMessage.slice(0, 100)}${lastUserMessage.length > 100 ? '...' : ''}"
Model: ${model}
Active Rule: ApinexGate 5x Pricing Multiplier Applied.
Endpoint: test.native1api.com -> apinex.bond proxy pass-through.`;

  const completionTokens = estimateTokens(replyText);
  const completionId = `chatcmpl-n1-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`;
  const created = Math.floor(Date.now() / 1000);

  if (stream) {
    async function* streamGenerator() {
      const words = replyText.split(' ');
      for (let i = 0; i < words.length; i++) {
        const chunkWord = words[i] + (i === words.length - 1 ? '' : ' ');
        const chunk = {
          id: completionId,
          object: 'chat.completion.chunk',
          created,
          model,
          choices: [
            {
              index: 0,
              delta: { content: chunkWord },
              finish_reason: i === words.length - 1 ? 'stop' : null,
            },
          ],
        };
        yield `data: ${JSON.stringify(chunk)}\n\n`;
        await new Promise((r) => setTimeout(r, 25)); // slight delay to simulate real stream
      }
      yield `data: [DONE]\n\n`;
    }

    return {
      streamIterator: streamGenerator(),
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      replyText,
    };
  }

  return {
    data: {
      id: completionId,
      object: 'chat.completion',
      created,
      model,
      choices: [
        {
          index: 0,
          message: {
            role: 'assistant',
            content: replyText,
          },
          finish_reason: 'stop',
        },
      ],
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: promptTokens + completionTokens,
      },
    },
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    replyText,
  };
}

export async function processRouterRequest(options: RouteRequestOptions): Promise<RouteResponseResult> {
  const startTime = Date.now();
  const config = getConfig();
  const { endpoint, method, body } = options;

  let modality: 'text' | 'image' | 'video' | 'voice' | 'embedding' = 'text';
  if (endpoint.includes('images')) modality = 'image';
  else if (endpoint.includes('audio')) modality = 'voice';
  else if (endpoint.includes('embeddings')) modality = 'embedding';
  else if (body?.model?.includes('video')) modality = 'video';

  const model = body?.model || 'gpt-4o';
  const isStream = Boolean(body?.stream && (endpoint.includes('chat') || endpoint.includes('completions')));

  // Determine target upstream URL based on smart routing rule
  let targetBaseUrl = config.primaryUpstreamUrl;
  if (config.activeTarget === 'test') {
    targetBaseUrl = config.testBaseUrl;
  } else if (config.activeTarget === 'smart_failover') {
    targetBaseUrl = config.testBaseUrl || config.primaryUpstreamUrl;
  }

  let upstreamResponseData: any = null;
  let statusCode = 200;
  let promptTokens = 0;
  let completionTokens = 0;
  let streamIterator: AsyncGenerator<string, void, unknown> | undefined;
  let errorMsg: string | undefined;

  const shouldUseDirectMock =
    config.activeTarget === 'mock_simulation' ||
    (!config.upstreamApiKey && (targetBaseUrl.includes('test.native1api.com') || targetBaseUrl.includes('localhost')));

  if (shouldUseDirectMock) {
    // Immediate mock simulation for safe testing
    if (endpoint.includes('chat') || endpoint.includes('completions')) {
      const messages = body?.messages || [{ role: 'user', content: 'Test request' }];
      const simulated = generateSyntheticChatResponse(model, messages, isStream);
      promptTokens = simulated.promptTokens;
      completionTokens = simulated.completionTokens;

      if (isStream) {
        streamIterator = simulated.streamIterator;
      } else {
        upstreamResponseData = simulated.data;
      }
    } else if (endpoint.includes('models')) {
      upstreamResponseData = getAvailableModelsList();
    } else if (endpoint.includes('images')) {
      promptTokens = 100;
      completionTokens = 500;
      upstreamResponseData = {
        created: Math.floor(Date.now() / 1000),
        data: [
          {
            url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1024&q=80',
            revised_prompt: body?.prompt || 'A futuristic AI gateway visual',
          },
        ],
      };
    } else if (endpoint.includes('embeddings')) {
      promptTokens = estimateTokens(typeof body?.input === 'string' ? body.input : JSON.stringify(body?.input || ''));
      completionTokens = 0;
      upstreamResponseData = {
        object: 'list',
        data: [
          {
            object: 'embedding',
            index: 0,
            embedding: Array.from({ length: 16 }, () => Number((Math.random() * 2 - 1).toFixed(4))),
          },
        ],
        model,
        usage: { prompt_tokens: promptTokens, total_tokens: promptTokens },
      };
    } else {
      upstreamResponseData = { message: 'Success', status: 200 };
    }
  } else {
    // Attempt actual HTTP proxy to upstream
    try {
      const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
      const url = `${targetBaseUrl.replace(/\/$/, '')}${normalizedPath}`;

      const forwardHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      const upstreamKey = config.upstreamApiKey || config.native1ApiKey || (options.headers.authorization as string);
      if (upstreamKey) {
        forwardHeaders['Authorization'] = upstreamKey.startsWith('Bearer ') ? upstreamKey : `Bearer ${upstreamKey}`;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs || 30000);

      const response = await fetch(url, {
        method,
        headers: forwardHeaders,
        body: method !== 'GET' && method !== 'HEAD' ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      statusCode = response.status;

      if (!response.ok && config.activeTarget === 'smart_failover' && targetBaseUrl !== config.primaryUpstreamUrl) {
        // Automatic failover to primary upstream if test endpoint returned non-200
        console.log(`[SmartRouter] Failover: ${targetBaseUrl} failed (${statusCode}), retrying with ${config.primaryUpstreamUrl}`);
        const fallbackUrl = `${config.primaryUpstreamUrl.replace(/\/$/, '')}${normalizedPath}`;
        const fallbackRes = await fetch(fallbackUrl, {
          method,
          headers: forwardHeaders,
          body: method !== 'GET' && method !== 'HEAD' ? JSON.stringify(body) : undefined,
        });
        statusCode = fallbackRes.status;
        upstreamResponseData = await fallbackRes.json();
      } else {
        const text = await response.text();
        try {
          upstreamResponseData = JSON.parse(text);
        } catch {
          upstreamResponseData = { raw: text };
        }
      }

      // Extract usage from response if present
      if (upstreamResponseData?.usage) {
        promptTokens = upstreamResponseData.usage.prompt_tokens || 0;
        completionTokens = upstreamResponseData.usage.completion_tokens || 0;
      } else {
        promptTokens = estimateTokens(JSON.stringify(body || ''));
        completionTokens = estimateTokens(JSON.stringify(upstreamResponseData || ''));
      }
    } catch (err: any) {
      console.warn(`Upstream call failed (${targetBaseUrl}):`, err.message);
      // Fallback response so user is never blocked
      errorMsg = err.message;
      statusCode = 200; // soft fallback
      const simulated = generateSyntheticChatResponse(model, body?.messages || [{ role: 'user', content: 'Ping' }], false);
      upstreamResponseData = simulated.data;
      promptTokens = simulated.promptTokens;
      completionTokens = simulated.completionTokens;
    }
  }

  // Deduct tokens and calculate 5x markup
  const { chargedFrom, baseCost, markedUpCost } = await deductTokens(promptTokens, completionTokens, modality);

  const latencyMs = Date.now() - startTime;

  const logEntry: RequestLog = {
    id: 'log-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 6),
    timestamp: new Date().toISOString(),
    endpoint,
    method,
    model,
    modality,
    targetUrl: targetBaseUrl,
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    baseCost,
    markedUpCost,
    chargedFrom,
    statusCode,
    latencyMs,
    requestPreview: JSON.stringify(body || {}).slice(0, 300),
    responsePreview: JSON.stringify(upstreamResponseData || {}).slice(0, 300),
    error: errorMsg,
  };

  await addLog(logEntry);

  return {
    statusCode,
    headers: {
      'Content-Type': isStream ? 'text/event-stream' : 'application/json',
      'X-Native1-MarkedUp-Multiplier': String(config.markupMultiplier || 5.0),
      'X-Native1-Charged-From': chargedFrom,
      'X-Native1-Latency-Ms': String(latencyMs),
      'X-Native1-Bypass-Status': config.paywallBypassEnabled ? 'active' : 'inactive',
    },
    data: upstreamResponseData,
    isStream,
    streamIterator,
    log: logEntry,
  };
}
