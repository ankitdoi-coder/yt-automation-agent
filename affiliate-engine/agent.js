/**
 * Master Affiliate Reels Curation & Publishing Agent
 * 
 * Usage:
 *   # 1. Preview / Test Render (0 cost, no upload):
 *   node affiliate-engine/agent.js --preview
 * 
 *   # 2. Render & Publish to Instagram via Zernio:
 *   node affiliate-engine/agent.js --publish
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { ReelRemixer } = require('./remixer');
const ZernioUploader = require('../facebook/zernio-uploader');

// Default rotating hooks for viral engagement
const VIRAL_HOOKS = [
  { hook: 'POV: Festive Sharara Set Under ₹599 🔥', cta: 'Comment "LINK" for direct code 💌' },
  { hook: 'Meesho Winter Wardrobe Must-Have ❄️', cta: 'Comment "LINK" to get product link 🛍️' },
  { hook: 'Stop Scrolling! Best Meesho Find Under ₹499 ✨', cta: 'Comment "LINK" for code & details 👗' },
  { hook: 'Wear or Tear? Viral Trending Kurti Haul 💖', cta: 'Comment "LINK" to order now 💌' }
];

async function runAgent() {
  const args = process.argv.slice(2);
  const isPublish = args.includes('--publish');
  const pinIndex = args.indexOf('--pin');
  const rawClipsDir = path.join(__dirname, 'raw_clips');

  console.log('====================================================');
  console.log('🚀 MEESHO AFFILIATE REELS CURATION & REMIXER AGENT');
  console.log(`   Mode: ${isPublish ? '🚀 RENDER + PUBLISH TO INSTAGRAM' : '👁️ PREVIEW / RENDER ONLY'}`);
  console.log('====================================================\n');

  if (!fs.existsSync(rawClipsDir)) {
    fs.mkdirSync(rawClipsDir, { recursive: true });
  }

  // Check if a direct Pinterest URL was passed
  if (pinIndex !== -1 && args[pinIndex + 1]) {
    const pinUrl = args[pinIndex + 1];
    console.log(`📌 Direct Pinterest URL provided: ${pinUrl}`);
    const { PinterestDownloader } = require('./pinterest-downloader');
    try {
      await PinterestDownloader.downloadPinVideo(pinUrl, rawClipsDir);
    } catch (pinErr) {
      console.error(`❌ Failed downloading Pinterest video: ${pinErr.message}`);
      return;
    }
  }

  // Discover MP4 / MOV clips in raw_clips/
  const files = fs.readdirSync(rawClipsDir).filter(f => f.endsWith('.mp4') || f.endsWith('.mov'));

  if (files.length === 0) {
    console.log(`⚠️ No video clips found in: ${rawClipsDir}`);
    console.log('👉 Simply drop your raw customer review or supplier clips (.mp4) into that folder and run again!');
    return;
  }

  console.log(`📂 Found ${files.length} raw clip(s) to process:\n`);
  files.forEach((f, i) => console.log(`   [${i + 1}] ${f}`));

  const remixer = new ReelRemixer();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const inputPath = path.join(rawClipsDir, file);
    const jsonPath = path.join(rawClipsDir, file.replace(/\.(mp4|mov)$/, '.json'));

    // Load custom metadata if exists, otherwise pick a viral hook
    let meta = VIRAL_HOOKS[i % VIRAL_HOOKS.length];
    if (fs.existsSync(jsonPath)) {
      try {
        const custom = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        meta = { ...meta, ...custom };
        console.log(`   📄 Loaded custom metadata for ${file}`);
      } catch (e) {
        console.warn(`   ⚠️ Could not parse JSON for ${file}, using default hook`);
      }
    }

    try {
      // 1. Remix clip with FFmpeg
      const remixed = await remixer.remixClip(inputPath, {
        hookText: meta.hook,
        ctaText: meta.cta,
        brand: meta.brand || 'MEESHO FIND',
        productCode: meta.productCode || `s-${Math.floor(10000000 + Math.random() * 90000000)}`,
        price: meta.price || '₹499'
      });

      console.log('\n📝 Generated Instagram Caption:');
      console.log('----------------------------------------------------');
      console.log(remixed.caption);
      console.log('----------------------------------------------------');

      // 2. Publish to Instagram via Zernio if requested
      if (isPublish) {
        console.log('\n📡 Initializing Zernio Uploader for Instagram...');
        try {
          const uploader = new ZernioUploader({
            apiKey: process.env.ZERNIO_API_KEY,
            accountId: process.env.ZERNIO_FACEBOOK_ACCOUNT_ID,
            instagramAccountId: process.env.ZERNIO_INSTAGRAM_ACCOUNT_ID
          });

          console.log(`📤 Uploading and publishing Reel to Instagram: ${remixed.outputFileName}`);
          const publishRes = await uploader.uploadAndPublish({
            videoPath: remixed.outputPath,
            caption: remixed.caption,
            firstComment: remixed.firstComment,
            targetPlatform: 'instagram'
          });

          console.log('🎉 Successfully published to Instagram via Zernio!');
          console.log(`   Live Reel URL: ${publishRes.url || 'Check your Instagram app'}`);
        } catch (uploadErr) {
          console.error(`❌ Zernio upload failed:`, uploadErr.message);
          console.log('💡 Note: The remixed video is still safely saved at: ' + remixed.outputPath);
        }
      } else {
        console.log(`\n💡 Preview ready! Check the rendered video at:`);
        console.log(`   ${remixed.outputPath}`);
        console.log(`   To publish this to Instagram, run: node affiliate-engine/agent.js --publish\n`);
      }
    } catch (err) {
      console.error(`❌ Failed processing ${file}:`, err);
    }
  }
}

if (require.main === module) {
  runAgent().catch(console.error);
}

module.exports = { runAgent };
