/**
 * Voiceover Generator (ElevenLabs + OpenAI TTS Backup)
 * 
 * Generates natural, energetic Hindi voiceover for the Reel's problem hook
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');

class VoiceOverEngine {
  constructor(options = {}) {
    this.elevenKey = options.elevenKey || process.env.ELEVENLABS_API_KEY;
    this.voiceId = options.voiceId || process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM'; // Rachel or custom
    this.openaiKey = options.openaiKey || process.env.OPENAI_API_KEY;
    this.outputDir = options.outputDir || path.join(__dirname, 'assets');

    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }
  }

  /**
   * Generates MP3 audio for given text
   */
  async generateVoiceover(text, filename = `voiceover_${Date.now()}.mp3`) {
    const outputPath = path.join(this.outputDir, filename);

    // 1. Try ElevenLabs
    if (this.elevenKey && !this.elevenKey.includes('your-')) {
      console.log('🎙️ Generating Hindi Voiceover with ElevenLabs...');
      try {
        const response = await axios({
          method: 'POST',
          url: `https://api.elevenlabs.io/v1/text-to-speech/${this.voiceId}`,
          data: {
            text: text,
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
              stability: 0.5,
              similarity_boost: 0.8,
              style: 0.2
            }
          },
          headers: {
            'Accept': 'audio/mpeg',
            'xi-api-key': this.elevenKey,
            'Content-Type': 'application/json'
          },
          responseType: 'arraybuffer'
        });

        fs.writeFileSync(outputPath, Buffer.from(response.data));
        console.log(`✅ ElevenLabs Voiceover generated: ${outputPath}`);
        return { outputPath, provider: 'elevenlabs' };
      } catch (err) {
        console.warn(`⚠️ ElevenLabs failed (${err.response?.status || err.message}). Checking backup...`);
      }
    }

    // 2. Backup: OpenAI TTS (Nova / Shimmer speaks fluent conversational Hinglish)
    if (this.openaiKey && !this.openaiKey.includes('your-')) {
      console.log('🎙️ Using OpenAI TTS (Hinglish voiceover backup)...');
      try {
        const response = await axios({
          method: 'POST',
          url: 'https://api.openai.com/v1/audio/speech',
          data: {
            model: 'tts-1',
            input: text,
            voice: 'nova'
          },
          headers: {
            'Authorization': `Bearer ${this.openaiKey}`,
            'Content-Type': 'application/json'
          },
          responseType: 'arraybuffer'
        });

        fs.writeFileSync(outputPath, Buffer.from(response.data));
        console.log(`✅ OpenAI Voiceover generated: ${outputPath}`);
        return { outputPath, provider: 'openai' };
      } catch (err) {
        console.warn(`⚠️ OpenAI TTS failed: ${err.message}`);
      }
    }

    // 3. Robust Fallback: Google Hindi Neural TTS (100% Free, instant, zero-timeout)
    console.log('🎙️ Generating natural Hindi Voiceover via Google Neural TTS...');
    try {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=hi&client=tw-ob`;
      const response = await axios.get(url, {
        responseType: 'arraybuffer',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
        },
        timeout: 10000
      });

      fs.writeFileSync(outputPath, Buffer.from(response.data));
      console.log(`✅ Hindi Voiceover generated successfully: ${outputPath}`);
      return { outputPath, provider: 'google_neural_hindi' };
    } catch (gErr) {
      console.warn(`⚠️ Google Hindi TTS failed: ${gErr.message}`);
    }

    console.log('ℹ️ Voiceover generation skipped.');
    return { outputPath: null, provider: 'none' };
  }
}

module.exports = { VoiceOverEngine };
