package com.examiq.studio.core.model

enum class CredentialGroup {
    AI_TEXT,
    TTS,
    AI_IMAGE,
    AI_VIDEO,
    YOUTUBE,
    META_FACEBOOK,
    META_INSTAGRAM,
    ZERNIO,
    DELIVERY_WEBHOOK
}

enum class CredentialKey(
    val envName: String,
    val group: CredentialGroup,
    val displayName: String,
    val isSensitive: Boolean = true,
    val envAliases: List<String> = emptyList(),
) {
    // AI Text Providers (6)
    GEMINI_API_KEY("GEMINI_API_KEY", CredentialGroup.AI_TEXT, "Google Gemini API Key", true, listOf("GEMINI_API_KEYS")),
    OPENAI_API_KEY("OPENAI_API_KEY", CredentialGroup.AI_TEXT, "OpenAI API Key", true),
    OPENROUTER_API_KEY("OPENROUTER_API_KEY", CredentialGroup.AI_TEXT, "OpenRouter API Key", true),
    KIMI_API_KEY("MOONSHOT_API_KEY", CredentialGroup.AI_TEXT, "Kimi (Moonshot) API Key", true, listOf("KIMI_API_KEY")),
    MIMO_API_KEY("MIMO_API_KEY", CredentialGroup.AI_TEXT, "MiMo (Xiaomi) API Key", true),
    GLM_API_KEY("GLM_API_KEY", CredentialGroup.AI_TEXT, "GLM (Zhipu AI) API Key", true),

    // TTS Providers
    ELEVENLABS_API_KEY("ELEVENLABS_API_KEY", CredentialGroup.TTS, "ElevenLabs API Key", true, listOf("ELEVENLABS_API_KEYS")),
    ELEVENLABS_VOICE_ID("ELEVENLABS_VOICE_ID", CredentialGroup.TTS, "ElevenLabs Voice ID", false, listOf("ELEVENLABS_VOICE")),
    AZURE_SPEECH_KEY("AZURE_SPEECH_KEY", CredentialGroup.TTS, "Azure Speech Key", true),
    AZURE_SPEECH_REGION("AZURE_SPEECH_REGION", CredentialGroup.TTS, "Azure Speech Region", false),
    POLLINATIONS_API_KEY("POLLINATIONS_API_KEY", CredentialGroup.TTS, "Pollinations AI Key", true),
    FREETTS_API_KEY("FREETTS_API_KEY", CredentialGroup.TTS, "FreeTTS API Key", true),

    // AI Image & Video Providers
    HUGGINGFACE_API_KEY("HF_TOKEN", CredentialGroup.AI_IMAGE, "Hugging Face Token", true, listOf("HUGGINGFACE_API_KEY")),
    AI_HORDE_API_KEY("AI_HORDE_API_KEY", CredentialGroup.AI_IMAGE, "AI Horde API Key", true, listOf("AI_HORDE_SHARED_KEY")),
    REPLICATE_API_TOKEN("REPLICATE_API_TOKEN", CredentialGroup.AI_VIDEO, "Replicate (Seedance) Token", true, listOf("REPLICATE_API_KEY")),
    MINIMAX_API_KEY("MINIMAX_API_KEY", CredentialGroup.AI_VIDEO, "MiniMax H3 API Key", true),
    KLING_ACCESS_KEY("KLING_ACCESS_KEY", CredentialGroup.AI_VIDEO, "Kling Access Key", true),
    KLING_SECRET_KEY("KLING_SECRET_KEY", CredentialGroup.AI_VIDEO, "Kling Secret Key", true),
    DASHSCOPE_API_KEY("DASHSCOPE_API_KEY", CredentialGroup.AI_VIDEO, "Alibaba Wan (DashScope) Key", true),

    // YouTube OAuth & Data API
    YOUTUBE_OAUTH_CLIENT_ID("YOUTUBE_OAUTH_CLIENT_ID", CredentialGroup.YOUTUBE, "YouTube OAuth Client ID", false),
    YOUTUBE_OAUTH_CLIENT_SECRET("YOUTUBE_OAUTH_CLIENT_SECRET", CredentialGroup.YOUTUBE, "YouTube OAuth Client Secret", true),
    YOUTUBE_OAUTH_ACCESS_TOKEN("YOUTUBE_OAUTH_ACCESS_TOKEN", CredentialGroup.YOUTUBE, "YouTube OAuth Access Token", true),
    YOUTUBE_OAUTH_REFRESH_TOKEN("YOUTUBE_OAUTH_REFRESH_TOKEN", CredentialGroup.YOUTUBE, "YouTube OAuth Refresh Token", true),
    YOUTUBE_OAUTH_EXPIRY_MS("YOUTUBE_OAUTH_EXPIRY_MS", CredentialGroup.YOUTUBE, "YouTube Token Expiry (Epoch ms)", false),
    YOUTUBE_DATA_API_KEY("YOUTUBE_API_KEY", CredentialGroup.YOUTUBE, "YouTube Data API v3 Key", true, listOf("YOUTUBE_DATA_API_KEY")),

    // Meta Facebook Graph API
    META_FB_APP_ID("FB_APP_ID", CredentialGroup.META_FACEBOOK, "Meta Facebook App ID", false),
    META_FB_APP_SECRET("FB_APP_SECRET", CredentialGroup.META_FACEBOOK, "Meta Facebook App Secret", true),
    META_FB_PAGE_ID("FB_PAGE_ID", CredentialGroup.META_FACEBOOK, "Facebook Page ID", false),
    META_FB_PAGE_ACCESS_TOKEN("FB_PAGE_ACCESS_TOKEN", CredentialGroup.META_FACEBOOK, "Facebook Page Access Token", true),

    // Meta Instagram Graph API (Facebook Login for Business)
    META_IG_BUSINESS_ACCOUNT_ID("IG_BUSINESS_ACCOUNT_ID", CredentialGroup.META_INSTAGRAM, "Instagram Business Account ID", false, listOf("META_IG_BUSINESS_ACCOUNT_ID")),
    META_IG_USER_ACCESS_TOKEN("IG_USER_ACCESS_TOKEN", CredentialGroup.META_INSTAGRAM, "Instagram Business User Token", true, listOf("META_IG_USER_ACCESS_TOKEN")),

    // Zernio Proxy
    ZERNIO_API_KEY("ZERNIO_API_KEY", CredentialGroup.ZERNIO, "Zernio API Key", true),
    ZERNIO_FACEBOOK_ACCOUNT_ID("ZERNIO_FACEBOOK_ACCOUNT_ID", CredentialGroup.ZERNIO, "Zernio Facebook Account ID", false),
    ZERNIO_INSTAGRAM_ACCOUNT_ID("ZERNIO_INSTAGRAM_ACCOUNT_ID", CredentialGroup.ZERNIO, "Zernio Instagram Account ID", false),

    // Delivery & Webhooks
    TELEGRAM_BOT_TOKEN("TELEGRAM_BOT_TOKEN", CredentialGroup.DELIVERY_WEBHOOK, "Telegram Bot Token", true),
    TELEGRAM_CHAT_ID("TELEGRAM_CHAT_ID", CredentialGroup.DELIVERY_WEBHOOK, "Telegram Chat ID", false),
    NOTIFICATION_WEBHOOK_URL("NOTIFICATION_WEBHOOK_URL", CredentialGroup.DELIVERY_WEBHOOK, "Notification Webhook URL", true),
}

enum class ImportFormat {
    CREDENTIALS_JSON,
    TOKENS_JSON,
    GOOGLE_OAUTH_CLIENT_JSON,
    DOT_ENV,
    AUTO_DETECT
}

data class ImportReport(
    val formatDetected: ImportFormat,
    val importedKeys: Set<CredentialKey>,
    val skippedKeys: List<String> = emptyList(),
    val warnings: List<String> = emptyList()
)
