import { QuizQuestion, QuizDifficulty } from '@/types';

/**
 * VoiceScriptFormatter - Port of utils/quiz-narration.js with 18 strict rules
 * Generates Hindi voice-over scripts for quiz videos
 */

// Hindi number words (from quiz-narration.js)
const HINDI_UNITS = [
  'शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ',
  'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस',
  'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस',
  'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस',
  'चालीस', 'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास',
  'पचास', 'इक्यावन', 'बावन', 'तिरेपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ',
  'साठ', 'इकसठ', 'बासठ', 'तिरेसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सरसठ', 'अड़सठ', 'उनहत्तर',
  'सत्तर', 'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उनासी',
  'अस्सी', 'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अट्ठासी', 'नवासी',
  'नब्बे', 'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पंचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे',
] as const;

const HINDI_SCALE_WORDS = new Set(['सौ', 'हज़ार', 'हजार', 'लाख', 'करोड़']);

const HINDI_NUM_VARIANTS: Record<string, number> = {
  'शून्य': 0, 'सिफर': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4,
  'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9,
  'दस': 10, 'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14,
  'पंद्रह': 15, 'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19,
  'बीस': 20, 'इक्कीस': 21, 'बाईस': 22, 'तेईस': 23, 'चौबीस': 24,
  'पच्चीस': 25, 'छब्बीस': 26, 'सत्ताईस': 27, 'अट्ठाईस': 28,
  'उनतीस': 29, 'तीस': 30, 'इकतीस': 31, 'बत्तीस': 32,
  'तैंतीस': 33, 'चौंतीस': 34, 'पैंतीस': 35, 'छत्तीस': 36, 'सैंतीस': 37,
  'अड़तीस': 38, 'उनतालीस': 39, 'चालीस': 40, 'इकतालीस': 41, 'बयालीस': 42,
  'तैंतालीस': 43, 'चवालीस': 44, 'पैंतालीस': 45, 'छियालीस': 46, 'सैंतालीस': 47,
  'अड़तालीस': 48, 'उनचास': 49, 'पचास': 50, 'इक्यावन': 51, 'बावन': 52,
  'तिरेपन': 53, 'चौवन': 54, 'पचपन': 55, 'छप्पन': 56, 'सत्तावन': 57,
  'अट्ठावन': 58, 'उनसठ': 59, 'साठ': 60, 'इकसठ': 61, 'बासठ': 62,
  'तिरेसठ': 63, 'चौंसठ': 64, 'पैंसठ': 65, 'छियासठ': 66, 'सरसठ': 67,
  'अड़सठ': 68, 'उनहत्तर': 69, 'सत्तर': 70, 'इकहत्तर': 71, 'बहत्तर': 72,
  'तिहत्तर': 73, 'चौहत्तर': 74, 'पचहत्तर': 75, 'छिहत्तर': 76, 'सतहत्तर': 77,
  'अठहत्तर': 78, 'उनासी': 79, 'अस्सी': 80, 'इक्यासी': 81, 'बयासी': 82,
  'तिरासी': 83, 'चौरासी': 84, 'पचासी': 85, 'छियासी': 86, 'सत्तासी': 87,
  'अट्ठासी': 88, 'नवासी': 89, 'नब्बे': 90, 'इक्यानवे': 91, 'बानवे': 92,
  'तिरानवे': 93, 'चौरानवे': 94, 'पंचानवे': 95, 'छियानवे': 96, 'सत्तानवे': 97,
  'अट्ठानवे': 98, 'निन्यानवे': 99,
};

/**
 * Converts a number to Hindi words (Rule 18)
 */
export function numberToHindiWords(num: number): string {
  if (num < 100) return HINDI_UNITS[num] || num.toString();
  if (num < 1000) {
    const h = Math.floor(num / 100);
    const r = num % 100;
    return `${HINDI_UNITS[h] || h} सौ${r > 0 ? ` ${numberToHindiWords(r)}` : ''}`;
  }
  if (num < 1100) return `एक हज़ार${num % 1000 > 0 ? ` ${numberToHindiWords(num % 1000)}` : ''}`;
  if (num < 2000) {
    const c = Math.floor(num / 100);
    const r = num % 100;
    return `${HINDI_UNITS[c] || c} सौ${r > 0 ? ` ${numberToHindiWords(r)}` : ''}`;
  }
  if (num < 100000) {
    const th = Math.floor(num / 1000);
    const rem = num % 1000;
    const thWord = `${numberToHindiWords(th)} हज़ार`;
    return rem === 0 ? thWord : `${thWord} ${numberToHindiWords(rem)}`;
  }
  if (num < 10000000) {
    const lk = Math.floor(num / 100000);
    const rem = num % 100000;
    const lkWord = `${numberToHindiWords(lk)} लाख`;
    return rem === 0 ? lkWord : `${lkWord} ${numberToHindiWords(rem)}`;
  }
  if (num < 1000000000) {
    const cr = Math.floor(num / 10000000);
    const rem = num % 10000000;
    const crWord = `${numberToHindiWords(cr)} करोड़`;
    return rem === 0 ? crWord : `${crWord} ${numberToHindiWords(rem)}`;
  }
  return num.toString();
}

/**
 * Converts all numbers in text to Hindi words (Rule 18)
 */
export function convertNumbersInText(text: string): string {
  return text.replace(/\d+/g, (match) => {
    const num = parseInt(match, 10);
    return isNaN(num) ? match : numberToHindiWords(num);
  });
}

/**
 * Cleans question text (Rules 1, 3)
 */
export function cleanQuestionText(raw: string): string {
  let text = raw.trim();
  // Strip leading question numbers
  text = text.replace(/^(?:\((?:[0-9]+|[०-९]+)\)|(?:प्रश्न|सवाल|Question|Q)\s*(?:[0-9]+|[०-९]+)[\.\:\-\)।]?|(?:[0-9]+|[०-९]+)[\.\:\-\)।])\s*/, '');
  // Strip existing narration prefix
  text = text.replace(/^(?:आपका\s+(?:पहला|अगला|आखिरी)\s+सवाल\s+है[\—\-\:\s]*)/, '');
  // Strip trailing thinking/countdown words
  text = text.replace(/\s*(?:सोचिए|सोचें|आपका समय शुरू होता है|समय शुरू होता है|समय समाप्त|काउंटडाउन|countdown|time's up)[\s\S]*$/, '');
  // Strip trailing option lists
  text = text.replace(/\s*(?:(?:विकल्प\s*)?[A-Da-d][\)\.\:\-]|(?:\([A-Da-d]\)))\s+[\s\S]*$/, '');
  // Strip trailing punctuation
  text = text.replace(/[\?\.।]+$/, '').trim();
  return text;
}

/**
 * Cleans answer text (Rules 2, 8)
 */
export function cleanAnswerText(raw: string): string {
  let text = raw.trim();
  // Strip existing narration prefix
  text = text.replace(/^(?:इसका\s+सही\s+(?:जवाब|उत्तर)\s+है[\—\-\:\s]*|(?:सही\s+)?(?:उत्तर|जवाब)[\s\:\-\.]*)/, '');
  // Strip leading option letters
  text = text.replace(/^(?:(?:विकल्प\s*)?[A-Da-d][\)\.\:\-]|(?:\([A-Da-d]\)))\s*/, '');
  // Strip trailing thinking/countdown
  text = text.replace(/\s*(?:सोचिए|समय समाप्त|countdown|time's up)[\s\S]*$/, '');
  // Strip trailing explanation (Rule 8: no extra explanation)
  text = text.replace(/\s*(?:[—–]|(?:\s+[-]))\s*[\s\S]*$/, '');
  // Strip trailing punctuation
  text = text.replace(/[\.।]+$/, '').trim();
  return text;
}

/**
 * Generates question narration line (Rules 14, 15, 16)
 */
export function questionNarration(
  question: QuizQuestion,
  index: number,
  total: number,
  language: string = 'hi'
): string {
  const text = cleanQuestionText(question.question);
  if (!text) return '';

  if (language === 'hi') {
    const convertedText = convertNumbersInText(text) + '?';
    if (index === 0) return `आपका पहला सवाल है— ${convertedText}`;
    if (index === total - 1 && total > 1) return `आपका आखिरी सवाल है— ${convertedText}`;
    return `आपका अगला सवाल है— ${convertedText}`;
  }

  const convertedText = text + '?';
  if (index === 0) return `Your first question is— ${convertedText}`;
  if (index === total - 1 && total > 1) return `Your last question is— ${convertedText}`;
  return `Your next question is— ${convertedText}`;
}

/**
 * Generates answer narration line (Rules 4, 5)
 */
export function answerNarration(question: QuizQuestion, language: string = 'hi'): string {
  let rawAnswer = '';
  if (question.answerIndex >= 0 && question.answerIndex < question.options.length) {
    rawAnswer = question.options[question.answerIndex];
  } else if (question.explanation) {
    rawAnswer = question.explanation;
  }

  const text = cleanAnswerText(rawAnswer);
  if (!text) return '';

  const explanation = question.explanation ? convertNumbersInText(question.explanation) : '';
  const formattedExplanation = explanation && language === 'hi' 
    ? (explanation.endsWith('।') || explanation.endsWith('.') ? explanation : `${explanation}।`)
    : explanation && language !== 'hi'
    ? (explanation.endsWith('.') ? explanation : `${explanation}.`)
    : '';

  if (language === 'hi') {
    const convertedText = convertNumbersInText(text) + '।';
    const base = `इसका सही जवाब है— ${convertedText}`;
    return formattedExplanation ? `${base} ${formattedExplanation}` : base;
  }

  const convertedText = text + '.';
  const base = `The correct answer is— ${convertedText}`;
  return formattedExplanation ? `${base} ${formattedExplanation}` : base;
}

/**
 * Generates intro narration
 */
export function introNarration(subject: string = 'सामान्य ज्ञान', count: number = 10, language: string = 'hi'): string {
  if (language === 'hi') {
    const countWords = numberToHindiWords(count);
    return `आज हम देखेंगे ${subject} के टॉप ${countWords} महत्वपूर्ण प्रश्न।`;
  }
  return `Today we will look at top ${count} important ${subject} questions.`;
}

/**
 * Formats the complete strict quiz script enforcing all 18 rules
 */
export function formatQuizScript(
  questions: QuizQuestion[],
  language: string = 'hi',
  options: {
    includeIntro?: boolean;
    introText?: string;
    commentChallengeLast?: boolean;
  } = {}
): string {
  if (questions.length === 0) return '';

  const blocks: string[] = [];
  const total = questions.length;
  const { includeIntro = true, introText = '', commentChallengeLast = false } = options;

  // Intro
  if (includeIntro) {
    const intro = introText || introNarration('सामान्य ज्ञान', total, language);
    blocks.push(intro);
  }

  // Questions
  for (let index = 0; index < total; index++) {
    const question = questions[index];
    const qLine = questionNarration(question, index, total, language);
    const aLine = answerNarration(question, language);

    // Handle comment challenge last question
    if (commentChallengeLast && index === total - 1 && total > 1) {
      const qNumWord = numberToHindiWords(index + 1);
      const challengeLine = `सवाल नंबर ${qNumWord} का सही जवाब आप कमेंट बॉक्स में बताइए।`;
      blocks.push(`${qLine}\n${challengeLine}`);
    } else if (qLine && aLine) {
      blocks.push(`${qLine}\n${aLine}`);
    } else if (qLine) {
      blocks.push(qLine);
    }
  }

  return blocks.join('\n\n');
}

/**
 * Formats short quiz script for rapid-fire format (Shorts/Reels)
 */
export function formatShortQuizScript(
  questions: QuizQuestion[],
  language: string = 'hi',
  options: {
    hook?: string;
    cta?: string;
  } = {}
): string {
  const lines: string[] = [];
  const count = Math.max(3, questions.length);
  const countWords = language === 'hi' ? numberToHindiWords(count) : count.toString();

  // High-retention opening hook (First 2 seconds)
  const hook = options.hook || (language === 'hi'
    ? `दम है तो ${countWords} में से दो सही करके दिखाओ!`
    : `Can you get 2 out of ${count} right? Let's test your knowledge!`);
  lines.push(hook);
  lines.push('');

  // Question & Answer cycles
  for (let index = 0; index < questions.length; index++) {
    const question = questions[index];
    const isLast = index === questions.length - 1;

    // Question
    const qText = cleanQuestionText(question.question);
    if (qText) {
      const convertedQ = language === 'hi' ? convertNumbersInText(qText) : qText;
      lines.push(`${convertedQ}?`);
    }

    if (isLast) {
      // Comment challenge for last question
      const challenge = language === 'hi'
        ? `सवाल नंबर ${numberToHindiWords(index + 1)} का जवाब कमेंट में दें!`
        : `Give your answer for question ${index + 1} in the comments!`;
      lines.push(challenge);
    } else {
      // Answer
      let rawAnswer = '';
      if (question.answerIndex >= 0 && question.answerIndex < question.options.length) {
        rawAnswer = question.options[question.answerIndex];
      }
      const aText = cleanAnswerText(rawAnswer);
      if (aText) {
        const convertedA = language === 'hi' ? convertNumbersInText(aText) : aText;
        lines.push(language === 'hi' ? `${convertedA}।` : `${convertedA}.`);
      }
    }
    lines.push('');
  }

  // High-converting closing CTA
  const cta = options.cta || (language === 'hi'
    ? 'पूरे टेस्ट और फ्री पीडीएफ के लिए नीचे दिए गए रिलेटेड वीडियो पर क्लिक करें और सब्सक्राइब करें!'
    : 'Tap the related video below for the complete test and subscribe to ExamIQ Bharat!');
  lines.push(cta);

  return lines.join('\n');
}

/**
 * Estimates speech duration in seconds
 */
export function estimateSpeechDuration(text: string, language: string = 'hi'): number {
  const str = text.trim();
  if (!str) return 0;

  const words = str.split(/\s+/).filter(w => w.length > 0).length;
  const sentenceCount = (str.match(/[।\.\?!]/g) || []).length;
  const shortPauseCount = (str.match(/[,:;—]/g) || []).length;

  const secondsPerWord = language === 'en' ? 0.42 : 0.48;
  const sentencePause = language === 'en' ? 0.50 : 0.60;
  const shortPause = language === 'en' ? 0.20 : 0.30;

  return Math.max(1.5, words * secondsPerWord + sentenceCount * sentencePause + shortPauseCount * shortPause);
}

/**
 * Word count helper
 */
export function wordCount(text: string): number {
  return text.split(/\s+/).filter(w => w.length > 0).length;
}

/**
 * Parse compound Hindi number (private helper)
 */
function parseCompoundHindiNumber(tokens: string[]): number | null {
  let total = 0;
  let current = 0;
  for (const token of tokens) {
    if (token === 'करोड़') {
      current = (current || 1) * 10000000;
      total += current;
      current = 0;
    } else if (token === 'लाख') {
      current = (current || 1) * 100000;
      total += current;
      current = 0;
    } else if (token === 'हज़ार' || token === 'हजार') {
      current = (current || 1) * 1000;
      total += current;
      current = 0;
    } else if (token === 'सौ') {
      current = (current || 1) * 100;
    } else if (HINDI_NUM_VARIANTS[token] !== undefined) {
      current += HINDI_NUM_VARIANTS[token];
    } else {
      return null;
    }
  }
  return total + current;
}

/**
 * Convert Hindi words to numbers (for on-screen display)
 */
export function hindiWordsToNumbers(text: string): string {
  if (!text) return '';
  
  const parts = text.split(/([^\p{L}\p{M}\p{N}]+)/u);
  const result: string[] = [];
  let numTokens: string[] = [];

  const flushNum = () => {
    if (numTokens.length > 0) {
      const parsed = parseCompoundHindiNumber(numTokens);
      if (parsed !== null) {
        result.push(parsed.toString());
      } else {
        result.push(numTokens.join(' '));
      }
      numTokens = [];
    }
  };

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const isNumWord = HINDI_NUM_VARIANTS[part] !== undefined || HINDI_SCALE_WORDS.has(part);

    if (isNumWord) {
      numTokens.push(part);
    } else if (/^\s+$/.test(part) && numTokens.length > 0) {
      let nextIsNum = false;
      for (let j = i + 1; j < parts.length; j++) {
        if (!parts[j] || /^\s+$/.test(parts[j])) continue;
        if (HINDI_NUM_VARIANTS[parts[j]] !== undefined || HINDI_SCALE_WORDS.has(parts[j])) {
          nextIsNum = true;
        }
        break;
      }
      if (nextIsNum) continue;
      flushNum();
      result.push(part);
    } else {
      flushNum();
      result.push(part);
    }
  }
  flushNum();
  return result.join('');
}

/**
 * Detects corrupted Devanagari text
 */
export function isCorruptedDevanagari(text: string): boolean {
  const str = (text || '').trim();
  if (!str) return false;

  // Spaced-out single Devanagari consonants
  if (/(?:^|\s)[\u0905-\u0939](\s+[\u0905-\u0939]){2,}(?:\s|$)/.test(str)) return true;

  // High ratio of bare single Devanagari consonants
  const words = str.split(/\s+/).filter(Boolean);
  const bareConsonants = words.filter(w => /^[\u0905-\u0939]$/.test(w) && w !== 'व' && w !== 'न').length;
  if (words.length >= 3 && bareConsonants >= 2 && (bareConsonants / words.length) >= 0.3) return true;

  // Many consonants but zero matras
  const devanagariConsonants = (str.match(/[\u0905-\u0939]/g) || []).length;
  const matras = (str.match(/[\u093E-\u094C\u0962\u0963]/g) || []).length;
  if (devanagariConsonants >= 12 && matras === 0) return true;

  return false;
}

export const voiceScriptFormatter = {
  formatQuizScript,
  formatShortQuizScript,
  isCorruptedDevanagari,
};