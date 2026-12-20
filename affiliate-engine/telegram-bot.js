/**
 * Telegram Bot for Automated Affiliate Reel Generation & Publishing
 * 
 * Flow:
 * 1. You send an MP4 video or a Pinterest link to your Telegram Bot.
 * 2. Bot analyzes the video and generates a high-converting Hindi problem hook.
 * 3. ElevenLabs generates the Hindi voiceover.
 * 4. FFmpeg remixes 9:16 video with badges and mixed audio.
 * 5. Pushes to Instagram via Zernio or sends to an n8n webhook!
 * 6. Replies back on Telegram with the live Reel link!
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const { PinterestDownloader } = require('./pinterest-downloader');
const { HindiHookGenerator } = require('./hindi-hook-generator');
const { VoiceOverEngine } = require('./elevenlabs-tts');
const { ReelRemixer } = require('./remixer');
const ZernioUploader = require('../facebook/zernio-uploader');

class TelegramAffiliateBot {
  constructor() {
    this.token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
    this.apiBase = String(process.env.TELEGRAM_API_BASE_URL || 'https://api.telegram.org').replace(/\/+$/, '');
    this.n8nWebhookUrl = String(process.env.N8N_WEBHOOK_URL || '').trim();
    this.lastUpdateId = 0;
    this.isRunning = false;

    this.rawClipsDir = path.join(__dirname, 'raw_clips');
    this.hookGen = new HindiHookGenerator();
    this.ttsEngine = new VoiceOverEngine();
    this.remixer = new ReelRemixer();
  }

  async sendMessage(chatId, text, extra = {}) {
    try {
      await axios.post(`${this.apiBase}/bot${this.token}/sendMessage`, {
        chat_id: chatId,
        text: text,
        parse_mode: 'Markdown',
        ...extra
      }, { timeout: 15000 });
    } catch (e) {
      console.error('Failed to send Telegram message:', e.response?.data || e.message);
    }
  }

  async sendVideoPreview(chatId, videoPath, caption = '') {
    try {
      const FormData = require('form-data');
      const form = new FormData();
      form.append('chat_id', chatId);
      form.append('video', fs.createReadStream(videoPath));
      if (caption) form.append('caption', caption);

      await axios.post(`${this.apiBase}/bot${this.token}/sendVideo`, form, {
        headers: form.getHeaders(),
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        timeout: 60000
      });
      console.log('✅ Video preview sent back to Telegram chat!');
    } catch (e) {
      console.error('Failed to send video preview to Telegram:', e.response?.data || e.message);
    }
  }

  async downloadTelegramFile(fileId, targetPath) {
    const fileRes = await axios.get(`${this.apiBase}/bot${this.token}/getFile?file_id=${fileId}`, { timeout: 15000 });
    const filePath = fileRes.data?.result?.file_path;
    if (!filePath) throw new Error('Could not retrieve file path from Telegram');

    const downloadUrl = `${this.apiBase}/file/bot${this.token}/${filePath}`;
    const writer = fs.createWriteStream(targetPath);
    const response = await axios({
      method: 'GET',
      url: downloadUrl,
      responseType: 'stream',
      timeout: 30000
    });

    response.data.pipe(writer);
    return new Promise((resolve, reject) => {
      writer.on('finish', () => resolve(targetPath));
      writer.on('error', reject);
    });
  }

  async processIncomingVideo({ chatId, videoPath, userNote = '' }) {
    await this.sendMessage(chatId, `⏳ *Video received!* Analyzing product & creating Hindi problem-solution hook...`);

    // 1. Generate Hindi Hook Script
    const scriptData = await this.hookGen.generateScript({ userPrompt: userNote });
    console.log('📝 Script:', scriptData.fullScript);
    await this.sendMessage(chatId, `🎙️ *Hindi Hook Script:*\n"${scriptData.fullScript}"\n\n_Generating voiceover & rendering Reel..._`);

    // 2. Generate Voiceover
    const voice = await this.ttsEngine.generateVoiceover(scriptData.fullScript);

    // 3. Remix Video with FFmpeg
    const remixed = await this.remixer.remixClip(videoPath, {
      hookText: scriptData.badgeHook,
      ctaText: scriptData.badgeCta,
      voiceoverPath: voice.outputPath,
      productCode: `s-${Math.floor(10000000 + Math.random() * 90000000)}`,
      price: '₹499'
    });

    // Send the rendered video back to user in Telegram chat for review
    await this.sendMessage(chatId, `🎬 *Rendering complete!* Sending the preview video below for your review:`);
    await this.sendVideoPreview(chatId, remixed.outputPath, `✨ *Preview of Remixed Reel*\nHook: ${scriptData.badgeHook}\n\n${remixed.caption}`);

    // 4. Check for n8n / Make Webhook
    if (this.n8nWebhookUrl) {
      try {
        console.log('📡 Triggering n8n webhook...');
        await axios.post(this.n8nWebhookUrl, {
          videoPath: remixed.outputPath,
          caption: remixed.caption,
          firstComment: remixed.firstComment,
          hook: scriptData.badgeHook
        });
        await this.sendMessage(chatId, `✅ *Dispatched to n8n Webhook!*\nYour n8n automation is now handling the distribution.`);
        return;
      } catch (n8nErr) {
        console.warn('⚠️ n8n webhook failed, proceeding with direct Zernio upload:', n8nErr.message);
      }
    }

    // 5. Upload via Zernio (Instagram & Facebook)
    if (process.env.ZERNIO_API_KEY && !process.env.ZERNIO_API_KEY.includes('your-')) {
      await this.sendMessage(chatId, `🚀 *Publishing to Instagram via Zernio...*`);
      try {
        const uploader = new ZernioUploader({
          apiKey: process.env.ZERNIO_API_KEY,
          accountId: process.env.ZERNIO_FACEBOOK_ACCOUNT_ID,
          instagramAccountId: process.env.ZERNIO_INSTAGRAM_ACCOUNT_ID
        });

        const res = await uploader.uploadAndPublish({
          videoPath: remixed.outputPath,
          caption: remixed.caption,
          firstComment: remixed.firstComment,
          targetPlatform: 'instagram'
        });

        await this.sendMessage(chatId, `🎉 *Reel is LIVE on Instagram!*\n\n🔗 *URL:* ${res.url || 'Check Instagram App'}\n\n💬 *First Comment:* "${remixed.firstComment}"`);
      } catch (uploadErr) {
        await this.sendMessage(chatId, `⚠️ *Zernio Upload Failed:* ${uploadErr.message}\nVideo is saved locally on server.`);
      }
    }
  }

  async startPolling() {
    if (!this.token || this.token.includes('your-')) {
      console.error('❌ TELEGRAM_BOT_TOKEN is missing in .env!');
      console.log('👉 Create a bot via @BotFather on Telegram, copy the token, and add: TELEGRAM_BOT_TOKEN=... in your .env');
      return;
    }

    this.isRunning = true;
    console.log('====================================================');
    console.log('🤖 TELEGRAM AFFILIATE REELS BOT IS RUNNING');
    console.log('   Send an MP4 video or a Pinterest link to your bot!');
    console.log('====================================================\n');

    while (this.isRunning) {
      try {
        const res = await axios.get(`https://api.telegram.org/bot${this.token}/getUpdates`, {
          params: { offset: this.lastUpdateId + 1, timeout: 20 }
        });

        const updates = res.data?.result || [];
        for (const update of updates) {
          this.lastUpdateId = update.update_id;
          const msg = update.message;
          if (!msg) continue;

          const chatId = msg.chat?.id;
          const text = msg.text || msg.caption || '';

          // Case 1: Video or document file sent
          if (msg.video || (msg.document && msg.document.mime_type?.startsWith('video/'))) {
            const fileId = msg.video ? msg.video.file_id : msg.document.file_id;
            const targetPath = path.join(this.rawClipsDir, `tg_${Date.now()}.mp4`);
            await this.sendMessage(chatId, '📥 *Downloading video from Telegram...*');
            await this.downloadTelegramFile(fileId, targetPath);
            await this.processIncomingVideo({ chatId, videoPath: targetPath, userNote: text });
          }
          // Case 2: Pinterest or Web Link sent
          else if (text.includes('pinterest.com') || text.includes('pin.it')) {
            const pinUrlMatch = text.match(/(https?:\/\/[^\s]+)/);
            if (pinUrlMatch) {
              await this.sendMessage(chatId, '🔍 *Pinterest link detected!* Extracting MP4 video...');
              try {
                const { outputPath } = await PinterestDownloader.downloadPinVideo(pinUrlMatch[0], this.rawClipsDir);
                await this.processIncomingVideo({ chatId, videoPath: outputPath, userNote: text });
              } catch (pinErr) {
                await this.sendMessage(chatId, `❌ Could not download Pinterest video: ${pinErr.message}`);
              }
            }
          }
          // Case 3: Start or Help command
          else if (text.startsWith('/start') || text.startsWith('/help')) {
            await this.sendMessage(chatId, [
              '👋 *Welcome to the Affiliate Reel Creator Bot!*',
              '',
              'Send me:',
              '1. 📹 Any raw video clip (Meesho review / supplier unboxing).',
              '2. 📌 Or a Pinterest pin link (e.g., https://pin.it/...).',
              '',
              'I will automatically:',
              '✨ Analyze the product',
              '🎙️ Generate a Hindi Problem Hook voiceover with ElevenLabs',
              '🎬 Remix into 9:16 Reel with badges',
              '🚀 Publish to Instagram via Zernio or n8n!'
            ].join('\n'));
          }
        }
      } catch (err) {
        if (err.code !== 'ECONNABORTED') {
          console.error('Polling error:', err.message);
        }
        await new Promise(r => setTimeout(r, 3000));
      }
    }
  }
}

if (require.main === module) {
  const bot = new TelegramAffiliateBot();
  bot.startPolling().catch(console.error);
}

module.exports = { TelegramAffiliateBot };
