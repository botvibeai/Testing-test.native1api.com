import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  apiRouter,
  handleOpenAIChatCompletions,
  handleOpenAIModels,
  handleOpenAIGeneric,
} from './server/routes';
import { initDatabase, getConfig } from './server/db';
import { resolveUpstreamApiKey } from './server/router-engine';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Core Middlewares
app.use(cors({ origin: true, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Initialize database or fallback store
initDatabase().catch((err) => {
  console.warn('Initial database boot notice:', err.message);
});

// Mount OpenAI-compatible Gateway Endpoints (both `/v1/*` and `/api/v1/*`)
const mountOpenAIEndpoints = (prefix: string) => {
  app.post(`${prefix}/chat/completions`, handleOpenAIChatCompletions);
  app.post(`${prefix}/completions`, (req, res) => handleOpenAIGeneric('/v1/completions', req, res));
  app.get(`${prefix}/models`, handleOpenAIModels);
  app.post(`${prefix}/embeddings`, (req, res) => handleOpenAIGeneric('/v1/embeddings', req, res));
  app.post(`${prefix}/images/generations`, (req, res) => handleOpenAIGeneric('/v1/images/generations', req, res));
  app.post(`${prefix}/audio/speech`, (req, res) => handleOpenAIGeneric('/v1/audio/speech', req, res));
  app.post(`${prefix}/audio/transcriptions`, (req, res) => handleOpenAIGeneric('/v1/audio/transcriptions', req, res));
};

mountOpenAIEndpoints('/v1');
mountOpenAIEndpoints('/api/v1');

// Mount Admin Management APIs
app.use('/api', apiRouter);

// Health check endpoint (reads live normalized config, never leaks secrets)
app.get('/health', (_req, res) => {
  const config = getConfig();
  res.json({
    status: 'ok',
    gateway: 'Test Native1API Smart Router',
    upstream: config.primaryUpstreamUrl,
    gatewayUrl: config.testBaseUrl,
    activeTarget: config.activeTarget,
    markupMultiplier: config.markupMultiplier,
    timeoutMs: config.timeoutMs,
    upstreamKeyConfigured: Boolean(resolveUpstreamApiKey(config)),
    bypassActive: config.paywallBypassEnabled,
  });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const config = getConfig();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Router running on http://0.0.0.0:${PORT}`);
    console.log(`   - Gateway Public URL: ${config.testBaseUrl}`);
    console.log(`   - Supplier Upstream:  ${config.primaryUpstreamUrl}`);
    console.log(`   - Timeout Cut-Off:    ${config.timeoutMs}ms`);
    console.log(`   - Markup Multiplier:  ${config.markupMultiplier}x`);
  });
}

startServer();
