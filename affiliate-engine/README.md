# Meesho & E-Commerce Affiliate Reels Automation Engine

An autonomous pipeline that lets you create and publish high-converting Instagram & Facebook affiliate Reels from raw clips or Pinterest links via a **Telegram Bot**, with **ElevenLabs Hindi problem-solution voiceovers**, anti-deduplication filters, and direct **Zernio / n8n** publishing.

---

## 🌟 Key Features

1. **Telegram Bot Trigger:**
   * Send any raw MP4 clip directly in Telegram, OR
   * Send a Pinterest link (`https://pin.it/...` or `https://pinterest.com/pin/...`).
2. **Pinterest Auto-Downloader:** Automatically resolves Pinterest video pins and pulls the highest quality MP4 stream.
3. **Hindi Problem Hook Generator:**
   * Formulates a high-converting formula: **Problem (pain point) ➔ Solution (Meesho find under ₹599) ➔ CTA (Comment 'LINK')**.
   * Written in conversational Hinglish.
4. **ElevenLabs Voiceover:** Generates natural, energetic Hindi voiceovers.
5. **FFmpeg Anti-Deduplication Remixer:**
   * Scaled & cropped to 1080x1920 (9:16).
   * 1.03x playback speed shift + subtle color grade (bypasses Instagram duplicate hash detection).
   * Composite Top Brand/Hook Pill + Bottom CTA Banner.
   * Ducks background audio behind the voiceover.
6. **Publishing (Zernio or n8n / Make):**
   * Publishes directly to Instagram & Facebook Page via Zernio.
   * Or dispatches the video payload to your n8n / Make.com webhook.
   * Sends the live Instagram URL back to your Telegram chat!

---

## 📁 Directory Structure

```
affiliate-engine/
├── telegram-bot.js         # Telegram Bot runner (long-polling)
├── pinterest-downloader.js # Pinterest MP4 stream extractor & downloader
├── hindi-hook-generator.js # Problem-Solution Hindi script generator
├── elevenlabs-tts.js       # ElevenLabs Hindi voiceover generator
├── remixer.js              # FFmpeg 9:16 compositor & anti-dedup engine
├── agent.js                # CLI batch runner (preview & direct publish)
├── raw_clips/              # Downloaded / dropped raw videos
├── output/                 # Rendered 1080x1920 Instagram Reels
└── assets/                 # Generated audio & overlay badges
```

---

## ⚙️ Configuration (.env)

Add the following keys to your `.env` file:

```env
# Telegram Bot Token (Get from @BotFather)
TELEGRAM_BOT_TOKEN=your_telegram_bot_token

# ElevenLabs (For Hindi Voiceover)
ELEVENLABS_API_KEY=your_elevenlabs_api_key
ELEVENLABS_VOICE_ID=21m00Tcm4TlvDq8ikWAM   # Or any Indian/multilingual voice

# Zernio (For direct Instagram & Facebook publishing)
ZERNIO_API_KEY=your_zernio_api_key
ZERNIO_INSTAGRAM_ACCOUNT_ID=your_instagram_account_id
ZERNIO_FACEBOOK_ACCOUNT_ID=your_facebook_account_id

# (Optional) n8n / Make Webhook URL
# N8N_WEBHOOK_URL=https://your-n8n-instance.com/webhook/affiliate-reel
```

---

## 🚀 How to Run

### Method 1: Run the Telegram Bot (Recommended)
```powershell
node affiliate-engine/telegram-bot.js
```
Now open Telegram, open your bot, and:
* Send any video from your phone, OR
* Paste a Pinterest link.
The bot will do the rest and send you the published Instagram link!

### Method 2: Command Line Batch Runner
* **Preview render locally ($0 cost, no upload):**
  ```powershell
  node affiliate-engine/agent.js --preview
  ```
* **Render and Publish to Instagram via Zernio:**
  ```powershell
  node affiliate-engine/agent.js --publish
  ```
