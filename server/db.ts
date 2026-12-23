import fs from 'fs';
import path from 'path';
import pg from 'pg';
import type { RouterConfig, TokenBalance, GatewayApiKey, RequestLog, ModalityPricing } from '../src/types';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'native1api_store.json');

const DEFAULT_CONFIG: RouterConfig = {
  primaryUpstreamUrl: process.env.APINEX_BASE_URL || 'https://api.apinex.bond/v1',
  testBaseUrl: process.env.TEST_NATIVE1_URL || 'https://test.native1api.com',
  prodBaseUrl: process.env.NATIVE1_BASE_URL || 'https://test.native1api.com/v1',
  activeTarget: 'smart_failover',
  upstreamApiKey: process.env.UPSTREAM_API_KEY || process.env.TESTNATIVE1_API_KEY || '',
  native1ApiKey: '',
  paywallBypassEnabled: true, // Bypass paywalls on Native1API for testing
  markupMultiplier: 5.0, // 5x markup
  databaseUrl: process.env.DATABASE_URL || '',
  enableStream: true,
  timeoutMs: 15000, // 15 seconds standard cut-off timeout
};

const DEFAULT_BALANCE: TokenBalance = {
  freeTokens: 12000000,    // 12M free tokens
  maxFreeTokens: 12000000,
  paidTokens: 5000000,     // 5M paid tokens
  maxPaidTokens: 5000000,
  totalTokensUsed: 0,
  freeTokensUsed: 0,
  paidTokensUsed: 0,
  baseCostTotal: 0,
  markedUpCostTotal: 0,
  lastUpdated: new Date().toISOString(),
};

const DEFAULT_PRICING: ModalityPricing[] = [
  { modality: 'text', name: 'Text / Chat (per 1M tokens)', unit: '1M tokens', basePrice: 0.15, markupMultiplier: 5.0, calculatedPrice: 0.75 },
  { modality: 'image', name: 'Image Generation (per image)', unit: '1 image', basePrice: 0.02, markupMultiplier: 5.0, calculatedPrice: 0.10 },
  { modality: 'video', name: 'Video Generation (per second)', unit: '1 second', basePrice: 0.05, markupMultiplier: 5.0, calculatedPrice: 0.25 },
  { modality: 'voice', name: 'Voice / Speech TTS (per 1k chars)', unit: '1k chars', basePrice: 0.015, markupMultiplier: 5.0, calculatedPrice: 0.075 },
];

const DEFAULT_API_KEYS: GatewayApiKey[] = [
  {
    id: 'key-default-admin',
    name: 'Native1API Master Key',
    key: 'sk-native1-master-bypass-' + Math.random().toString(36).substring(2, 10),
    createdAt: new Date().toISOString(),
    usageCount: 0,
    isActive: true,
  },
];

interface LocalStore {
  config: RouterConfig;
  balance: TokenBalance;
  pricing: ModalityPricing[];
  apiKeys: GatewayApiKey[];
  logs: RequestLog[];
}

let pgPool: pg.Pool | null = null;
let isNeonConnected = false;
let neonError: string | null = null;

// Initialize in-memory cache from file or defaults
let memoryStore: LocalStore = {
  config: { ...DEFAULT_CONFIG },
  balance: { ...DEFAULT_BALANCE },
  pricing: [...DEFAULT_PRICING],
  apiKeys: [...DEFAULT_API_KEYS],
  logs: [],
};

const KEY_FILE = path.join(DATA_DIR, 'locked_upstream_key.txt');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadLocalFile() {
  ensureDataDir();
  if (fs.existsSync(STORE_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8'));
      memoryStore = {
        config: { ...DEFAULT_CONFIG, ...(data.config || {}) },
        balance: { ...DEFAULT_BALANCE, ...(data.balance || {}) },
        pricing: Array.isArray(data.pricing) && data.pricing.length > 0 ? data.pricing : [...DEFAULT_PRICING],
        apiKeys: Array.isArray(data.apiKeys) && data.apiKeys.length > 0 ? data.apiKeys : [...DEFAULT_API_KEYS],
        logs: Array.isArray(data.logs) ? data.logs : [],
      };
    } catch (err) {
      console.warn('Failed to parse local store file, using defaults', err);
    }
  } else {
    saveLocalFile();
  }

  // Load locked upstream key from dedicated file if present
  if (fs.existsSync(KEY_FILE)) {
    try {
      const lockedKey = fs.readFileSync(KEY_FILE, 'utf-8').trim();
      if (lockedKey) {
        memoryStore.config.upstreamApiKey = lockedKey;
      }
    } catch (err) {
      console.warn('Failed to read KEY_FILE', err);
    }
  }
}

function saveLocalFile() {
  try {
    ensureDataDir();
    fs.writeFileSync(STORE_FILE, JSON.stringify(memoryStore, null, 2), 'utf-8');
    if (memoryStore.config.upstreamApiKey) {
      fs.writeFileSync(KEY_FILE, memoryStore.config.upstreamApiKey, 'utf-8');
    }
  } catch (err) {
    console.error('Failed to write local store file', err);
  }
}

export async function initDatabase(dbUrl?: string): Promise<{ connected: boolean; message: string }> {
  loadLocalFile();

  const targetUrl = dbUrl || memoryStore.config.databaseUrl || process.env.DATABASE_URL;
  if (!targetUrl || targetUrl.trim() === '') {
    isNeonConnected = false;
    neonError = 'No Neon DATABASE_URL provided. Operating in persistent local store mode.';
    return { connected: false, message: neonError };
  }

  try {
    if (pgPool) {
      await pgPool.end().catch(() => {});
    }

    pgPool = new pg.Pool({
      connectionString: targetUrl,
      ssl: targetUrl.includes('localhost') ? false : { rejectUnauthorized: false },
      connectionTimeoutMillis: 5000,
    });

    const client = await pgPool.connect();
    
    // Create tables if they do not exist
    await client.query(`
      CREATE TABLE IF NOT EXISTS native1_store (
        key VARCHAR(64) PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Verify or load remote store
    const res = await client.query('SELECT key, value FROM native1_store');
    const dbMap = new Map<string, any>();
    for (const row of res.rows) {
      dbMap.set(row.key, row.value);
    }

    if (dbMap.has('config')) memoryStore.config = dbMap.get('config');
    if (dbMap.has('balance')) memoryStore.balance = dbMap.get('balance');
    if (dbMap.has('pricing')) memoryStore.pricing = dbMap.get('pricing');
    if (dbMap.has('apiKeys')) memoryStore.apiKeys = dbMap.get('apiKeys');
    if (dbMap.has('logs')) memoryStore.logs = dbMap.get('logs');

    // Save initial state back if empty
    if (!dbMap.has('balance')) {
      await client.query(
        'INSERT INTO native1_store (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2',
        ['balance', memoryStore.balance]
      );
    }

    client.release();
    isNeonConnected = true;
    neonError = null;
    return { connected: true, message: 'Successfully connected to Neon PostgreSQL database!' };
  } catch (err: any) {
    console.warn('Neon DB connection failed:', err.message);
    isNeonConnected = false;
    neonError = err.message || 'Failed to connect to Neon database';
    return { connected: false, message: neonError || 'Failed to connect to Neon database' };
  }
}

async function persistKey(key: 'config' | 'balance' | 'pricing' | 'apiKeys' | 'logs', value: any) {
  saveLocalFile();
  if (isNeonConnected && pgPool) {
    try {
      await pgPool.query(
        'INSERT INTO native1_store (key, value, updated_at) VALUES ($1, $2, CURRENT_TIMESTAMP) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = CURRENT_TIMESTAMP',
        [key, value]
      );
    } catch (err) {
      console.warn(`Failed to persist ${key} to Neon DB:`, err);
    }
  }
}

// Database Getters & Setters
export function getConfig(): RouterConfig {
  return { ...memoryStore.config };
}

export async function updateConfig(newConfig: Partial<RouterConfig>): Promise<RouterConfig> {
  memoryStore.config = { ...memoryStore.config, ...newConfig };
  await persistKey('config', memoryStore.config);
  return { ...memoryStore.config };
}

export async function lockApiKey(apiKey: string): Promise<RouterConfig> {
  memoryStore.config.upstreamApiKey = apiKey.trim();
  await persistKey('config', memoryStore.config);
  return { ...memoryStore.config };
}

export function getBalance(): TokenBalance {
  return { ...memoryStore.balance };
}

export async function deductTokens(
  promptTokens: number,
  completionTokens: number,
  modality: 'text' | 'image' | 'video' | 'voice' | 'embedding' = 'text'
): Promise<{ chargedFrom: 'free' | 'paid' | 'bypassed'; baseCost: number; markedUpCost: number; balance: TokenBalance }> {
  const totalTokens = promptTokens + completionTokens;
  const config = memoryStore.config;
  const multiplier = config.markupMultiplier || 5.0;

  // Base pricing calculation per modality
  let baseCost = 0;
  if (modality === 'text' || modality === 'embedding') {
    // 0.15 per 1M tokens base
    baseCost = (totalTokens / 1_000_000) * 0.15;
  } else if (modality === 'image') {
    baseCost = 0.02; // 0.02 base per image
  } else if (modality === 'video') {
    baseCost = 0.05 * 5; // 5 seconds default
  } else if (modality === 'voice') {
    baseCost = (totalTokens / 1_000) * 0.015;
  }

  const markedUpCost = baseCost * multiplier; // 5x pricing rule

  let chargedFrom: 'free' | 'paid' | 'bypassed' = 'bypassed';

  if (!config.paywallBypassEnabled) {
    // Deduct from free tokens first, then paid tokens
    if (memoryStore.balance.freeTokens >= totalTokens) {
      memoryStore.balance.freeTokens -= totalTokens;
      memoryStore.balance.freeTokensUsed += totalTokens;
      chargedFrom = 'free';
    } else if (memoryStore.balance.freeTokens > 0) {
      const remainingNeed = totalTokens - memoryStore.balance.freeTokens;
      memoryStore.balance.freeTokensUsed += memoryStore.balance.freeTokens;
      memoryStore.balance.freeTokens = 0;

      if (memoryStore.balance.paidTokens >= remainingNeed) {
        memoryStore.balance.paidTokens -= remainingNeed;
        memoryStore.balance.paidTokensUsed += remainingNeed;
        chargedFrom = 'paid';
      } else {
        memoryStore.balance.paidTokensUsed += memoryStore.balance.paidTokens;
        memoryStore.balance.paidTokens = 0;
        chargedFrom = 'paid';
      }
    } else if (memoryStore.balance.paidTokens >= totalTokens) {
      memoryStore.balance.paidTokens -= totalTokens;
      memoryStore.balance.paidTokensUsed += totalTokens;
      chargedFrom = 'paid';
    } else {
      memoryStore.balance.paidTokens = 0;
      chargedFrom = 'paid';
    }
  } else {
    // Paywall bypassed: track usage without locking
    if (memoryStore.balance.freeTokens >= totalTokens) {
      memoryStore.balance.freeTokens -= totalTokens;
      memoryStore.balance.freeTokensUsed += totalTokens;
      chargedFrom = 'free';
    } else if (memoryStore.balance.paidTokens >= totalTokens) {
      memoryStore.balance.paidTokens -= totalTokens;
      memoryStore.balance.paidTokensUsed += totalTokens;
      chargedFrom = 'paid';
    } else {
      chargedFrom = 'bypassed';
    }
  }

  memoryStore.balance.totalTokensUsed += totalTokens;
  memoryStore.balance.baseCostTotal += baseCost;
  memoryStore.balance.markedUpCostTotal += markedUpCost;
  memoryStore.balance.lastUpdated = new Date().toISOString();

  await persistKey('balance', memoryStore.balance);

  return { chargedFrom, baseCost, markedUpCost, balance: { ...memoryStore.balance } };
}

export async function resetBalance(): Promise<TokenBalance> {
  memoryStore.balance = { ...DEFAULT_BALANCE, lastUpdated: new Date().toISOString() };
  await persistKey('balance', memoryStore.balance);
  return memoryStore.balance;
}

export async function adjustBalance(freeTokens: number, paidTokens: number): Promise<TokenBalance> {
  memoryStore.balance.freeTokens = freeTokens;
  memoryStore.balance.paidTokens = paidTokens;
  memoryStore.balance.lastUpdated = new Date().toISOString();
  await persistKey('balance', memoryStore.balance);
  return memoryStore.balance;
}

export function getPricing(): ModalityPricing[] {
  return [...memoryStore.pricing];
}

export async function updatePricing(pricing: ModalityPricing[]): Promise<ModalityPricing[]> {
  memoryStore.pricing = pricing;
  await persistKey('pricing', memoryStore.pricing);
  return memoryStore.pricing;
}

export function getApiKeys(): GatewayApiKey[] {
  return [...memoryStore.apiKeys];
}

export async function createApiKey(name: string): Promise<GatewayApiKey> {
  // Generate standard 51-char OpenAI format key: sk-...
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let rand = '';
  for (let i = 0; i < 48; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  const key = `sk-${rand}`;

  const newKey: GatewayApiKey = {
    id: 'key-' + Math.random().toString(36).substring(2, 9),
    name: name || `OpenAI Key ${memoryStore.apiKeys.length + 1}`,
    key,
    createdAt: new Date().toISOString(),
    usageCount: 0,
    isActive: true,
  };
  memoryStore.apiKeys.unshift(newKey);
  await persistKey('apiKeys', memoryStore.apiKeys);
  return newKey;
}

export function validateAndRecordApiKey(providedKey: string): { valid: boolean; keyObj?: GatewayApiKey } {
  if (!providedKey) return { valid: false };
  const clean = providedKey.replace(/^Bearer\s+/i, '').trim();
  const found = memoryStore.apiKeys.find((k) => k.key === clean && k.isActive);
  if (found) {
    found.usageCount = (found.usageCount || 0) + 1;
    found.lastUsedAt = new Date().toISOString();
    persistKey('apiKeys', memoryStore.apiKeys).catch(() => {});
    return { valid: true, keyObj: found };
  }
  return { valid: false };
}

export async function deleteApiKey(id: string): Promise<boolean> {
  memoryStore.apiKeys = memoryStore.apiKeys.filter((k) => k.id !== id);
  await persistKey('apiKeys', memoryStore.apiKeys);
  return true;
}

export function getLogs(limit = 100): RequestLog[] {
  return memoryStore.logs.slice(0, limit);
}

export async function addLog(log: RequestLog): Promise<void> {
  memoryStore.logs.unshift(log);
  if (memoryStore.logs.length > 500) {
    memoryStore.logs = memoryStore.logs.slice(0, 500);
  }
  await persistKey('logs', memoryStore.logs);
}

export async function clearLogs(): Promise<void> {
  memoryStore.logs = [];
  await persistKey('logs', memoryStore.logs);
}

export function getDbStatus(): { isNeonConnected: boolean; error: string | null } {
  return { isNeonConnected, error: neonError };
}
