'use strict';
/**
 * Test script: render 3-question premium quiz and build final MP4.
 * Run with: node test-premium-renderer.js
 */

const fs = require('fs');
const path = require('path');
const { renderBatch } = require('./quiz-renderer/premium');
const { runFFmpeg, getMediaDuration } = require('./utils/ffmpeg');
const { formatShortQuizScript, shortQuestionNarration, shortAnswerNarration } = require('./utils/quiz-narration');

async function main() {
  // ---- 3 sample questions (canonical format) ----
  const questions = [
    {
      subject: 'भारतीय राजव्यवस्था',
      subjectPart: 'भाग 1',
      qNo: 1,
      total: 3,
      question: 'राष्ट्रपति को संसद के किसी भी सदन को संबोधित करने का अधिकार किस अनुच्छेद में है?',
      options: ['अनुच्छेद 86', 'अनुच्छेद 85', 'अनुच्छेद 87', 'अनुच्छेद 88'],
      answerIndex: 0,
      explanation: 'अनुच्छेद 86 के अनुसार राष्ट्रपति संसद के किसी भी सदन को संबोधित कर सकते हैं।',
    },
    {
      subject: 'सामान्य विज्ञान',
      subjectPart: 'भाग 1',
      qNo: 2,
      total: 3,
      question: 'नींबू के रस में मुख्य रूप से कौन सा अम्ल पाया जाता है?',
      options: ['टारटैरिक अम्ल', 'साइट्रिक अम्ल', 'एस्कॉर्बिक अम्ल', 'एसिटिक अम्ल'],
      answerIndex: 1,
      explanation: 'साइट्रिक अम्ल नींबू व अन्य खट्टे फलों में प्रचुर मात्रा में पाया जाता है।',
    },
    {
      subject: 'भारत का इतिहास',
      subjectPart: 'भाग 1',
      qNo: 3,
      total: 3,
      question: '1857 के प्रथम स्वतंत्रता संग्राम का प्रमुख नेतृत्व किसने किया था?',
      options: ['नाना साहब', 'तात्या टोपे', 'रानी लक्ष्मीबाई', 'बहादुर शाह जफर'],
      answerIndex: 3,
      explanation: 'बहादुर शाह जफर को 1857 के विद्रोह का नाममात्र का नेता घोषित किया गया था।',
    },
  ];

  const outDir = path.join(__dirname, 'runs', 'premium-test-' + Date.now());
  fs.mkdirSync(outDir, { recursive: true });
  console.log('Output dir:', outDir);

  // ---- 1. Render slides (question + answer pairs) ----
  console.log('\n📸 Rendering premium slides via Playwright...');
  const rendered = await renderBatch({
    items: questions,
    profile: { width: 1080, height: 1920, deviceScaleFactor: 1 },
    concurrency: 1,
  });
  console.log(`✅ Rendered ${rendered.length} Q+A pairs`);

  // Save PNGs for inspection
  for (let i = 0; i < rendered.length; i++) {
    const n = i + 1;
    fs.writeFileSync(path.join(outDir, `q${n}_question.png`), rendered[i].questionPng);
    fs.writeFileSync(path.join(outDir, `q${n}_answer.png`), rendered[i].answerPng);
  }
  console.log('💾 Saved PNGs to:', outDir);

  // ---- 2. Generate narration audio (per slide) ----
  console.log('\n🔊 Generating narration audio...');
  const script = {
    isShort: true,
    quiz: { questions, isShort: true, language: 'hi' },
    hook: { text: 'दम है तो 3 में से 2 सही करके दिखाओ!' }
  };

  // We'll use quiz-narration to generate text for each slide, then synthesize via Edge TTS
  // For speed in test, we'll generate a simple TTS via generateGoogleTTS-like approach using a helper
  // But to keep test self-contained, let's generate silence WAVs and time them by word count
  // Real run would use the AIVideoGenerator.generateQuizAudio which uses sticky TTS

  const tempAudioDir = path.join(outDir, 'audio');
  fs.mkdirSync(tempAudioDir, { recursive: true });

  // Calculate per-slide durations from narration text
  const slideDurations = [];
  const slideWavs = [];

  for (let i = 0; i < rendered.length; i++) {
    const item = rendered[i].item;
    const isQuestion = i % 2 === 0;
    const qIdx = Math.floor(i / 2);
    const q = questions[qIdx];

    let narrationText = '';
    if (isQuestion) {
      narrationText = shortQuestionNarration(q, 'hi');
    } else {
      narrationText = shortAnswerNarration(q, 'hi');
    }

    // Estimate duration: ~0.48s per Hindi word + punctuation pauses
    const words = narrationText.trim().split(/\s+/).filter(Boolean).length;
    const punctuation = (narrationText.match(/[।\.\?!]/g) || []).length;
    const duration = Math.max(2.0, words * 0.48 + punctuation * 0.6);
    slideDurations.push(duration);

    // Generate a simple tone/beep for test (real run uses TTS)
    const wavPath = path.join(tempAudioDir, `slide_${String(i).padStart(3, '0')}.wav`);
    // silence with tiny beep at start so we can verify timing
    await runFFmpeg([
      '-y', '-f', 'lavfi',
      '-i', `aevalsrc=0.1*sin(2*PI*880*t)*exp(-5*t):s=24000:d=${duration.toFixed(3)}`,
      '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', wavPath
    ]);
    slideWavs.push(wavPath);
    console.log(`  Slide ${i+1} (${isQuestion?'Q':'A'}): "${narrationText.slice(0,50)}..." → ${duration.toFixed(2)}s`);
  }

  // ---- 3. Concatenate audio into master track ----
  const concatList = path.join(outDir, 'concat_audio.txt');
  const concatContent = slideWavs.map(f => `file '${path.resolve(f).replace(/\\/g, '/')}'`).join('\n');
  fs.writeFileSync(concatList, concatContent);

  const masterAudio = path.join(outDir, 'master_audio.wav');
  await runFFmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', concatList, '-c:a', 'pcm_s16le', masterAudio]);
  console.log('🔊 Master audio:', masterAudio);

  // ---- 4. Build video: each slide as still image held for its duration ----
  // Create concat list for video frames
  const videoFrames = [];
  const frameDurations = [];
  for (let i = 0; i < rendered.length; i++) {
    const n = Math.floor(i / 2) + 1;
    const framePath = i % 2 === 0
      ? path.join(outDir, `q${n}_question.png`)
      : path.join(outDir, `q${n}_answer.png`);
    videoFrames.push(framePath);
    frameDurations.push(slideDurations[i]);
  }

  const videoConcat = path.join(outDir, 'concat_video.txt');
  const lines = [];
  for (let i = 0; i < videoFrames.length; i++) {
    lines.push(`file '${path.resolve(videoFrames[i]).replace(/\\/g, '/')}'`);
    lines.push(`duration ${frameDurations[i].toFixed(3)}`);
  }
  // repeat last frame
  lines.push(`file '${path.resolve(videoFrames[videoFrames.length - 1]).replace(/\\/g, '/')}'`);
  fs.writeFileSync(videoConcat, lines.join('\n'));

  const rawVideo = path.join(outDir, 'raw_video.mp4');
  const filterComplex = [];

  // Build filter: concat + draw progress bar + optional micro-dip transitions
  // We'll keep it simple: just concat with fade transitions between slides
  const totalDur = frameDurations.reduce((s, d) => s + d, 0);

  await runFFmpeg([
    '-y',
    '-f', 'concat', '-safe', '0', '-i', videoConcat,
    '-i', masterAudio,
    '-filter:v', 'fps=30,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '18',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-ac', '2',
    '-shortest',
    '-t', totalDur.toFixed(2),
    rawVideo
  ]);
  console.log('🎞️ Raw video:', rawVideo);

  // ---- 5. Add animated progress bar overlay ----
  // Re-render with progress bar animation burned in
  const finalVideo = path.join(outDir, 'final_premium_3q.mp4');
  await runFFmpeg([
    '-y', '-i', rawVideo,
    '-vf', `
      drawbox=x=0:y=0:w=iw:h=12:color=#ff4fa3@1:t=fill:enable='between(t,0,${totalDur})'[v1];
      [v1]drawbox=x=0:y=0:w='iw*min(1,t/${totalDur})':h=12:color=#22d3ee@1:t=fill:enable='between(t,0,${totalDur})'
    `,
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '18',
    '-c:a', 'copy',
    finalVideo
  ]);
  console.log('✅ Final video:', finalVideo);

  // Verify
  const dur = await getMediaDuration(finalVideo);
  console.log(`\n📊 Duration: ${dur.toFixed(2)}s (target ~${totalDur.toFixed(2)}s)`);

  // Print command for user
  console.log('\n--- TO REPRODUCE ---');
  console.log(`node test-premium-renderer.js`);
  console.log('\n--- OUTPUT FILES ---');
  console.log(`PNGs: ${outDir}/q*_question.png, ${outDir}/q*_answer.png`);
  console.log(`Video: ${finalVideo}`);
}

main().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});