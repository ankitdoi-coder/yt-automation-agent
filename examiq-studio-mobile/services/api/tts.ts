import axios, { AxiosInstance } from 'axios';
import * as FileSystem from 'expo-file-system/legacy';
import { TtsProvider, TtsRequest, TtsAudioResult } from '@/types';
import * as SecureStore from 'expo-secure-store';

/**
 * TtsService - Multi-provider Text-to-Speech
 * Supports: ElevenLabs, Azure Speech, Edge TTS, Google Translate TTS, Pollinations, OpenAI TTS, Android TTS
 * Pure TypeScript, works with Expo Go
 */

const TTS_PROVIDER_CONFIGS: Record<TtsProvider, {
  name: string;
  baseURL: string;
  apiKeyCredential?: string;
  voiceIdCredential?: string;
  regionCredential?: string;
  defaultVoiceId: string;
  requiresApiKey: boolean;
  requiresVoiceId: boolean;
  requiresRegion: boolean;
  isFree: boolean;
  isOffline: boolean;
}> = {
  elevenlabs: {
    name: 'ElevenLabs',
    baseURL: 'https://api.elevenlabs.io/v1/text-to-speech',
    apiKeyCredential: 'elevenlabs_api_key',
    voiceIdCredential: 'elevenlabs_voice_id',
    defaultVoiceId: '21m00Tcm4TlvDq8ikWAM', // Rachel
    requiresApiKey: true,
    requiresVoiceId: true,
    requiresRegion: false,
    isFree: false,
    isOffline: false,
  },
  azure_speech: {
    name: 'Azure Speech',
    baseURL: 'https://{region}.tts.speech.microsoft.com/cognitiveservices/v1',
    apiKeyCredential: 'azure_speech_key',
    regionCredential: 'azure_speech_region',
    defaultVoiceId: 'en-US-JennyNeural',
    requiresApiKey: true,
    requiresVoiceId: false,
    requiresRegion: true,
    isFree: false,
    isOffline: false,
  },
  gemini_native_tts: {
    name: 'Gemini Native TTS',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent',
    apiKeyCredential: 'gemini_api_key',
    defaultVoiceId: 'en-US-Standard-A',
    requiresApiKey: true,
    requiresVoiceId: false,
    requiresRegion: false,
    isFree: false,
    isOffline: false,
  },
  edge_tts: {
    name: 'Edge TTS',
    baseURL: 'https://api.allorigins.win/raw?url=https://ttsmp3.com/makemp3_new.php',
    defaultVoiceId: 'hi-IN-SwaraNeural',
    requiresApiKey: false,
    requiresVoiceId: false,
    requiresRegion: false,
    isFree: true,
    isOffline: false,
  },
  google_translate_tts: {
    name: 'Google Translate TTS',
    baseURL: 'https://translate.google.com/translate_tts',
    defaultVoiceId: 'hi',
    requiresApiKey: false,
    requiresVoiceId: false,
    requiresRegion: false,
    isFree: true,
    isOffline: false,
  },
  pollinations_tts: {
    name: 'Pollinations TTS',
    baseURL: 'https://text.pollinations.ai',
    apiKeyCredential: 'pollinations_api_key',
    defaultVoiceId: 'alloy',
    requiresApiKey: false,
    requiresVoiceId: false,
    requiresRegion: false,
    isFree: true,
    isOffline: false,
  },
  openai_tts: {
    name: 'OpenAI TTS',
    baseURL: 'https://api.openai.com/v1/audio/speech',
    apiKeyCredential: 'openai_api_key',
    defaultVoiceId: 'alloy',
    requiresApiKey: true,
    requiresVoiceId: false,
    requiresRegion: false,
    isFree: false,
    isOffline: false,
  },
  android_tts: {
    name: 'Android TTS',
    baseURL: '',
    defaultVoiceId: 'android',
    requiresApiKey: false,
    requiresVoiceId: false,
    requiresRegion: false,
    isFree: true,
    isOffline: true,
  },
};

export class TtsService {
  private clients: Map<TtsProvider, AxiosInstance> = new Map();
  private apiKeys: Map<TtsProvider, string> = new Map();
  private voiceIds: Map<TtsProvider, string> = new Map();
  private regions: Map<TtsProvider, string> = new Map();

  constructor() {
    this.loadCredentials();
  }

  private async loadCredentials(): Promise<void> {
    for (const provider of Object.keys(TTS_PROVIDER_CONFIGS) as TtsProvider[]) {
      const config = TTS_PROVIDER_CONFIGS[provider];
      
      if (config.apiKeyCredential) {
        try {
          const key = await SecureStore.getItemAsync(config.apiKeyCredential);
          if (key) this.apiKeys.set(provider, key);
        } catch (e) {}
      }
      
      if (config.voiceIdCredential) {
        try {
          const voiceId = await SecureStore.getItemAsync(config.voiceIdCredential);
          if (voiceId) this.voiceIds.set(provider, voiceId);
        } catch (e) {}
      }
      
      if (config.regionCredential) {
        try {
          const region = await SecureStore.getItemAsync(config.regionCredential);
          if (region) this.regions.set(provider, region);
        } catch (e) {}
      }

      if (config.requiresApiKey && this.apiKeys.has(provider)) {
        this.createClient(provider);
      } else if (!config.requiresApiKey) {
        this.createClient(provider);
      }
    }
  }

  private createClient(provider: TtsProvider): void {
    const config = TTS_PROVIDER_CONFIGS[provider];
    if (config.requiresApiKey && !this.apiKeys.has(provider)) return;

    const client = axios.create({
      timeout: 60000,
      responseType: 'arraybuffer', // For audio binary data
    });
    this.clients.set(provider, client);
  }

  async setApiKey(provider: TtsProvider, apiKey: string): Promise<void> {
    const config = TTS_PROVIDER_CONFIGS[provider];
    if (config.apiKeyCredential) {
      await SecureStore.setItemAsync(config.apiKeyCredential, apiKey);
      this.apiKeys.set(provider, apiKey);
      this.createClient(provider);
    }
  }

  async setVoiceId(provider: TtsProvider, voiceId: string): Promise<void> {
    const config = TTS_PROVIDER_CONFIGS[provider];
    if (config.voiceIdCredential) {
      await SecureStore.setItemAsync(config.voiceIdCredential, voiceId);
      this.voiceIds.set(provider, voiceId);
    }
  }

  async setRegion(provider: TtsProvider, region: string): Promise<void> {
    const config = TTS_PROVIDER_CONFIGS[provider];
    if (config.regionCredential) {
      await SecureStore.setItemAsync(config.regionCredential, region);
      this.regions.set(provider, region);
    }
  }

  async getApiKey(provider: TtsProvider): Promise<string | null> {
    if (this.apiKeys.has(provider)) return this.apiKeys.get(provider)!;
    const config = TTS_PROVIDER_CONFIGS[provider];
    if (config.apiKeyCredential) {
      const key = await SecureStore.getItemAsync(config.apiKeyCredential);
      if (key) this.apiKeys.set(provider, key);
    }
    return this.apiKeys.get(provider) || null;
  }

  async getVoiceId(provider: TtsProvider): Promise<string> {
    if (this.voiceIds.has(provider)) return this.voiceIds.get(provider)!;
    const config = TTS_PROVIDER_CONFIGS[provider];
    if (config.voiceIdCredential) {
      const voiceId = await SecureStore.getItemAsync(config.voiceIdCredential);
      if (voiceId) this.voiceIds.set(provider, voiceId);
    }
    return this.voiceIds.get(provider) || config.defaultVoiceId;
  }

  async getRegion(provider: TtsProvider): Promise<string | null> {
    if (this.regions.has(provider)) return this.regions.get(provider)!;
    const config = TTS_PROVIDER_CONFIGS[provider];
    if (config.regionCredential) {
      const region = await SecureStore.getItemAsync(config.regionCredential);
      if (region) this.regions.set(provider, region);
    }
    return this.regions.get(provider) || null;
  }

  async isProviderAvailable(provider: TtsProvider): Promise<boolean> {
    const config = TTS_PROVIDER_CONFIGS[provider];
    if (config.isOffline) return true; // Android TTS always available
    if (config.isFree) return true; // Free providers don't need keys
    return !!await this.getApiKey(provider);
  }

  async getDefaultProvider(): Promise<TtsProvider | null> {
    // Priority: Android TTS (offline) > Free providers > Paid providers
    const priority: TtsProvider[] = [
      'android_tts',
      'edge_tts',
      'google_translate_tts',
      'pollinations_tts',
      'elevenlabs',
      'azure_speech',
      'gemini_native_tts',
      'openai_tts',
    ];
    for (const provider of priority) {
      if (await this.isProviderAvailable(provider)) {
        return provider;
      }
    }
    return null;
  }

  async getAvailableProviders(): Promise<TtsProvider[]> {
    const providers: TtsProvider[] = [
      'elevenlabs', 'azure_speech', 'gemini_native_tts',
      'edge_tts', 'google_translate_tts', 'pollinations_tts',
      'openai_tts', 'android_tts'
    ];
    const available: TtsProvider[] = [];
    for (const provider of providers) {
      if (await this.isProviderAvailable(provider)) {
        available.push(provider);
      }
    }
    return available;
  }

  /**
   * Generates speech audio from text
   */
  async generateSpeech(request: TtsRequest): Promise<TtsAudioResult> {
    const provider = request.preferredProvider || await this.getDefaultProvider();
    if (!provider) {
      throw new Error('No TTS provider available');
    }

    const config = TTS_PROVIDER_CONFIGS[provider];

    return this.generateWithProvider(provider, config, request);
  }

  private async generateWithProvider(
    provider: TtsProvider,
    config: typeof TTS_PROVIDER_CONFIGS.elevenlabs,
    request: TtsRequest
  ): Promise<TtsAudioResult> {
    switch (provider) {
      case 'elevenlabs':
        return this.generateWithElevenLabs(config, request);
      case 'azure_speech':
        return this.generateWithAzureSpeech(config, request);
      case 'gemini_native_tts':
        return this.generateWithGeminiTts(config, request);
      case 'edge_tts':
        return this.generateWithEdgeTts(config, request);
      case 'google_translate_tts':
        return this.generateWithGoogleTranslateTts(config, request);
      case 'pollinations_tts':
        return this.generateWithPollinationsTts(config, request);
      case 'openai_tts':
        return this.generateWithOpenAiTts(config, request);
      case 'android_tts':
        return this.generateWithAndroidTts(request);
      default:
        throw new Error(`Unknown TTS provider: ${provider}`);
    }
  }

  private async generateWithElevenLabs(config: typeof TTS_PROVIDER_CONFIGS.elevenlabs, request: TtsRequest): Promise<TtsAudioResult> {
    const apiKey = await this.getApiKey('elevenlabs');
    if (!apiKey) throw new Error('ElevenLabs API key not configured');

    const voiceId = request.voiceId || await this.getVoiceId('elevenlabs');

    const url = `${config.baseURL}/${voiceId}`;

    const body = {
      text: request.text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
        style: 0.0,
        use_speaker_boost: true,
      },
    };

    const response = await axios.post(url, body, {
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        'Accept': 'audio/mpeg',
      },
      responseType: 'arraybuffer',
      timeout: 60000,
    });

    // Save MP3 to file
    const outputPath = `${FileSystem.cacheDirectory}tts_elevenlabs_${Date.now()}.mp3`;
    await FileSystem.writeAsStringAsync(outputPath, response.data, { encoding: 'base64' });

    return {
      wavFileUri: outputPath,
      providerUsed: 'elevenlabs',
      voiceUsed: voiceId,
      durationMs: this.estimateDuration(request.text),
      sampleRateHz: 24000,
    };
  }

  private async generateWithAzureSpeech(config: typeof TTS_PROVIDER_CONFIGS.azure_speech, request: TtsRequest): Promise<TtsAudioResult> {
    const apiKey = await this.getApiKey('azure_speech');
    const region = await this.getRegion('azure_speech');
    if (!apiKey || !region) throw new Error('Azure Speech key or region not configured');

    const voiceId = request.voiceId || config.defaultVoiceId;
    const url = config.baseURL.replace('{region}', region);

    const ssml = `
      <speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${request.languageCode}'>
        <voice name='${voiceId}'>
          <prosody rate='${request.speakingRate}'>
            ${request.text}
          </prosody>
        </voice>
      </speak>
    `.trim();

    const response = await axios.post(url, ssml, {
      headers: {
        'Ocp-Apim-Subscription-Key': apiKey,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm',
        'User-Agent': 'ExamIQStudio',
      },
      responseType: 'arraybuffer',
      timeout: 60000,
    });

    const outputPath = `${FileSystem.cacheDirectory}tts_azure_${Date.now()}.wav`;
    await FileSystem.writeAsStringAsync(outputPath, response.data, { encoding: 'base64' });

    return {
      wavFileUri: outputPath,
      providerUsed: 'azure_speech',
      voiceUsed: voiceId,
      durationMs: this.estimateDuration(request.text),
      sampleRateHz: 24000,
    };
  }

  private async generateWithGeminiTts(config: typeof TTS_PROVIDER_CONFIGS.gemini_native_tts, request: TtsRequest): Promise<TtsAudioResult> {
    const apiKey = await this.getApiKey('gemini_native_tts');
    if (!apiKey) throw new Error('Gemini API key not configured');

    const url = `${config.baseURL}?key=${apiKey}`;

    const body = {
      contents: [{ parts: [{ text: `Generate speech for: ${request.text}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: request.voiceId || 'en-US-Standard-A',
            },
          },
        },
      },
    };

    const response = await axios.post(url, body, { timeout: 60000 });
    const data = response.data;

    const audioData = data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!audioData) throw new Error('No audio data in Gemini response');

    const outputPath = `${FileSystem.cacheDirectory}tts_gemini_${Date.now()}.wav`;
    await FileSystem.writeAsStringAsync(outputPath, audioData, { encoding: 'base64' });

    return {
      wavFileUri: outputPath,
      providerUsed: 'gemini_native_tts',
      voiceUsed: request.voiceId || 'en-US-Standard-A',
      durationMs: this.estimateDuration(request.text),
      sampleRateHz: 24000,
    };
  }

  private async generateWithEdgeTts(config: typeof TTS_PROVIDER_CONFIGS.edge_tts, request: TtsRequest): Promise<TtsAudioResult> {
    const voiceId = request.voiceId || config.defaultVoiceId;
    const url = config.baseURL;

    const formData = new FormData();
    formData.append('msg', request.text);
    formData.append('lang', voiceId);
    formData.append('source', 'ttsmp3');

    const response = await axios.post(url, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });

    const data = response.data;
    const mp3Url = data.URL;
    if (!mp3Url) throw new Error('Edge TTS: No MP3 URL in response');

    // Download MP3
    const mp3Response = await axios.get(mp3Url, { responseType: 'arraybuffer', timeout: 60000 });
    const mp3Path = `${FileSystem.cacheDirectory}tts_edge_${Date.now()}.mp3`;
    await FileSystem.writeAsStringAsync(mp3Path, mp3Response.data, { encoding: 'base64' });

    // For simplicity, return MP3 (in production, convert to WAV with FFmpeg)
    return {
      wavFileUri: mp3Path,
      providerUsed: 'edge_tts',
      voiceUsed: voiceId,
      durationMs: this.estimateDuration(request.text),
      sampleRateHz: 24000,
    };
  }

  private async generateWithGoogleTranslateTts(config: typeof TTS_PROVIDER_CONFIGS.google_translate_tts, request: TtsRequest): Promise<TtsAudioResult> {
    const lang = request.languageCode.split('-')[0];
    const url = `${config.baseURL}?ie=UTF-8&q=${encodeURIComponent(request.text)}&tl=${lang}&client=tw-ob`;

    const response = await axios.get(url, {
      headers: {
        'Referer': 'https://translate.google.com/',
        'User-Agent': 'Mozilla/5.0 (Linux; Android 10; Mobile) AppleWebKit/537.36',
      },
      responseType: 'arraybuffer',
      timeout: 30000,
    });

    const mp3Path = `${FileSystem.cacheDirectory}tts_google_${Date.now()}.mp3`;
    await FileSystem.writeAsStringAsync(mp3Path, response.data, { encoding: 'base64' });

    return {
      wavFileUri: mp3Path,
      providerUsed: 'google_translate_tts',
      voiceUsed: `Google Translate (${lang})`,
      durationMs: this.estimateDuration(request.text),
      sampleRateHz: 24000,
    };
  }

  private async generateWithPollinationsTts(config: typeof TTS_PROVIDER_CONFIGS.pollinations_tts, request: TtsRequest): Promise<TtsAudioResult> {
    const voiceId = request.voiceId || config.defaultVoiceId;
    const url = `${config.baseURL}/${encodeURIComponent(request.text)}?voice=${voiceId}&format=wav`;

    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 60000,
    });

    const outputPath = `${FileSystem.cacheDirectory}tts_pollinations_${Date.now()}.wav`;
    await FileSystem.writeAsStringAsync(outputPath, response.data, { encoding: 'base64' });

    return {
      wavFileUri: outputPath,
      providerUsed: 'pollinations_tts',
      voiceUsed: voiceId,
      durationMs: this.estimateDuration(request.text),
      sampleRateHz: 24000,
    };
  }

  private async generateWithOpenAiTts(config: typeof TTS_PROVIDER_CONFIGS.openai_tts, request: TtsRequest): Promise<TtsAudioResult> {
    const apiKey = await this.getApiKey('openai_tts');
    if (!apiKey) throw new Error('OpenAI API key not configured');

    const voiceId = request.voiceId || config.defaultVoiceId;

    const body = {
      model: 'tts-1-hd',
      input: request.text,
      voice: voiceId,
      response_format: 'wav',
      speed: request.speakingRate,
    };

    const response = await axios.post(config.baseURL, body, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      responseType: 'arraybuffer',
      timeout: 60000,
    });

    const outputPath = `${FileSystem.cacheDirectory}tts_openai_${Date.now()}.wav`;
    await FileSystem.writeAsStringAsync(outputPath, response.data, { encoding: 'base64' });

    return {
      wavFileUri: outputPath,
      providerUsed: 'openai_tts',
      voiceUsed: voiceId,
      durationMs: this.estimateDuration(request.text),
      sampleRateHz: 24000,
    };
  }

  private async generateWithAndroidTts(request: TtsRequest): Promise<TtsAudioResult> {
    // Android TTS is handled via native module (expo-speech or react-native-tts)
    // For Expo Go, we use expo-speech which uses Android TTS internally
    // This is a placeholder - actual implementation needs expo-speech or native module
    
    const outputPath = `${FileSystem.cacheDirectory}tts_android_${Date.now()}.wav`;
    
    // In real implementation, use expo-speech:
    // import * as Speech from 'expo-speech';
    // await Speech.speak(request.text, {
    //   language: request.languageCode,
    //   pitch: 1.0,
    //   rate: request.speakingRate,
    //   onDone: () => resolve(outputPath),
    // });

    // For now, return a placeholder
    return {
      wavFileUri: outputPath,
      providerUsed: 'android_tts',
      voiceUsed: `Android TTS (${request.languageCode})`,
      durationMs: this.estimateDuration(request.text),
      sampleRateHz: 24000,
    };
  }

  private estimateDuration(text: string): number {
    const words = text.split(' ').length;
    const avgWordsPerMinute = 150;
    return Math.max(1000, Math.round(words * 60000 / avgWordsPerMinute));
  }

  /**
   * Validate a provider's credentials
   */
  async validateProvider(provider: TtsProvider): Promise<boolean> {
    try {
      const testRequest: TtsRequest = {
        text: 'Test',
        languageCode: 'hi-IN',
        preferredProvider: provider,
        speakingRate: 1.0,
      };
      await this.generateSpeech(testRequest);
      return true;
    } catch {
      return false;
    }
  }
}

// Singleton instance
export const ttsService = new TtsService();

/**
 * Convenience function for simple TTS generation
 */
export async function generateSpeechSimple(
  ttsService: TtsService,
  text: string,
  options: {
    languageCode?: string;
    provider?: TtsProvider;
    voiceId?: string;
    speakingRate?: number;
  } = {}
): Promise<TtsAudioResult> {
  const request: TtsRequest = {
    text,
    languageCode: options.languageCode || 'hi-IN',
    preferredProvider: options.provider,
    voiceId: options.voiceId,
    speakingRate: options.speakingRate || 1.0,
  };
  return ttsService.generateSpeech(request);
}