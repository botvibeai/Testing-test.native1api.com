export interface User {
  email: string;
  role: 'admin';
  name: string;
}

export interface TokenBalance {
  freeTokens: number;
  maxFreeTokens: number;
  paidTokens: number;
  maxPaidTokens: number;
  totalTokensUsed: number;
  freeTokensUsed: number;
  paidTokensUsed: number;
  baseCostTotal: number;
  markedUpCostTotal: number; // 5x
  lastUpdated: string;
}

export interface RouterConfig {
  primaryUpstreamUrl: string; // e.g. "https://apinex.bond"
  testBaseUrl: string;        // e.g. "https://test.native1api.com"
  prodBaseUrl: string;        // e.g. "https://native1api.com"
  activeTarget: 'test' | 'primary' | 'smart_failover' | 'mock_simulation';
  upstreamApiKey: string;
  native1ApiKey: string;
  paywallBypassEnabled: boolean;
  markupMultiplier: number;   // 5x
  databaseUrl?: string;
  enableStream: boolean;
  timeoutMs: number;
  discoveredModels?: string[];
}

export interface AvailableModelItem {
  id: string;
  name: string;
  provider: string;
  modality: 'text' | 'image' | 'video' | 'voice' | 'embedding';
  description?: string;
}

export interface ModalityPricing {
  modality: 'text' | 'image' | 'video' | 'voice';
  name: string;
  unit: string;
  basePrice: number; // base price in USD per unit on apinex.bond
  markupMultiplier: number; // 5x
  calculatedPrice: number; // base * 5
}

export interface RequestLog {
  id: string;
  timestamp: string;
  endpoint: string;
  method: string;
  model: string;
  modality: 'text' | 'image' | 'video' | 'voice' | 'embedding';
  targetUrl: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  baseCost: number;
  markedUpCost: number;
  chargedFrom: 'free' | 'paid' | 'bypassed';
  statusCode: number;
  latencyMs: number;
  requestPreview?: string;
  responsePreview?: string;
  error?: string;
}

export interface GatewayApiKey {
  id: string;
  name: string;
  key: string;
  createdAt: string;
  lastUsedAt?: string;
  usageCount: number;
  isActive: boolean;
}

export interface TestChatRequest {
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
}
