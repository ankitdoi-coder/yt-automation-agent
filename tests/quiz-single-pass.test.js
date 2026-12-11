'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');

const {
  normalizeQuestionItem,
  parseQuizText,
  formatQuestionsAsQuizText,
  buildVoiceScriptPrompt,
  cleanVoiceScriptOutput,
  buildFallbackVoiceScript,
  generateVoiceScriptWithGemini,
  generateQuizAndVoiceScriptWithGemini,
  computeAudioEnvelopeFromPcm,
  extractAudioEnvelope,
  detectSilences,
  alignQuizSegments,
  bestAlignQuizSegments,
  computeAutoSpeed,
  segmentsToSlideDurations,
} = require('../utils/quiz-single-pass');

const { AIVideoGenerator } = require('../utils/ai-video-generator');
const { FacebookVideoMaker } = require('../facebook/video-maker');
const ffmpeg = require('../utils/ffmpeg');

/**
 * Generates a 24kHz mono 16-bit LE PCM buffer with alternating tone bursts and silences.
 * segments: [{ type: 'tone' | 'silence', durationSec: number }]
 */
function buildSyntheticPcm(segments, sampleRate = 24000) {
  const chunks = [];
  for (const seg of segments) {
    const numSamples = Math.round(seg.durationSec * sampleRate);
    const buf = Buffer.alloc(numSamples * 2);
    if (seg.type === 'tone') {
      for (let i = 0; i < numSamples; i++) {
        const val = Math.round(12000 * Math.sin((2 * Math.PI * 440 * i) / sampleRate));
        buf.writeInt16LE(val, i * 2);
      }
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function runTests() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('🧪 SINGLE-PASS QUIZ LLM + TTS + SILENCE ALIGNMENT TEST SUITE');
  console.log('════════════════════════════════════════════════════════════\n');

  let passed = 0;
  async function test(name, fn) {
    try {
      await fn();
      console.log(`✅ ${name} - PASSED`);
      passed++;
    } catch (err) {
      console.error(`❌ ${name} - FAILED:`, err);
      process.exitCode = 1;
    }
  }

  await test('parseQuizText & formatQuestionsAsQuizText handle valid and empty inputs', async () => {
    assert.deepStrictEqual(parseQuizText(''), []);
    const raw = [
      '1. भारत की राजधानी क्या है?',
      'A) मुंबई',
      'B) नई दिल्ली',
      'C) कोलकाता',
      'D) चेन्नई',
      'उत्तर: B',
      '',
      '2. 1526 में पानीपत का युद्ध किसके बीच हुआ?',
      'A) बाबर और इब्राहिम लोदी',
      'B) अकबर और हेमू',
      'C) शेरशाह और हुमायूँ',
      'D) मराठा और अहमद शाह',
      'उत्तर: A',
    ].join('\n');

    const parsed = parseQuizText(raw);
    assert.strictEqual(parsed.length, 2);
    assert.strictEqual(parsed[0].c, 1);
    assert.strictEqual(parsed[1].c, 0);

    const formatted = formatQuestionsAsQuizText(parsed);
    assert(formatted.includes('1. भारत की राजधानी क्या है?'));
    assert(formatted.includes('उत्तर: B'));
  });

  await test('buildVoiceScriptPrompt & cleanVoiceScriptOutput follow VOP rules', async () => {
    const prompt = buildVoiceScriptPrompt([
      { q: 'पानीपत का युद्ध 1526 में कहाँ हुआ?', o: ['पानीपत', 'दिल्ली', 'आगरा', 'लाहौर'], c: 0 },
    ], { commentChallengeLast: true });

    assert(prompt.includes('प्रश्न नंबर, विकल्प (A/B/C/D)'));
    assert(prompt.includes('1526 → पंद्रह सौ छब्बीस'));
    assert(prompt.includes('कमेंट बॉक्स में बताइए'));

    const cleaned = cleanVoiceScriptOutput('```text\nसवाल 1\nइसका सही जवाब है— पानीपत।\n\n\nसवाल 2\n```');
    assert.strictEqual(cleaned, 'सवाल 1\nइसका सही जवाब है— पानीपत।\n\nसवाल 2');
  });

  await test('buildFallbackVoiceScript expands numbers and supports commentChallengeLast & introText', async () => {
    const script = buildFallbackVoiceScript([
      { q: '1947 में भारत आज़ाद हुआ?', o: ['हाँ', 'नहीं', 'शायद', 'पता नहीं'], c: 0 },
      { q: 'भारत का राष्ट्रीय पक्षी कौन है?', o: ['मोर', 'तोता', 'कौआ', 'हंस'], c: 0 },
    ], { commentChallengeLast: true, introText: 'आज के सवाल' });

    assert(script.startsWith('आज के सवाल\n\n'));
    assert(script.includes('उन्नीस सौ सैंतालीस'));
    assert(script.includes('इसका सही जवाब है— हाँ।'));
    assert(script.includes('कमेंट बॉक्स में बताइए।'));
  });

  await test('generateQuizAndVoiceScriptWithGemini uses the same Gemini model for both passes', async () => {
    const calls = [];
    const mockAiText = {
      model: 'gemini-3.5-flash',
      isAvailable: () => true,
      generateText: async (prompt, opts) => {
        calls.push({ prompt, model: opts.model });
        if (calls.length === 1) {
          return [
            '1. भारत की राजधानी क्या है?',
            'A) मुंबई',
            'B) नई दिल्ली',
            'C) कोलकाता',
            'D) चेन्नई',
            'उत्तर: B',
            '',
            '2. सूर्य के सबसे निकट ग्रह कौन सा है?',
            'A) शुक्र',
            'B) बुध',
            'C) मंगल',
            'D) शनि',
            'उत्तर: B',
          ].join('\n');
        }
        return [
          'भारत की राजधानी क्या है?',
          'इसका सही जवाब है— नई दिल्ली।',
          '',
          'सूर्य के सबसे निकट ग्रह कौन सा है?',
          'इसका सही जवाब है— बुध।',
        ].join('\n');
      },
    };

    const res = await generateQuizAndVoiceScriptWithGemini({
      topic: 'सामान्य ज्ञान',
      count: 2,
      aiTextService: mockAiText,
    });

    assert.strictEqual(calls.length, 2);
    assert.strictEqual(calls[0].model, 'gemini-3.5-flash');
    assert.strictEqual(calls[1].model, 'gemini-3.5-flash');
    assert.strictEqual(res.questions.length, 2);
    assert(res.voiceScript.includes('इसका सही जवाब है— नई दिल्ली।'));
  });

  await test('computeAudioEnvelopeFromPcm, detectSilences & bestAlignQuizSegments align synthetic speech', async () => {
    const questions = [
      { q: 'भारत की राजधानी क्या है?', o: ['मुंबई', 'नई दिल्ली', 'कोलकाता', 'चेन्नई'], c: 1 },
      { q: 'सूर्य के सबसे निकट ग्रह कौन सा है?', o: ['शुक्र', 'बुध', 'मंगल', 'शनि'], c: 1 },
      { q: 'भारत का राष्ट्रीय पक्षी कौन सा है?', o: ['मोर', 'तोता', 'कौआ', 'हंस'], c: 0 },
    ];

    // Construct PCM with clear question-end silences (0.45s), "इसका सही जवाब है—" + 0.35s em-dash pause, and answer-end silences (0.6s)
    const pcm = buildSyntheticPcm([
      // Q1
      { type: 'tone', durationSec: 2.2 },
      { type: 'silence', durationSec: 0.45 },
      { type: 'tone', durationSec: 1.0 },
      { type: 'silence', durationSec: 0.35 },
      { type: 'tone', durationSec: 1.2 },
      { type: 'silence', durationSec: 0.65 },
      // Q2
      { type: 'tone', durationSec: 2.5 },
      { type: 'silence', durationSec: 0.45 },
      { type: 'tone', durationSec: 1.0 },
      { type: 'silence', durationSec: 0.35 },
      { type: 'tone', durationSec: 1.2 },
      { type: 'silence', durationSec: 0.65 },
      // Q3
      { type: 'tone', durationSec: 2.4 },
      { type: 'silence', durationSec: 0.45 },
      { type: 'tone', durationSec: 2.6 },
    ]);

    const { envelope, duration } = computeAudioEnvelopeFromPcm(pcm, 24000);
    assert(duration > 15 && duration < 19);

    const sils = detectSilences(envelope, 0.022);
    assert(sils.length >= 6, `Expected >= 6 silences, got ${sils.length}`);

    const aligned = bestAlignQuizSegments(questions, envelope, duration);
    assert.strictEqual(aligned.ok, true, 'Expected DP alignment to succeed');
    assert.strictEqual(aligned.segs.length, 3);
    assert.strictEqual(aligned.segs[0].qs, 0);
    assert(aligned.segs[2].ae >= duration - 0.1);

    const slideDurs = segmentsToSlideDurations(aligned.segs, 1.0);
    assert.strictEqual(slideDurs.length, 6);
    const totalSlideDur = slideDurs.reduce((a, b) => a + b, 0);
    assert(Math.abs(totalSlideDur - duration) < 0.2, `Expected total slide dur ~${duration}, got ${totalSlideDur}`);
  });

  await test('alignQuizSegments handles edge cases (empty, single question, no silences)', async () => {
    const empty = alignQuizSegments([], [], 10);
    assert.strictEqual(empty.ok, true);
    assert.deepStrictEqual(empty.segs, []);

    const oneQ = [{ q: 'एक प्रश्न?', o: ['क', 'ख', 'ग', 'घ'], c: 0 }];
    const noSil = alignQuizSegments(oneQ, [], 8.0);
    assert.strictEqual(noSil.ok, false);
    assert.strictEqual(noSil.segs.length, 1);
    assert.strictEqual(noSil.segs[0].ae, 8.0);
  });

  await test('computeAutoSpeed matches autoSpd formula', async () => {
    assert.strictEqual(computeAutoSpeed(50, 60), 1.0);
    assert.strictEqual(computeAutoSpeed(70, 60), 1.19);
    assert.strictEqual(computeAutoSpeed(200, 60), 2.5);
    assert.strictEqual(computeAutoSpeed(200, 60, { maxSpeed: 1.35 }), 1.35);
    assert.strictEqual(computeAutoSpeed(120, 0), 1.0);
  });

  await test('AIVideoGenerator.generateSinglePassQuizAudio makes 1 TTS call and writes aligned _durations.json', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp_quiz_gen_'));
    try {
      const gen = new AIVideoGenerator({});
      let ttsCalls = 0;
      gen.generateTTSAudio = async (text, outPath) => {
        ttsCalls++;
        const pcm = buildSyntheticPcm([
          // Intro
          { type: 'tone', durationSec: 1.5 },
          { type: 'silence', durationSec: 0.5 },
          // Q1
          { type: 'tone', durationSec: 2.2 },
          { type: 'silence', durationSec: 0.45 },
          { type: 'tone', durationSec: 2.0 },
          { type: 'silence', durationSec: 0.6 },
          // Q2
          { type: 'tone', durationSec: 2.3 },
          { type: 'silence', durationSec: 0.45 },
          { type: 'tone', durationSec: 2.6 },
        ]);
        const pcmFile = outPath + '.pcm';
        fs.writeFileSync(pcmFile, pcm);
        await ffmpeg.runFFmpeg(['-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', pcmFile, outPath]);
        fs.unlinkSync(pcmFile);
        gen.lastNarrationResult = { status: 'ready', provider: 'gemini', model: 'mock-gemini-tts', simulated: false };
        return outPath;
      };

      const script = {
        title: 'Top 2 GK Quiz',
        isShort: true,
        hook: { text: 'दम है तो दो में से दो सही करके दिखाओ!' },
        quiz: {
          isShort: true,
          language: 'hi',
          subject: 'GK',
          subjectHindi: 'सामान्य ज्ञान',
          questions: [
            { number: 1, question: 'भारत की राजधानी क्या है?', options: ['मुंबई', 'नई दिल्ली', 'कोलकाता', 'चेन्नई'], answerIndex: 1 },
            { number: 2, question: 'सूर्य के सबसे निकट ग्रह कौन सा है?', options: ['शुक्र', 'बुध', 'मंगल', 'शनि'], answerIndex: 1 },
          ],
          voiceScript: 'दम है तो दो में से दो सही करके दिखाओ!\n\nभारत की राजधानी क्या है?\nइसका सही जवाब है— नई दिल्ली।\n\nसूर्य के सबसे निकट ग्रह कौन सा है?\nसवाल नंबर दो का सही जवाब आप कमेंट बॉक्स में बताइए।',
        },
      };

      const outMp3 = path.join(tmpDir, 'master.mp3');
      const res = await gen.generateQuizAudio(script, outMp3);

      assert.strictEqual(ttsCalls, 1, 'Expected single-pass TTS to call generateTTSAudio exactly ONCE');
      assert.strictEqual(res.singlePass, true);
      assert(fs.existsSync(outMp3) && fs.statSync(outMp3).size > 1000);
      assert(fs.existsSync(res.durationsPath));
      assert.strictEqual(res.slideDurations.length, 5, 'Expected 1 intro + 2*2 = 5 slide durations');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  await test('FacebookVideoMaker.createMultiQuestionReel uses single-pass audio with 1 TTS call', async () => {
    const maker = new FacebookVideoMaker();
    let ttsCalls = 0;
    const mockAiGen = {
      generateTTSAudio: async (text, outPath) => {
        ttsCalls++;
        const pcm = buildSyntheticPcm([
          { type: 'tone', durationSec: 2.2 },
          { type: 'silence', durationSec: 0.45 },
          { type: 'tone', durationSec: 2.0 },
          { type: 'silence', durationSec: 0.6 },
          { type: 'tone', durationSec: 2.3 },
          { type: 'silence', durationSec: 0.45 },
          { type: 'tone', durationSec: 2.6 },
        ]);
        const pcmFile = outPath + '.pcm';
        fs.writeFileSync(pcmFile, pcm);
        await ffmpeg.runFFmpeg(['-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', pcmFile, outPath]);
        fs.unlinkSync(pcmFile);
        return outPath;
      },
    };
    maker._getAIVideoGenerator = () => mockAiGen;

    const items = [
      {
        id: 'q1',
        title: 'GK Test',
        topic: 'सामान्य ज्ञान',
        question: 'भारत की राजधानी क्या है?',
        options: [
          { letter: 'A', text: 'मुंबई' },
          { letter: 'B', text: 'नई दिल्ली' },
          { letter: 'C', text: 'कोलकाता' },
          { letter: 'D', text: 'चेन्नई' },
        ],
        correctOption: 'B',
        answerText: 'नई दिल्ली',
      },
      {
        id: 'q2',
        title: 'GK Test',
        topic: 'सामान्य ज्ञान',
        question: 'सूर्य के सबसे निकट ग्रह कौन सा है?',
        options: [
          { letter: 'A', text: 'शुक्र' },
          { letter: 'B', text: 'बुध' },
          { letter: 'C', text: 'मंगल' },
          { letter: 'D', text: 'शनि' },
        ],
        correctOption: 'B',
        answerText: 'बुध',
      },
    ];

    const mp4Path = await maker.createMultiQuestionReel(items, {
      voiceScript: 'भारत की राजधानी क्या है?\nइसका सही जवाब है— नई दिल्ली।\n\nसूर्य के सबसे निकट ग्रह कौन सा है?\nसवाल नंबर दो का सही जवाब आप कमेंट बॉक्स में बताइए।',
    });

    try {
      assert.strictEqual(ttsCalls, 1, 'Expected createMultiQuestionReel to call TTS exactly ONCE');
      assert(fs.existsSync(mp4Path) && fs.statSync(mp4Path).size > 5000);
      const dur = await ffmpeg.getMediaDuration(mp4Path);
      assert(dur > 8 && dur < 15, `Expected ~10.6s video, got ${dur}s`);
    } finally {
      if (fs.existsSync(mp4Path)) fs.unlinkSync(mp4Path);
    }
  });

  await test('normalizeQuestionItem matches answerText when option index/letter is omitted', async () => {
    const q = normalizeQuestionItem({
      question: 'भारत की राजधानी क्या है?',
      options: [{ text: 'मुंबई' }, { text: 'नई दिल्ली' }, { text: 'कोलकाता' }, { text: 'चेन्नई' }],
      answerText: 'नई दिल्ली',
    });
    assert.strictEqual(q.c, 1);
  });

  await test('generateVoiceScriptWithGemini strips unwanted greeting block without dropping last question', async () => {
    const mockAi = {
      model: 'gemini-3.5-flash',
      isAvailable: () => true,
      generateText: async () => [
        'नमस्कार दोस्तों, आज के प्रश्न:',
        '',
        'भारत की राजधानी क्या है?\nइसका सही जवाब है— नई दिल्ली।',
        '',
        'सूर्य के सबसे निकट ग्रह कौन सा है?\nइसका सही जवाब है— बुध।',
      ].join('\n'),
    };
    const out = await generateVoiceScriptWithGemini([
      { q: 'भारत की राजधानी क्या है?', o: ['मुंबई', 'नई दिल्ली', 'कोलकाता', 'चेन्नई'], c: 1 },
      { q: 'सूर्य के सबसे निकट ग्रह कौन सा है?', o: ['शुक्र', 'बुध', 'मंगल', 'शनि'], c: 1 },
    ], mockAi);
    assert(!out.includes('नमस्कार दोस्तों'));
    assert(out.includes('सूर्य के सबसे निकट ग्रह कौन सा है?'));
    assert(out.includes('इसका सही जवाब है— बुध।'));
  });

  await test('segmentsToSlideDurations preserves total duration when introEnd is carved from segs[0]', async () => {
    const segs = [
      { qs: 0, qe: 3.5, an: 4.8, ae: 6.5 },
      { qs: 6.5, qe: 9.0, an: 10.3, ae: 12.6 },
    ];
    const durs = segmentsToSlideDurations(segs, 1.0, { introEnd: 1.5 });
    assert.strictEqual(durs.length, 5);
    const total = durs.reduce((a, b) => a + b, 0);
    assert(Math.abs(total - 12.6) < 0.05, `Expected total ~12.6s without intro inflation, got ${total}`);
  });

  console.log(`\n════════════════════════════════════════════════════════════`);
  console.log(`📊 Test Summary: Passed ${passed}/12 tests!`);
  console.log(`════════════════════════════════════════════════════════════`);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
