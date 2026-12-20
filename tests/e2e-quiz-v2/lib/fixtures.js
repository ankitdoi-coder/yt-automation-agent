'use strict';

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

const USER_UPLOADED_DIR = 'C:/Users/hp/.gemini/antigravity/brain/005d60e2-9c1f-4706-b6b8-331dfa28d106/.user_uploaded';

const REFERENCE_IMAGES = Object.freeze({
  userUploadedDir: USER_UPLOADED_DIR,
  imageB: `${USER_UPLOADED_DIR}/media_1795689548715_9fcbebed.jpg`,
  imageC: `${USER_UPLOADED_DIR}/media_1795689547162_995eebba.jpg`,
  cleanGlobe: `${USER_UPLOADED_DIR}/media_1795689582073_1cdee3db.jpg`,
  repoQuestionRef: path.join(REPO_ROOT, 'quiz-renderer', 'tests', 'reference', 'question.png'),
  repoAnswerRef: path.join(REPO_ROOT, 'quiz-renderer', 'tests', 'reference', 'answer.png'),
});

// Valid 8x8 solid deep-blue PNG encoded as a data URI for offline backgroundDataUri testing.
const LOCAL_BG_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAD0lEQVR4nGNg+M+ABzChSAF3CwH5qQ1t1AAAAABJRU5ErkJggg==';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// Exact IMAGE B & IMAGE C reference fixture
const REFERENCE_CANONICAL_ITEM = Object.freeze({
  subject: 'Bhugol',
  subjectSub: '(Geography)',
  part: '1/2',
  qNo: 1,
  question: 'विश्व का **सबसे बड़ा** महाद्वीप कौन सा है?',
  options: ['अफ्रीका', 'एशिया', 'उत्तरी अमेरिका', 'अंटार्कटिका'],
  answerIndex: 1,
  explanation:
    'एशिया पृथ्वी का **सबसे बड़ा** महाद्वीप है, जिसका क्षेत्रफल लगभग **44.58 करोड़** वर्ग किमी है, जो कुल भुमि का लगभग **29.5%** हिस्सा है।',
});

// Schema 1: YT script.quiz item (from utils/ai-video-generator.js / script-writer-agent)
const SCHEMA_YT_SCRIPT_QUIZ = Object.freeze({
  title: 'भारतीय संविधान Part 2 | Top MCQs #shorts',
  isShort: true,
  subject: 'Polity',
  subjectHindi: 'भारतीय संविधान',
  partNumber: 2,
  language: 'hi',
  hook: { text: 'दम है तो 3 में से 2 सही करके दिखाओ!' },
  quiz: {
    subject: 'Polity',
    subjectHindi: 'भारतीय संविधान',
    partNumber: 2,
    isShort: true,
    questions: [
      {
        number: 1,
        question: 'भारतीय संविधान का **मौलिक अधिकार** किस देश के संविधान से लिया गया है?',
        options: ['ब्रिटेन', 'अमेरिका', 'आयरलैंड', 'कनाडा'],
        answerIndex: 1,
        correct_index: 1,
        answer: 'अमेरिका',
        explanation: 'मौलिक अधिकार (भाग 3, अनुच्छेद 12-35) **संयुक्त राज्य अमेरिका** के संविधान से प्रेरित हैं।',
      },
    ],
  },
});

// Schema 2: Daily Shorts runs/2026-11-18/quiz.json item
function getDailyShortsFullQuiz() {
  const quizPath = path.join(REPO_ROOT, 'runs', '2026-11-18', 'quiz.json');
  return JSON.parse(fs.readFileSync(quizPath, 'utf8'));
}

function getDailyShorts3QSlice() {
  const full = getDailyShortsFullQuiz();
  return {
    ...full,
    title: 'Static GK Part 2 | Top 3 MCQs #shorts',
    totalQuestions: 3,
    targetDurationSeconds: 22,
    hook: 'दम है तो 3 में से 2 सही करके दिखाओ!',
    questions: full.questions.slice(0, 3).map((q, idx) => ({ ...q, number: idx + 1 })),
  };
}

// Schema 3: questions.json item
const SCHEMA_QUESTIONS_JSON = Object.freeze({
  title: 'भारतीय राजव्यवस्था',
  part: 1,
  q: 'राष्ट्रपति को संसद के किसी भी सदन को संबोधित करने का अधिकार किस अनुच्छेद में है?',
  options: ['अनुच्छेद 86', 'अनुच्छेद 85', 'अनुच्छेद 87', 'अनुच्छेद 88'],
  correct: 'A',
});

// Schema 4: FB ContentVault item (geo_batch / pol_batch shape, zero imagePrompt)
const SCHEMA_FB_CONTENT_VAULT = Object.freeze({
  id: 'e2e_geo_01',
  category: 'geopolitics',
  topic: 'भू-राजनीति (Geopolitics)',
  hookBar: 'हर नागरिक को यह पता होना चाहिए',
  title: 'दुनिया में सबसे ज्यादा परमाणु हथियार किसके पास हैं?',
  question: 'दुनिया में सबसे ज्यादा परमाणु हथियार (Nuclear Weapons) किस देश के पास हैं?',
  questionLines: [
    '1. दुनिया में सबसे ज्यादा',
    'परमाणु हथियार किस देश',
    'के पास हैं?',
  ],
  options: [
    { letter: 'A', text: 'रूस' },
    { letter: 'B', text: 'चीन' },
    { letter: 'C', text: 'उत्तर कोरिया' },
    { letter: 'D', text: 'अमेरिका' },
  ],
  correctOption: 'A',
  answerText: 'A) रूस (लगभग 5,580 परमाणु हथियार)',
  voiceQuestion: 'दुनिया में सबसे ज्यादा परमाणु हथियार किस देश के पास हैं?',
  voiceTimer: 'सोचने के लिए 3 सेकंड!',
  voiceCommentChallenge: 'कमेंट में सही उत्तर बताएं!',
  voiceAnswer: 'सही जवाब है ऑप्शन A, रूस!',
  explanation: 'SIPRI रिपोर्ट के अनुसार **रूस** दुनिया का सबसे बड़ा परमाणु शक्ति संपन्न देश है।',
  tags: ['#ExamIQ', '#Geopolitics'],
});

function getRepoFbVaultItems(count = 3) {
  const geo = require(path.join(REPO_ROOT, 'facebook', 'data', 'geo_batch.js'));
  const pol = require(path.join(REPO_ROOT, 'facebook', 'data', 'pol_batch.js'));
  const combined = [...geo.slice(0, 2), ...pol.slice(0, 2)].slice(0, count);
  return combined.map((item) => {
    const c = clone(item);
    delete c.imagePrompt;
    return c;
  });
}

// Boundary: ~150-char Hindi question
const BOUNDARY_LONG_QUESTION_150 = Object.freeze({
  subject: 'Itihas',
  subjectSub: '(Modern India)',
  part: '3/5',
  qNo: 12,
  question:
    'भारतीय राष्ट्रीय कांग्रेस के **1929 के लाहौर अधिवेशन** में, जिसकी अध्यक्षता पंडित जवाहरलाल नेहरू ने की थी, किस ऐतिहासिक प्रस्ताव को सर्वसम्मति से पारित किया गया था?',
  options: ['असहयोग आंदोलन प्रस्ताव', 'पूर्ण स्वराज संकल्प', 'भारत छोड़ो प्रस्ताव', 'सविनय अवज्ञा समझौता'],
  answerIndex: 1,
  explanation:
    '31 दिसंबर 1929 को रावी नदी के तट पर **पूर्ण स्वराज** का ऐतिहासिक प्रस्ताव पारित हुआ और 26 जनवरी 1930 को प्रथम स्वतंत्रता दिवस मनाया गया।',
});

// Boundary: ~350-char explanation
const BOUNDARY_LONG_EXPLANATION_350 = Object.freeze({
  subject: 'Vigyan',
  subjectSub: '(Biology)',
  part: '2/4',
  qNo: 5,
  question: 'मानव शरीर की सबसे बड़ी ग्रंथि और पाचन में सहायक अंग कौन सा है?',
  options: ['अग्न्याशय', 'यकृत (Liver)', 'थायरॉइड ग्रंथि', 'पीयूष ग्रंथि'],
  answerIndex: 1,
  explanation:
    'मानव शरीर की सबसे बड़ी आंतरिक ग्रंथि **यकृत (Liver)** है जिसका औसत वजन लगभग 1.5 किलोग्राम होता है। यह लगातार **पित्त रस (Bile Juice)** का स्राव करता है जो वसा के पायसीकरण में मदद करता है। इसके अतिरिक्त यह ग्लाइकोजन के रूप में ऊर्जा संचित रखता है, विषैले पदार्थों को निष्क्रिय करता है और आवश्यक प्लाज्मा प्रोटीन का निर्माण भी करता है।',
});

// Boundary: >600-char extreme explanation with Hindi '।' and ASCII '.' boundaries
const BOUNDARY_EXTREME_EXPLANATION_650 = Object.freeze({
  subject: 'Samvidhan',
  subjectSub: '(Polity)',
  part: '4/4',
  qNo: 9,
  question: 'भारतीय संविधान के किस अनुच्छेद के अंतर्गत सर्वोच्च न्यायालय को अभिलेख न्यायालय घोषित किया गया है?',
  options: ['अनुच्छेद 124', 'अनुच्छेद 129', 'अनुच्छेद 136', 'अनुच्छेद 143'],
  answerIndex: 1,
  explanation:
    'भारतीय संविधान का **अनुच्छेद 129** सर्वोच्च न्यायालय को अभिलेख न्यायालय (Court of Record) का दर्जा प्रदान करता है। इसके दो प्रमुख संवैधानिक निहितार्थ होते हैं जो न्यायिक व्यवस्था को सुदृढ़ बनाते हैं। प्रथम, सर्वोच्च न्यायालय के सभी निर्णय, कार्यवाहियाँ और आदेश शाश्वत स्मृति और साक्ष्य के रूप में सुरक्षित रखे जाते हैं। द्वितीय, इन अभिलेखों का साक्ष्य मूल्य प्रश्न से परे होता है और देश के किसी भी अधीनस्थ न्यायालय में इन पर आपत्ति नहीं की जा सकती. इसके अलावा अनुच्छेद 129 के तहत न्यायालय को अपनी **अवमानना (Contempt of Court)** के लिए दंड देने की अंतर्निहित शक्ति भी प्राप्त है। यह प्रावधान अनुच्छेद 215 के अंतर्गत उच्च न्यायालयों पर भी लागू होता है और न्यायपालिका की स्वतंत्रता सुनिश्चित करता है।',
});

// Boundary: tricky Hindi conjuncts & matras (क्ष, त्र, ज्ञ, ंँ, श्र, द्भ, ऋ)
const BOUNDARY_HINDI_CONJUNCTS = Object.freeze({
  subject: 'Bhasha',
  subjectSub: '(Devanagari)',
  part: '1/1',
  qNo: 4,
  question: 'निम्नलिखित में से **क्षत्रिय, त्रिशूल, ज्ञान, श्रृंखला, अद्भुत और ऋषि** शब्दों में संयुक्त व्यंजन व मात्राँ किस क्रम में हैं?',
  options: [
    'क्ष + त्र + ज्ञ (संयुक्त व्यंजन)',
    'श्र + द्भ + ऋ (मात्राएँ व आँखें)',
    'अं + अँ (अनुस्वार व चंद्रबिंदु)',
    'कँ + हँ + प्रज्ञा (विशिष्ट संयुक्ताक्षर)',
  ],
  answerIndex: 0,
  explanation:
    '**क्ष, त्र, ज्ञ और श्र** हिंदी वर्णमाला के चार प्रमुख संयुक्त व्यंजन हैं। **द्भ** (अद्भुत), **ऋ** (ऋषि) तथा अनुस्वार **ं** और चंद्रबिंदु **ँ** (ंँ) का सही समेकन देवनागरी प्रतिपादन की शुद्धता सिद्ध करता है।',
});

// Boundary: XSS / HTML / attribute injection payload + **highlight**
const BOUNDARY_XSS_HTML = Object.freeze({
  subject: '<script>window.__xss=1;alert(1)</script> & "Geo"',
  subjectSub: '<img src="https://evil.example.com/xss.png" onerror="alert(2)">',
  part: '1/2',
  qNo: 7,
  question: '<script>window.__xss=1;alert(1)</script><img src="https://evil.example.com/xss.png" onerror="alert(2)"> & "quoted" **हाइलाइट** क्या सुरक्षित है?',
  options: [
    '<b>Bold</b> & "quoted"',
    '<svg onload="window.__xss=1;alert(3)"> & \'single\'',
    'यहाँ **सुरक्षित** उत्तर है',
    'A < B & C > D',
  ],
  answerIndex: 2,
  explanation:
    '<script>window.__xss=1;alert("xss")</script><img src="https://evil.example.com/xss.png" onerror="alert(2)"> & "quoted" **हाइलाइट** को पाठ के रूप में दिखना चाहिए।',
});

// Boundary: missing part & empty subjectSub
const BOUNDARY_MISSING_PART = Object.freeze({
  subject: 'भूगोल',
  subjectSub: '',
  qNo: 3,
  question: 'भारत की सबसे लंबी नदी कौन सी है?',
  options: ['यमुना', 'गोदावरी', 'गंगा', 'नर्मदा'],
  answerIndex: 2,
  explanation: '**गंगा नदी** की कुल लंबाई लगभग 2,525 किलोमीटर है और यह भारत की सबसे लंबी नदी है।',
});

// Boundary: long options forcing 1-line -> 2-line wrap
const BOUNDARY_OPTION_WRAP = Object.freeze({
  subject: 'Economics',
  subjectSub: '(Arthashastra)',
  part: '2/3',
  qNo: 8,
  question: 'भारत में मौद्रिक नीति समिति (MPC) का मुख्य वैधानिक उद्देश्य क्या निर्धारित किया गया है?',
  options: [
    'विकास को ध्यान में रखते हुए मूल्य स्थिरता एवं मुद्रास्फीति नियंत्रण बनाए रखना',
    'केवल केंद्र सरकार के राजकोषीय घाटे की प्रत्यक्ष भरपाई हेतु मुद्रा मुद्रण करना',
    'सभी सार्वजनिक क्षेत्र के वाणिज्यिक बैंकों के दैनिक प्रशासनिक कार्यों का संचालन करना',
    'विदेशी मुद्रा भंडार को केवल स्वर्ण आभूषणों के रूप में सुरक्षित परिवर्तित करना',
  ],
  answerIndex: 0,
  explanation: 'भारतीय रिजर्व बैंक अधिनियम 1934 के तहत **मूल्य स्थिरता** सुनिश्चित करना MPC का प्राथमिक लक्ष्य है।',
});

const BOUNDARY_INVALID_ANSWER_INDICES = Object.freeze([-1, 4, 'X', null, NaN]);

const BOUNDARY_MALFORMED_ITEMS = Object.freeze([
  null,
  {},
  { question: 'अधूरा प्रश्न?' },
  { question: 'केवल दो विकल्प?', options: ['क', 'ख'], answerIndex: 0 },
  { question: 'अमान्य इंडेक्स?', options: ['क', 'ख', 'ग', 'घ'], answerIndex: 9 },
]);

function get10QuestionBatch() {
  const base = [
    clone(REFERENCE_CANONICAL_ITEM),
    clone(BOUNDARY_LONG_QUESTION_150),
    clone(BOUNDARY_LONG_EXPLANATION_350),
    clone(BOUNDARY_HINDI_CONJUNCTS),
    clone(BOUNDARY_MISSING_PART),
    clone(BOUNDARY_OPTION_WRAP),
    {
      subject: 'History',
      subjectSub: '(Ancient)',
      part: '1/3',
      qNo: 7,
      question: 'सिंधु घाटी सभ्यता का प्रसिद्ध **विशाल स्नानागार** किस स्थल से प्राप्त हुआ था?',
      options: ['हड़प्पा', 'मोहनजोदड़ो', 'लोथल', 'कालीबंगा'],
      answerIndex: 1,
      explanation: 'मोहनजोदड़ो से **विशाल स्नानागार** (Great Bath) प्राप्त हुआ था, जो उत्कृष्ट जल निकासी का प्रमाण है।',
    },
    {
      subject: 'Science',
      subjectSub: '(Physics)',
      part: '2/3',
      qNo: 8,
      question: 'ध्वनि की तीव्रता (Loudness) मापने की मानक इकाई क्या है?',
      options: ['हर्ट्ज', 'डेसीबल', 'जूल', 'पास्कल'],
      answerIndex: 1,
      explanation: 'ध्वनि की तीव्रता **डेसीबल (dB)** में मापी जाती है जबकि आवृत्ति हर्ट्ज में मापी जाती है।',
    },
    {
      subject: 'Polity',
      subjectSub: '(Constitution)',
      part: '3/3',
      qNo: 9,
      question: 'भारत में **वित्त आयोग** का गठन किस अनुच्छेद के अंतर्गत किया जाता है?',
      options: ['अनुच्छेद 280', 'अनुच्छेद 315', 'अनुच्छेद 324', 'अनुच्छेद 352'],
      answerIndex: 0,
      explanation: 'राष्ट्रपति प्रत्येक पाँच वर्ष में **अनुच्छेद 280** के तहत वित्त आयोग का गठन करते हैं।',
    },
    {
      subject: 'Geography',
      subjectSub: '(India)',
      part: '1/2',
      qNo: 10,
      question: 'भारत का एकमात्र सक्रिय ज्वालामुखी **बैरन द्वीप** कहाँ स्थित है?',
      options: ['लक्षद्वीप', 'अंडमान और निकोबार', 'दमन व दीव', 'पुदुचेरी'],
      answerIndex: 1,
      explanation: '**बैरन द्वीप** अंडमान और निकोबार द्वीप समूह में स्थित दक्षिण एशिया का एकमात्र सक्रिय ज्वालामुखी है।',
    },
  ];
  return base.map((item, idx) => ({ ...item, qNo: idx + 1 }));
}

module.exports = {
  REPO_ROOT,
  REFERENCE_IMAGES,
  LOCAL_BG_DATA_URI,
  clone,
  REFERENCE_CANONICAL_ITEM,
  SCHEMA_YT_SCRIPT_QUIZ,
  SCHEMA_QUESTIONS_JSON,
  SCHEMA_FB_CONTENT_VAULT,
  getDailyShortsFullQuiz,
  getDailyShorts3QSlice,
  getRepoFbVaultItems,
  BOUNDARY_LONG_QUESTION_150,
  BOUNDARY_LONG_EXPLANATION_350,
  BOUNDARY_EXTREME_EXPLANATION_650,
  BOUNDARY_HINDI_CONJUNCTS,
  BOUNDARY_XSS_HTML,
  BOUNDARY_MISSING_PART,
  BOUNDARY_OPTION_WRAP,
  BOUNDARY_INVALID_ANSWER_INDICES,
  BOUNDARY_MALFORMED_ITEMS,
  get10QuestionBatch,
};
