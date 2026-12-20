import axios, { AxiosInstance } from 'axios';
import { AiTextProvider, AiTextRequest, AiTextResponse } from '@/types';

/**
 * AiTextService - Multi-provider AI text generation
 * Supports: Gemini, OpenAI, OpenRouter, Kimi, MiMo, GLM
 * Pure TypeScript, works with Expo Go
 */

// Provider configurations
const PROVIDER_CONFIGS: Record<AiTextProvider, {
  name: string;
  baseURL: string;
  apiKeyCredential: string;
  defaultModel: string;
  models: string[];
  endpointSuffix: string;
  requiresApiKey: boolean;
}> = {
  gemini: {
    name: 'Google Gemini',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/models',
    apiKeyCredential: 'gemini_api_key',
    defaultModel: 'gemini-3.5-flash',
    models: ['gemini-3.5-flash', 'gemini-3.7-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-pro-preview'],
    endpointSuffix: ':generateContent',
    requiresApiKey: true,
  },
  openai: {
    name: 'OpenAI',
    baseURL: 'https://api.openai.com/v1/chat/completions',
    apiKeyCredential: 'openai_api_key',
    defaultModel: 'gpt-5.6',
    models: ['gpt-5.6', 'gpt-5.6-terra', 'gpt-5.6-luna'],
    endpointSuffix: '',
    requiresApiKey: true,
  },
  openrouter: {
    name: 'OpenRouter',
    baseURL: 'https://openrouter.ai/api/v1/chat/completions',
    apiKeyCredential: 'openrouter_api_key',
    defaultModel: 'openai/gpt-5.6-sol',
    models: ['openai/gpt-5.6-sol', 'anthropic/claude-fable-5', 'google/gemini-3.7-flash', 'moonshotai/kimi-k3', 'z-ai/glm-5.3'],
    endpointSuffix: '',
    requiresApiKey: true,
  },
  kimi: {
    name: 'Kimi (Moonshot AI)',
    baseURL: 'https://api.moonshot.ai/v1/chat/completions',
    apiKeyCredential: 'kimi_api_key',
    defaultModel: 'kimi-k3',
    models: ['kimi-k3', 'kimi-k2.7-code', 'kimi-k2.6'],
    endpointSuffix: '',
    requiresApiKey: true,
  },
  mimo: {
    name: 'MiMo (Xiaomi)',
    baseURL: 'https://api.xiaomimimo.com/v1/chat/completions',
    apiKeyCredential: 'mimo_api_key',
    defaultModel: 'mimo-v2.5-pro',
    models: ['mimo-v2.5-pro', 'mimo-v2.5'],
    endpointSuffix: '',
    requiresApiKey: true,
  },
  glm: {
    name: 'GLM (Zhipu AI)',
    baseURL: 'https://api.z.ai/api/paas/v4/chat/completions',
    apiKeyCredential: 'glm_api_key',
    defaultModel: 'glm-5.3',
    models: ['glm-5.3', 'glm-5.2', 'glm-5.1'],
    endpointSuffix: '',
    requiresApiKey: true,
  },
};

export class AiTextService {
  private clients: Map<AiTextProvider, AxiosInstance> = new Map();
  private apiKeys: Map<AiTextProvider, string> = new Map();

  constructor() {
    this.loadApiKeys();
  }

  /**
   * Load API keys from SecureStore
   */
  private async loadApiKeys(): Promise<void> {
    return;
  }

  /**
   * Create axios client for a provider
   */
  private createClient(provider: AiTextProvider, apiKey: string): void {
    const config = PROVIDER_CONFIGS[provider];
    const client = axios.create({
      baseURL: config.baseURL,
      timeout: 60000,
      headers: this.getHeaders(provider, apiKey),
    });

    // Add response interceptor for error handling
    client.interceptors.response.use(
      response => response,
      error => {
        if (error.response?.status === 429) {
          // Rate limited
          console.warn(`${config.name}: Rate limited`);
        }
        return Promise.reject(error);
      }
    );

    this.clients.set(provider, client);
  }

  private getHeaders(provider: AiTextProvider, apiKey: string): Record<string, string> {
    const config = PROVIDER_CONFIGS[provider];
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (provider === 'gemini') {
      // Gemini uses query parameter for API key
    } else {
      headers['Authorization'] = `Bearer ${apiKey}`;
    }

    if (provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://examiq.studio';
      headers['X-Title'] = 'ExamIQ Studio';
    }

    return headers;
  }

  /**
   * Set API key for a provider
   */
  async setApiKey(provider: AiTextProvider, apiKey: string): Promise<void> {
    const config = PROVIDER_CONFIGS[provider];
    this.apiKeys.set(provider, apiKey);
    this.createClient(provider, apiKey);
  }

  /**
   * Get API key for a provider
   */
  async getApiKey(provider: AiTextProvider): Promise<string | null> {
    if (this.apiKeys.has(provider)) {
      return this.apiKeys.get(provider)!;
    }
    return null;
  }

  /**
   * Check if provider is available (has API key)
   */
  async isProviderAvailable(provider: AiTextProvider): Promise<boolean> {
    const key = await this.getApiKey(provider);
    return !!key;
  }

  /**
   * Get default available provider
   */
  async getDefaultProvider(): Promise<AiTextProvider | null> {
    const providers: AiTextProvider[] = ['gemini', 'openai', 'openrouter', 'kimi', 'mimo', 'glm'];
    for (const provider of providers) {
      if (await this.isProviderAvailable(provider)) {
        return provider;
      }
    }
    return null;
  }

  /**
   * Get all available providers
   */
  async getAvailableProviders(): Promise<AiTextProvider[]> {
    const providers: AiTextProvider[] = ['gemini', 'openai', 'openrouter', 'kimi', 'mimo', 'glm'];
    const available: AiTextProvider[] = [];
    for (const provider of providers) {
      if (await this.isProviderAvailable(provider)) {
        available.push(provider);
      }
    }
    return available;
  }

  /**
   * Generate text using the specified provider
   */
  async generateText(request: AiTextRequest): Promise<AiTextResponse> {
    const provider = request.preferredProvider || await this.getDefaultProvider();
    if (!provider) {
      throw new Error('No AI text provider configured');
    }

    const config = PROVIDER_CONFIGS[provider];
    const apiKey = await this.getApiKey(provider);
    if (!apiKey) {
      throw new Error(`API key not found for ${config.name}`);
    }

    const model = request.modelOverride || config.defaultModel;
    const maxTokens = Math.min(request.maxTokens || 4096, 4096);
    const temperature = request.temperature ?? 0.7;

    if (provider === 'gemini') {
      return this.generateWithGemini(config, apiKey, model, request, maxTokens, temperature);
    }

    return this.generateWithOpenAICompatible(config, apiKey, model, request, maxTokens, temperature);
  }

  /**
   * Generate text with Google Gemini (uses different API format)
   */
  private async generateWithGemini(
    config: typeof PROVIDER_CONFIGS.gemini,
    apiKey: string,
    model: string,
    request: AiTextRequest,
    maxTokens: number,
    temperature: number
  ): Promise<AiTextResponse> {
    const url = `${config.baseURL}/${model}${config.endpointSuffix}?key=${apiKey}`;

    const body: Record<string, any> = {
      contents: [{
        parts: [{ text: request.prompt }]
      }],
      generationConfig: {
        maxOutputTokens: maxTokens,
        temperature: temperature,
      },
    };

    if (request.systemInstruction) {
      body.systemInstruction = {
        parts: [{ text: request.systemInstruction }]
      };
    }

    if (request.jsonMode) {
      body.generationConfig.responseMimeType = 'application/json';
    }

    try {
      const response = await axios.post(url, body, { timeout: 60000 });
      const data = response.data;

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        throw new Error('Gemini returned empty response');
      }

      const usage = data.usageMetadata;
      return {
        text: text.trim(),
        provider: 'gemini',
        model: model,
        promptTokens: usage?.promptTokenCount || 0,
        completionTokens: usage?.candidatesTokenCount || 0,
      };
    } catch (error: any) {
      if (error.response?.status === 429 || error.response?.status >= 500) {
        // Try fallback models
        const fallbackModels = config.models.filter(m => m !== model);
        for (const fallbackModel of fallbackModels) {
          try {
            return this.generateWithGemini(config, apiKey, fallbackModel, request, maxTokens, temperature);
          } catch {
            // Continue to next fallback
          }
        }
      }
      throw new Error(`Gemini API error: ${error.message}`);
    }
  }

  /**
   * Generate text with OpenAI-compatible APIs
   */
  private async generateWithOpenAICompatible(
    config: typeof PROVIDER_CONFIGS.openai,
    apiKey: string,
    model: string,
    request: AiTextRequest,
    maxTokens: number,
    temperature: number
  ): Promise<AiTextResponse> {
    const client = this.clients.get(request.preferredProvider || 'openai');
    if (!client) {
      throw new Error('Client not initialized');
    }

    const messages: Array<{ role: string; content: string }> = [];

    if (request.systemInstruction) {
      messages.push({ role: 'system', content: request.systemInstruction });
    }

    messages.push({ role: 'user', content: request.prompt });

    const body: Record<string, any> = {
      model,
      messages,
      max_tokens: maxTokens,
      temperature,
    };

    if (request.jsonMode) {
      body.response_format = { type: 'json_object' };
    }

    try {
      const response = await client.post(config.endpointSuffix || config.baseURL, body);
      const data = response.data;

      const choice = data.choices?.[0];
      const text = choice?.message?.content;
      if (!text) {
        throw new Error(`${config.name} returned empty response`);
      }

      const usage = data.usage;
      return {
        text: text.trim(),
        provider: config.name.toLowerCase().replace(/[()]/g, '').replace(/\s+/g, '_') as AiTextProvider,
        model,
        promptTokens: usage?.prompt_tokens || 0,
        completionTokens: usage?.completion_tokens || 0,
      };
    } catch (error: any) {
      // Handle temperature not supported error
      if (error.response?.status === 400 && error.response?.data?.error?.message?.includes('temperature')) {
        const bodyWithoutTemp = { ...body };
        delete bodyWithoutTemp.temperature;
        try {
          const response = await client.post(config.endpointSuffix || config.baseURL, bodyWithoutTemp);
          const data = response.data;
          const text = data.choices?.[0]?.message?.content;
          if (!text) throw new Error('Empty response after retry');
          return {
            text: text.trim(),
            provider: config.name.toLowerCase().replace(/[()]/g, '').replace(/\s+/g, '_') as AiTextProvider,
            model,
            promptTokens: data.usage?.prompt_tokens || 0,
            completionTokens: data.usage?.completion_tokens || 0,
          };
        } catch {
          // Fall through
        }
      }
      throw new Error(`${config.name} API error: ${error.message}`);
    }
  }

  /**
   * Get available models for a provider
   */
  getModels(provider: AiTextProvider): string[] {
    return PROVIDER_CONFIGS[provider]?.models || [];
  }

  /**
   * Get default model for a provider
   */
  getDefaultModel(provider: AiTextProvider): string {
    return PROVIDER_CONFIGS[provider]?.defaultModel || '';
  }

  /**
   * Validate an API key by making a test request
   */
  async validateApiKey(provider: AiTextProvider, apiKey: string): Promise<boolean> {
    try {
      const config = PROVIDER_CONFIGS[provider];
      if (provider === 'gemini') {
        const url = `${config.baseURL}/${config.defaultModel}:generateContent?key=${apiKey}`;
        await axios.post(url, {
          contents: [{ parts: [{ text: 'Say OK' }] }],
          generationConfig: { maxOutputTokens: 10 },
        }, { timeout: 10000 });
      } else {
        const client = axios.create({
          baseURL: config.baseURL,
          headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          timeout: 10000,
        });
        await client.post(config.baseURL, {
          model: config.defaultModel,
          messages: [{ role: 'user', content: 'Say OK' }],
          max_tokens: 10,
        });
      }
      return true;
    } catch {
      return false;
    }
  }
}

// Singleton instance
export const aiTextService = new AiTextService();

/**
 * Convenience function for simple text generation
 */
export async function generateTextSimple(
  aiTextService: AiTextService,
  prompt: string,
  options: {
    provider?: AiTextProvider;
    model?: string;
    maxTokens?: number;
    temperature?: number;
    jsonMode?: boolean;
  } = {}
): Promise<string> {
  const request: AiTextRequest = {
    prompt,
    preferredProvider: options.provider,
    modelOverride: options.model,
    maxTokens: options.maxTokens || 4096,
    temperature: options.temperature ?? 0.7,
    jsonMode: options.jsonMode || false,
  };
  const response = await aiTextService.generateText(request);
  return response.text;
}