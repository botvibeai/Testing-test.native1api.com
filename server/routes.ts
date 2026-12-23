import { Router, Request, Response } from 'express';
import {
  getConfig,
  updateConfig,
  getBalance,
  resetBalance,
  adjustBalance,
  getPricing,
  updatePricing,
  getApiKeys,
  createApiKey,
  deleteApiKey,
  isValidApiKey,
  getLogs,
  clearLogs,
  initDatabase,
  getDbStatus,
  lockApiKey,
} from './db';
import { processRouterRequest, fetchLiveUpstreamModels, resolveUpstreamApiKey } from './router-engine';

export const apiRouter = Router();

// Required Admin Credentials
const REQUIRED_EMAIL = 'michael@native1api.com';
const REQUIRED_PASSWORD = 'Brylancl#1';

// In-memory active session tokens
const activeSessions = new Set<string>();

function getBearerToken(req: Request): string {
  const auth = req.headers['authorization'];
  if (typeof auth !== 'string') return '';
  return auth.replace(/^Bearer\s+/i, '').trim();
}

// Middleware: admin session only (mutating/config routes)
function requireAuth(req: Request, res: Response, next: () => void) {
  const token = req.cookies?.n1_session || req.headers['x-session-token'];
  if (token && activeSessions.has(token as string)) {
    return next();
  }
  return res.status(401).json({ error: 'Unauthorized: Gateway locked. Please sign in with michael@native1api.com' });
}

// Middleware: admin session OR valid Gateway API key (read-only pricing/balance/models routes)
function requireAuthOrApiKey(req: Request, res: Response, next: () => void) {
  const sessionToken = req.cookies?.n1_session || req.headers['x-session-token'];
  if (sessionToken && activeSessions.has(sessionToken as string)) {
    return next();
  }
  const apiKey = getBearerToken(req);
  if (apiKey && isValidApiKey(apiKey)) {
    return next();
  }
  return res.status(401).json({
    error: 'Unauthorized: Sign in with michael@native1api.com or pass a valid Gateway API key via Authorization: Bearer <key>.',
  });
}

// Enforce client Gateway API key on /v1/* endpoints
function verifyGatewayClientKey(req: Request, res: Response): boolean {
  const apiKeys = getApiKeys();
  const provided = getBearerToken(req);

  // Require a valid active Gateway key whenever keys exist
  if (apiKeys.some((k) => k.isActive)) {
    if (!provided || !isValidApiKey(provided)) {
      res.status(401).json({
        error: {
          message: 'Invalid or missing Gateway API key. Create a key in the dashboard and send it as Authorization: Bearer sk-...',
          type: 'invalid_api_key',
          code: 401,
        },
      });
      return false;
    }
  }
  return true;
}

// ---------------- AUTH ROUTES ----------------
apiRouter.post('/auth/login', (req: Request, res: Response) => {
  const { email, password } = req.body || {};
  if (email === REQUIRED_EMAIL && password === REQUIRED_PASSWORD) {
    const sessionToken = 'sess-' + Math.random().toString(36).substring(2) + Date.now().toString(36);
    activeSessions.add(sessionToken);

    res.cookie('n1_session', sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.json({
      success: true,
      token: sessionToken,
      user: {
        email: REQUIRED_EMAIL,
        role: 'admin',
        name: 'Michael (Gateway Admin)',
      },
    });
  }

  return res.status(401).json({
    error: 'Invalid credentials. Only michael@native1api.com is authorized.',
  });
});

apiRouter.post('/auth/logout', (req: Request, res: Response) => {
  const token = req.cookies?.n1_session || req.headers['x-session-token'];
  if (token) {
    activeSessions.delete(token as string);
  }
  res.clearCookie('n1_session');
  res.json({ success: true, message: 'Logged out successfully' });
});

apiRouter.get('/auth/me', (req: Request, res: Response) => {
  const token = req.cookies?.n1_session || req.headers['x-session-token'];
  if (token && activeSessions.has(token as string)) {
    return res.json({
      authenticated: true,
      user: {
        email: REQUIRED_EMAIL,
        role: 'admin',
        name: 'Michael (Gateway Admin)',
      },
    });
  }
  return res.json({ authenticated: false });
});

// ---------------- CONFIG ROUTES ----------------
apiRouter.get('/config', requireAuth, (_req: Request, res: Response) => {
  res.json(getConfig());
});

apiRouter.post('/config', requireAuth, async (req: Request, res: Response) => {
  try {
    const updated = await updateConfig(req.body);
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Dedicated Instant Key Lock-in
apiRouter.post('/config/lock-key', requireAuth, async (req: Request, res: Response) => {
  try {
    const { apiKey } = req.body || {};
    if (typeof apiKey !== 'string') {
      return res.status(400).json({ error: 'apiKey string required' });
    }
    const cleanKey = apiKey.trim();
    const updated = await lockApiKey(cleanKey);
    return res.json({
      success: true,
      locked: Boolean(cleanKey),
      keyLength: cleanKey.length,
      keyFingerprint: cleanKey ? `${cleanKey.slice(0, 8)}...${cleanKey.slice(-4)}` : 'None',
      config: updated,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Live Upstream Model Discovery (accepts admin session OR Gateway API key)
apiRouter.get('/upstream/models', requireAuthOrApiKey, async (_req: Request, res: Response) => {
  const config = getConfig();
  const result = await fetchLiveUpstreamModels(config);
  if (result.success && result.models.length > 0) {
    await updateConfig({ discoveredModels: result.models });
  }
  res.status(result.success ? 200 : result.statusCode).json(result);
});

// ---------------- BALANCE & TOKEN LEDGER ----------------
apiRouter.get('/balance', requireAuthOrApiKey, (_req: Request, res: Response) => {
  res.json(getBalance());
});

apiRouter.post('/balance/reset', requireAuth, async (_req: Request, res: Response) => {
  const balance = await resetBalance();
  res.json(balance);
});

apiRouter.post('/balance/adjust', requireAuth, async (req: Request, res: Response) => {
  const { freeTokens, paidTokens } = req.body;
  if (typeof freeTokens !== 'number' || typeof paidTokens !== 'number') {
    return res.status(400).json({ error: 'freeTokens and paidTokens numbers required' });
  }
  const balance = await adjustBalance(freeTokens, paidTokens);
  res.json(balance);
});

// ---------------- PRICING ROUTES (5X MULTIPLIER) ----------------
apiRouter.get('/pricing', requireAuthOrApiKey, (_req: Request, res: Response) => {
  res.json(getPricing());
});

apiRouter.post('/pricing', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Expected array of pricing rules' });
    }
    const pricing = await updatePricing(req.body);
    res.json(pricing);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------- API KEYS ----------------
apiRouter.get('/keys', requireAuth, (_req: Request, res: Response) => {
  res.json(getApiKeys());
});

apiRouter.post('/keys', requireAuth, async (req: Request, res: Response) => {
  const { name } = req.body || {};
  const key = await createApiKey(name);
  res.json(key);
});

apiRouter.delete('/keys/:id', requireAuth, async (req: Request, res: Response) => {
  await deleteApiKey(req.params.id);
  res.json({ success: true });
});

// ---------------- LOGS ----------------
apiRouter.get('/logs', requireAuth, (req: Request, res: Response) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 100;
  res.json(getLogs(limit));
});

apiRouter.delete('/logs', requireAuth, async (_req: Request, res: Response) => {
  await clearLogs();
  res.json({ success: true });
});

// ---------------- NEON DATABASE STATUS & TEST ----------------
apiRouter.get('/db/status', requireAuth, (_req: Request, res: Response) => {
  res.json(getDbStatus());
});

apiRouter.post('/db/test', requireAuth, async (req: Request, res: Response) => {
  const { databaseUrl } = req.body || {};
  const result = await initDatabase(databaseUrl);
  res.json(result);
});

// ---------------- OPENAI COMPATIBLE GATEWAY ENDPOINT HANDLERS ----------------
export async function handleOpenAIChatCompletions(req: Request, res: Response) {
  if (!verifyGatewayClientKey(req, res)) return;

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const result = await processRouterRequest({
      endpoint: '/v1/chat/completions',
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: req.body,
      abortSignal: abortController.signal,
    });

    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }

    if (result.isStream && result.streamIterator) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.status(result.statusCode);

      for await (const chunk of result.streamIterator) {
        if (res.writableEnded) break;
        res.write(chunk);
      }
      if (!res.writableEnded) res.end();
      return;
    }

    return res.status(result.statusCode).json(result.data);
  } catch (err: any) {
    console.error('Chat completions proxy error:', err);
    if (!res.headersSent) {
      return res.status(500).json({ error: { message: err.message, type: 'router_error' } });
    }
    res.end();
  }
}

export async function handleOpenAIModels(req: Request, res: Response) {
  if (!verifyGatewayClientKey(req, res)) return;

  const config = getConfig();
  const result = await fetchLiveUpstreamModels(config);

  res.setHeader('X-Native1-Upstream', config.primaryUpstreamUrl);
  res.setHeader('X-Native1-Upstream-Status', String(result.statusCode));
  res.setHeader('X-Native1-Latency-Ms', String(result.latencyMs));
  res.setHeader('X-Native1-Upstream-Key-Configured', String(Boolean(resolveUpstreamApiKey(config))));

  if (result.success && result.models.length > 0) {
    await updateConfig({ discoveredModels: result.models });
  }

  return res.status(result.statusCode).json(result.data);
}

export async function handleOpenAIGeneric(endpoint: string, req: Request, res: Response) {
  if (!verifyGatewayClientKey(req, res)) return;

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const result = await processRouterRequest({
      endpoint,
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: req.body,
      abortSignal: abortController.signal,
    });

    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }

    if (result.rawBuffer) {
      return res.status(result.statusCode).send(result.rawBuffer);
    }

    return res.status(result.statusCode).json(result.data);
  } catch (err: any) {
    return res.status(500).json({ error: { message: err.message, type: 'router_error' } });
  }
}
