/**
 * Pinterest Video Downloader Utility
 * 
 * Extracts high-quality .mp4 video from Pinterest URLs (pin.it or pinterest.com/pin/)
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

class PinterestDownloader {
  /**
   * Resolves shortened pin.it URLs to full pinterest.com URLs
   */
  static async resolveUrl(url) {
    try {
      const res = await axios.get(url, {
        maxRedirects: 5,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });
      return res.request?.res?.responseUrl || url;
    } catch (e) {
      return url;
    }
  }

  /**
   * Extracts direct MP4 video stream from Pinterest page
   */
  static async getDirectVideoUrl(pinUrl) {
    const fullUrl = await this.resolveUrl(pinUrl);
    console.log(`🔍 Inspecting Pinterest Pin: ${fullUrl}`);

    const res = await axios.get(fullUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8'
      }
    });

    const html = res.data;

    // Pattern 1: Search for direct 720p or standard mp4 on pinimg.com
    const mp4Match = html.match(/https?:[^\s"'<>]+\.mp4[^\s"'<>]*/i);
    if (mp4Match) {
      let vUrl = mp4Match[0].replace(/\\u0026/g, '&').replace(/\\\//g, '/');
      return vUrl;
    }

    // Pattern 2: og:video tag
    const ogMatch = html.match(/<meta property="og:video(?::secure_url)?" content="([^"]+)"/i);
    if (ogMatch && ogMatch[1]) {
      let vUrl = ogMatch[1];
      if (vUrl.includes('.m3u8')) {
        vUrl = vUrl.replace('/hls/', '/720p/').replace('.m3u8', '.mp4');
      }
      return vUrl;
    }

    // Pattern 3: m3u8 playlist match
    const m3u8Match = html.match(/https?:[^\s"'<>]+\.m3u8[^\s"'<>]*/i);
    if (m3u8Match) {
      return m3u8Match[0].replace('/hls/', '/720p/').replace('.m3u8', '.mp4');
    }

    throw new Error('Could not find direct MP4 video stream in this Pinterest Pin. Make sure the pin contains a video.');
  }

  /**
   * Downloads Pinterest video to local disk
   */
  static async downloadPinVideo(pinUrl, outputDir = path.join(__dirname, 'raw_clips')) {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const videoUrl = await this.getDirectVideoUrl(pinUrl);
    console.log(`📥 Downloading video stream from: ${videoUrl}`);

    const fileName = `pinterest_${Date.now()}.mp4`;
    const outputPath = path.join(outputDir, fileName);

    const response = await axios({
      method: 'GET',
      url: videoUrl,
      responseType: 'stream',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });

    const writer = fs.createWriteStream(outputPath);
    response.data.pipe(writer);

    return new Promise((resolve, reject) => {
      writer.on('finish', () => {
        console.log(`✅ Pinterest video downloaded: ${outputPath}`);
        resolve({ outputPath, fileName });
      });
      writer.on('error', reject);
    });
  }
}

module.exports = { PinterestDownloader };
