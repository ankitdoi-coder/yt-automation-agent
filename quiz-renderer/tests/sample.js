const path = require('path');
const assert = require('assert');
const { renderQuizSlides, launch } = require('../index');

const outDir = path.join(__dirname, 'out');
const base = {
  subject: 'General Science',
  partLabel: 'भाग 2',
  seriesLabel: 'टॉप 30 MCQ',
  question: 'पौधों की पत्तियों से पानी का भाप के रूप में निकलना क्या कहलाता है?',
  options: ['श्वसन', 'वाष्पोत्सर्जन', 'प्रकाश संश्लेषण', 'परासरण'],
  answerIndex: 1,
  explanation: 'पौधों की पत्तियों से जल का वाष्प के रूप में निकलना वाष्पोत्सर्जन कहलाता है। यह रंध्रों द्वारा होता है।',
};

(async () => {
  const browser = await launch();
  try {
    // 1) reference render, all profiles
    for (const profile of ['shorts-9x16', 'feed-4x5', 'feed-1x1']) {
      await renderQuizSlides({ ...base, qNo: 1 }, { profile, outDir, prefix: `ref_${profile}`, browser });
    }
    // 2) dynamic question numbers: badge must read 1,2,3 (and 2-3 digits)
    for (const n of [1, 2, 3, 9, 10, 30, 99]) {
      const r = await renderQuizSlides(base, { qNo: n, outDir, prefix: `n${n}`, browser });
      assert.strictEqual(r.qNoText, String(n), `Expected badge "${n}", got "${r.qNoText}"`);
      console.log('badge ok', n);
    }
    // 3) stress: long question, long option, no part/series
    await renderQuizSlides(
      {
        ...base,
        qNo: 12,
        partLabel: '',
        seriesLabel: '',
        question: 'भारतीय संविधान के किस अनुच्छेद के अंतर्गत राष्ट्रपति को संसद के दोनों सदनों को संबोधित करने तथा उन्हें आहूत एवं सत्रावसान करने की शक्ति प्राप्त है, और यह शक्ति किस प्रकार प्रयुक्त होती है?',
        options: ['अनुच्छेद 85 और 87 के अंतर्गत संयुक्त बैठक', 'अनुच्छेद 108', 'अनुच्छेद 123', 'अनुच्छेद 352'],
      },
      { outDir, prefix: 'stress', browser }
    );
    // 4) globe fallback still works
    const g = await renderQuizSlides({ ...base, qNo: 5 }, { theme: 'globe', outDir, prefix: 'globe_fallback', browser });
    assert(Buffer.isBuffer(g.questionPng) && g.questionPng.length > 1000);
    console.log('globe fallback ok');
    console.log('done');
  } finally {
    await browser.close();
  }
})();
