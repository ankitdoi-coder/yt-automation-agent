/**
 * Affiliate Reels FFmpeg Remixer Engine
 * 
 * Takes raw UGC/review/supplier clips, applies:
 * 1. 1080x1920 (9:16) scaling & padding
 * 2. Anti-deduplication (1.03x tempo/speed, color histogram shifting, metadata wipe)
 * 3. High-converting branded overlays (Top Hook + Bottom CTA pill badge)
 * 4. Generates viral caption and hashtags
 */

const fs = require('fs');
const path = require('path');
const { execSync, spawnSync } = require('child_process');
const sharp = require('sharp');

class ReelRemixer {
  constructor(options = {}) {
    this.outputDir = options.outputDir || path.join(__dirname, 'output');
    this.assetsDir = options.assetsDir || path.join(__dirname, 'assets');
    
    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }
    if (!fs.existsSync(this.assetsDir)) {
      fs.mkdirSync(this.assetsDir, { recursive: true });
    }
  }

  /**
   * Generates crisp PNG overlay badges using Sharp (SVG -> PNG)
   */
  async generateBadges({ hookText, ctaText, brand = 'MEESHO FIND' }) {
    const topBadgePath = path.join(this.assetsDir, 'overlay_top.png');
    const bottomBadgePath = path.join(this.assetsDir, 'overlay_bottom.png');

    // Clean text to avoid XML errors
    const safeBrand = (brand || 'MEESHO FIND').replace(/[<>&"]/g, '');
    const safeHook = (hookText || 'POV: Winter Wardrobe Needs This!').replace(/[<>&"]/g, '');
    const safeCta = (ctaText || 'Comment "LINK" for product code 💌').replace(/[<>&"]/g, '');

    // Top Hook Pill Badge (1000 x 220 px)
    const topSvg = `
    <svg width="1000" height="220" viewBox="0 0 1000 220" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="shadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000000" flood-opacity="0.6"/>
        </filter>
        <linearGradient id="brandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#9C27B0" />
          <stop offset="100%" stop-color="#E91E63" />
        </linearGradient>
      </defs>
      
      <!-- Top Brand Tag -->
      <g filter="url(#shadow)">
        <rect x="350" y="10" width="300" height="52" rx="26" fill="url(#brandGrad)" />
        <text x="500" y="44" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="24" fill="#ffffff" text-anchor="middle" letter-spacing="2">
          ${safeBrand.toUpperCase()}
        </text>
      </g>

      <!-- Main Hook Bubble -->
      <g filter="url(#shadow)">
        <rect x="60" y="80" width="880" height="110" rx="30" fill="rgba(0, 0, 0, 0.75)" stroke="rgba(255, 255, 255, 0.3)" stroke-width="2"/>
        <text x="500" y="148" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="36" fill="#FFF9C4" text-anchor="middle">
          ${safeHook}
        </text>
      </g>
    </svg>
    `;

    // Bottom CTA Pill Badge (1000 x 160 px)
    const bottomSvg = `
    <svg width="1000" height="160" viewBox="0 0 1000 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="ctaShadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000000" flood-opacity="0.7"/>
        </filter>
        <linearGradient id="ctaGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#FF5722" />
          <stop offset="50%" stop-color="#E91E63" />
          <stop offset="100%" stop-color="#9C27B0" />
        </linearGradient>
      </defs>

      <g filter="url(#ctaShadow)">
        <rect x="50" y="20" width="900" height="110" rx="40" fill="url(#ctaGrad)" stroke="#ffffff" stroke-width="3"/>
        <text x="500" y="88" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="38" fill="#ffffff" text-anchor="middle" letter-spacing="1">
          ${safeCta}
        </text>
      </g>
    </svg>
    `;

    await sharp(Buffer.from(topSvg)).png().toFile(topBadgePath);
    await sharp(Buffer.from(bottomSvg)).png().toFile(bottomBadgePath);

    return { topBadgePath, bottomBadgePath };
  }

  /**
   * Remixes the video using FFmpeg:
   * - 9:16 aspect ratio (1080x1920)
   * - Anti-dedup (speed 1.03x, color adjustment, metadata wipe)
   * - Overlays top hook & bottom CTA
   */
  async remixClip(inputPath, options = {}) {
    if (!fs.existsSync(inputPath)) {
      throw new Error(`Input clip not found: ${inputPath}`);
    }

    const {
      hookText = 'POV: Festive Sharara Set Under ₹599 🔥',
      ctaText = 'Comment "LINK" for product code 💌',
      brand = 'MEESHO FIND',
      productCode = 's-12345678',
      price = '₹499',
      voiceoverPath = null
    } = options;

    console.log(`\n🎬 Starting FFmpeg Remix for: ${path.basename(inputPath)}`);
    console.log(`   📌 Hook: "${hookText}"`);
    console.log(`   📌 CTA:  "${ctaText}"`);
    if (voiceoverPath) {
      console.log(`   🎙️ Voiceover: ${path.basename(voiceoverPath)}`);
    }

    // 1. Generate crisp overlay badges
    const { topBadgePath, bottomBadgePath } = await this.generateBadges({ hookText, ctaText, brand });

    const outputFileName = `reel_${Date.now()}.mp4`;
    const outputPath = path.join(this.outputDir, outputFileName);

    // Escape Windows filepaths for FFmpeg filtergraph
    const escapePath = (p) => p.replace(/\\/g, '/').replace(/:/g, '\\:');
    const topEscaped = escapePath(topBadgePath);
    const bottomEscaped = escapePath(bottomBadgePath);

    const hasVoiceover = voiceoverPath && fs.existsSync(voiceoverPath);

    /**
     * FFmpeg Filtergraph Breakdown:
     * 1. [0:v] scale to fit inside 1080x1920, pad to exact 1080x1920
     * 2. Anti-dedup: setpts=PTS/1.03 + eq=contrast=1.03:brightness=0.01:saturation=1.05
     * 3. Overlay top badge and bottom badge
     * 4. Audio: if voiceover provided, mix voiceover with ducked background audio
     */
    let filterComplex = [
      `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,`,
      `setpts=PTS/1.03,eq=contrast=1.03:brightness=0.01:saturation=1.05[vbase];`,
      `[1:v]scale=1000:-1[topBadge];`,
      `[2:v]scale=960:-1[botBadge];`,
      `[vbase][topBadge]overlay=(W-w)/2:130[v1];`,
      `[v1][botBadge]overlay=(W-w)/2:1620[vout]`
    ].join('');

    const ffmpegArgs = [
      '-y',
      '-i', inputPath,
      '-i', topBadgePath,
      '-i', bottomBadgePath
    ];

    if (hasVoiceover) {
      ffmpegArgs.push('-i', voiceoverPath);
      // Mix voiceover (input 3) with ducked video audio (input 0)
      filterComplex += `;[3:a]volume=1.3[avoice];[0:a]volume=0.25,atempo=1.03[abg];[avoice][abg]amix=inputs=2:duration=first:dropout_transition=2[aout]`;
      ffmpegArgs.push('-filter_complex', filterComplex);
      ffmpegArgs.push('-map', '[vout]');
      ffmpegArgs.push('-map', '[aout]');
    } else {
      ffmpegArgs.push('-filter_complex', filterComplex);
      ffmpegArgs.push('-map', '[vout]');
      ffmpegArgs.push('-map', '0:a?');
      ffmpegArgs.push('-af', 'atempo=1.03');
    }

    ffmpegArgs.push(
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '21',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-map_metadata', '-1',
      '-movflags', '+faststart',
      outputPath
    );

    console.log('⚡ Rendering high-quality anti-dedup 9:16 Reel with FFmpeg...');
    const result = spawnSync('ffmpeg', ffmpegArgs, { stdio: 'inherit' });

    if (result.status !== 0) {
      throw new Error(`FFmpeg rendering failed with exit code ${result.status}`);
    }

    console.log(`✅ Remix complete! Saved to: ${outputPath}`);

    // Generate Instagram ready caption
    const caption = this.generateCaption({ hookText, productCode, price });

    return {
      outputPath,
      outputFileName,
      caption,
      firstComment: `Comment "LINK" and I will instantly DM you the direct purchase link! 💌🛍️`
    };
  }

  /**
   * Generates viral Instagram caption with affiliate hooks
   */
  generateCaption({ hookText, productCode, price }) {
    return [
      `${hookText}`,
      ``,
      `✨ Details:`,
      `🏷️ Product Code: ${productCode}`,
      `💰 Price: ${price} (Unbelievable quality!)`,
      `🚚 Cash on Delivery Available`,
      ``,
      `👉 How to get the link:`,
      `1. Follow @ourpage (Must be following!)`,
      `2. Comment "LINK" below`,
      `💌 Direct product link will be sent to your DM automatically!`,
      ``,
      `.`,
      `#meesho #meeshohaul #meeshofinds #affiliatemarketing #ootd #indianwear #kurtiset #shararasuit #budgetfashion #reelsindia #reelsviral`
    ].join('\n');
  }
}

module.exports = { ReelRemixer };
