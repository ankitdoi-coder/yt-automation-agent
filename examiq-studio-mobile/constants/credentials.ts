import { CredentialGroup, CredentialKey } from '@/types';

/**
 * All credential keys organized by group
 * Ported from Kotlin CredentialModels.kt
 */

export const CREDENTIAL_KEYS_BY_GROUP: Record<CredentialGroup, CredentialKey[]> = {
  ai_text: [
    { envName: 'GEMINI_API_KEY', group: 'ai_text', displayName: 'Google Gemini API Key', isSensitive: true, envAliases: ['GEMINI_API_KEYS'] },
    { envName: 'OPENAI_API_KEY', group: 'ai_text', displayName: 'OpenAI API Key', isSensitive: true },
    { envName: 'OPENROUTER_API_KEY', group: 'ai_text', displayName: 'OpenRouter API Key', isSensitive: true },
    { envName: 'MOONSHOT_API_KEY', group: 'ai_text', displayName: 'Kimi (Moonshot) API Key', isSensitive: true, envAliases: ['KIMI_API_KEY'] },
    { envName: 'MIMO_API_KEY', group: 'ai_text', displayName: 'MiMo (Xiaomi) API Key', isSensitive: true },
    { envName: 'GLM_API_KEY', group: 'ai_text', displayName: 'GLM (Zhipu AI) API Key', isSensitive: true },
  ],
  tts: [
    { envName: 'ELEVENLABS_API_KEY', group: 'tts', displayName: 'ElevenLabs API Key', isSensitive: true, envAliases: ['ELEVENLABS_API_KEYS'] },
    { envName: 'ELEVENLABS_VOICE_ID', group: 'tts', displayName: 'ElevenLabs Voice ID', isSensitive: false, envAliases: ['ELEVENLABS_VOICE'] },
    { envName: 'AZURE_SPEECH_KEY', group: 'tts', displayName: 'Azure Speech Key', isSensitive: true },
    { envName: 'AZURE_SPEECH_REGION', group: 'tts', displayName: 'Azure Speech Region', isSensitive: false },
    { envName: 'POLLINATIONS_API_KEY', group: 'tts', displayName: 'Pollinations AI Key', isSensitive: true },
    { envName: 'FREETTS_API_KEY', group: 'tts', displayName: 'FreeTTS API Key', isSensitive: true },
  ],
  ai_image: [
    { envName: 'HF_TOKEN', group: 'ai_image', displayName: 'Hugging Face Token', isSensitive: true, envAliases: ['HUGGINGFACE_API_KEY'] },
    { envName: 'AI_HORDE_API_KEY', group: 'ai_image', displayName: 'AI Horde API Key', isSensitive: true, envAliases: ['AI_HORDE_SHARED_KEY'] },
  ],
  ai_video: [
    { envName: 'REPLICATE_API_TOKEN', group: 'ai_video', displayName: 'Replicate (Seedance) Token', isSensitive: true, envAliases: ['REPLICATE_API_KEY'] },
    { envName: 'MINIMAX_API_KEY', group: 'ai_video', displayName: 'MiniMax H3 API Key', isSensitive: true },
    { envName: 'KLING_ACCESS_KEY', group: 'ai_video', displayName: 'Kling Access Key', isSensitive: true },
    { envName: 'KLING_SECRET_KEY', group: 'ai_video', displayName: 'Kling Secret Key', isSensitive: true },
    { envName: 'DASHSCOPE_API_KEY', group: 'ai_video', displayName: 'Alibaba Wan (DashScope) Key', isSensitive: true },
  ],
  youtube: [
    { envName: 'YOUTUBE_OAUTH_CLIENT_ID', group: 'youtube', displayName: 'YouTube OAuth Client ID', isSensitive: false },
    { envName: 'YOUTUBE_OAUTH_CLIENT_SECRET', group: 'youtube', displayName: 'YouTube OAuth Client Secret', isSensitive: true },
    { envName: 'YOUTUBE_OAUTH_ACCESS_TOKEN', group: 'youtube', displayName: 'YouTube OAuth Access Token', isSensitive: true },
    { envName: 'YOUTUBE_OAUTH_REFRESH_TOKEN', group: 'youtube', displayName: 'YouTube OAuth Refresh Token', isSensitive: true },
    { envName: 'YOUTUBE_OAUTH_EXPIRY_MS', group: 'youtube', displayName: 'YouTube Token Expiry (Epoch ms)', isSensitive: false },
    { envName: 'YOUTUBE_DATA_API_KEY', group: 'youtube', displayName: 'YouTube Data API v3 Key', isSensitive: true, envAliases: ['YOUTUBE_API_KEY'] },
  ],
  meta_facebook: [
    { envName: 'FB_APP_ID', group: 'meta_facebook', displayName: 'Meta Facebook App ID', isSensitive: false },
    { envName: 'FB_APP_SECRET', group: 'meta_facebook', displayName: 'Meta Facebook App Secret', isSensitive: true },
    { envName: 'FB_PAGE_ID', group: 'meta_facebook', displayName: 'Facebook Page ID', isSensitive: false },
    { envName: 'FB_PAGE_ACCESS_TOKEN', group: 'meta_facebook', displayName: 'Facebook Page Access Token', isSensitive: true },
  ],
  meta_instagram: [
    { envName: 'IG_BUSINESS_ACCOUNT_ID', group: 'meta_instagram', displayName: 'Instagram Business Account ID', isSensitive: false, envAliases: ['META_IG_BUSINESS_ACCOUNT_ID'] },
    { envName: 'IG_USER_ACCESS_TOKEN', group: 'meta_instagram', displayName: 'Instagram Business User Token', isSensitive: true, envAliases: ['META_IG_USER_ACCESS_TOKEN'] },
  ],
  zernio: [
    { envName: 'ZERNIO_API_KEY', group: 'zernio', displayName: 'Zernio API Key', isSensitive: true },
    { envName: 'ZERNIO_FACEBOOK_ACCOUNT_ID', group: 'zernio', displayName: 'Zernio Facebook Account ID', isSensitive: false },
    { envName: 'ZERNIO_INSTAGRAM_ACCOUNT_ID', group: 'zernio', displayName: 'Zernio Instagram Account ID', isSensitive: false },
  ],
  delivery_webhook: [
    { envName: 'TELEGRAM_BOT_TOKEN', group: 'delivery_webhook', displayName: 'Telegram Bot Token', isSensitive: true },
    { envName: 'TELEGRAM_CHAT_ID', group: 'delivery_webhook', displayName: 'Telegram Chat ID', isSensitive: false },
    { envName: 'NOTIFICATION_WEBHOOK_URL', group: 'delivery_webhook', displayName: 'Notification Webhook URL', isSensitive: true },
  ],
};

/**
 * All credential keys as a flat array
 */
export const ALL_CREDENTIAL_KEYS: CredentialKey[] = Object.values(CREDENTIAL_KEYS_BY_GROUP).flat();

/**
 * Get credential key by env name
 */
export function getCredentialKeyByEnvName(envName: string): CredentialKey | undefined {
  return ALL_CREDENTIAL_KEYS.find(k => k.envName === envName || k.envAliases?.includes(envName));
}

/**
 * Get group for a credential key
 */
export function getCredentialGroup(key: CredentialKey): CredentialGroup {
  return key.group;
}