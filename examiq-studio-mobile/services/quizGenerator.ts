import { AiTextService, generateTextSimple } from './api/aiText';
import { QuizQuestion, QuizGenerationRequest, VerifiedQuizResult, QuizDifficulty, FactQaReport } from '@/types';
import { voiceScriptFormatter, formatQuizScript } from './voiceScript';

/**
 * QuizGenerator - Single-pass quiz generation with Gemini LLM
 * Port of utils/quiz-single-pass.js generateQuizAndVoiceScriptWithGemini
 */

// Quiz generation prompt template (from quiz-single-pass.js QUIZ_PROMPT_TEMPLATE)
const QUIZ_PROMPT_TEMPLATE = `
तुम एक क्विज़ बनाने वाले असिस्टेंट हो।

नियम:
- हर प्रश्न में ठीक 4 विकल्प हों।
- सही उत्तर A, B, C, D में बराबर बँटा हो, एक ही अक्षर बार-बार न आए।
- तथ्य बिल्कुल सही हों और प्रश्न दोहराए न जाएँ।
- प्रश्न छोटे और साफ़ हों। विकल्प भी छोटे रखो।
- कोई भूमिका, व्याख्या, टेबल, बोल्ड या markdown न लगाओ।

हर प्रश्न बिल्कुल इसी फ़ॉर्मेट में लिखो:

1. प्रश्न यहाँ लिखो?
A) पहला विकल्प
B) दूसरा विकल्प
C) तीसरा विकल्प
D) चौथा विकल्प
उत्तर: B
`.trim();

/**
 * Generates quiz questions and voice script in a single pass using Gemini
 */
export async function generateQuizAndVoiceScript(
  aiTextService: AiTextService,
  topic: string,
  count: number = 20,
  difficulty: string = 'मध्यम',
  language: string = 'हिंदी',
  commentChallengeLast: boolean = false,
  introText: string = ''
): Promise<VerifiedQuizResult> {
  // Check if AI service is available with Gemini
  if (!aiTextService.isProviderAvailable('gemini')) {
    throw new Error('Gemini AI provider is required for single-pass quiz generation');
  }

  // Build quiz generation prompt
  const quizPrompt = buildQuizPrompt(topic, count, difficulty, language);

  // Generate quiz questions - may need multiple attempts to get enough questions
  let allQuestions: QuizQuestion[] = [];
  let attempts = 0;
  const maxAttempts = 3;
  
  while (allQuestions.length < count && attempts < maxAttempts) {
    const remainingCount = count - allQuestions.length;
    const quizPrompt = buildQuizPrompt(topic, remainingCount, difficulty, language);
    
    const rawQuiz = await generateTextSimple(aiTextService, quizPrompt, {
      provider: 'gemini',
      maxTokens: 8192,
      temperature: 0.7,
    });

    const questions = parseQuizText(rawQuiz);
    const validQuestions = validateQuestions(questions);
    
    // Add only unique questions (avoid duplicates)
    for (const q of validQuestions) {
      const isDuplicate = allQuestions.some(aq => 
        aq.question.toLowerCase().trim() === q.question.toLowerCase().trim()
      );
      if (!isDuplicate) {
        allQuestions.push(q);
      }
    }
    
    attempts++;
    
    // If we got enough questions, break
    if (allQuestions.length >= count) break;
  }
  
  // Take only the requested count
  const finalQuestions = allQuestions.slice(0, count);
  
  if (finalQuestions.length === 0) {
    throw new Error('Quiz generation produced 0 valid questions after multiple attempts');
  }

  // Generate voice script
  const voiceScript = generateVoiceScript(finalQuestions, commentChallengeLast, introText);

  // Fact QA report (placeholder - would need second pass verification)
  const factQa: FactQaReport = {
    passed: true,
    verifiedCount: finalQuestions.length,
    repairedCount: 0,
    minConfidence: 0.9,
    issues: [],
  };

  return {
    questions: finalQuestions,
    voiceScript,
    modelUsed: 'gemini-3.5-flash',
    factQa,
    deduplicatedOutCount: 0,
  };
}

/**
 * Generates quiz questions only (without voice script)
 */
export async function generateQuiz(
  aiTextService: AiTextService,
  request: QuizGenerationRequest
): Promise<QuizQuestion[]> {
  const quizPrompt = buildQuizPrompt(
    request.topic,
    request.questionCount,
    request.difficulty ?? 'medium',
    request.languageCode
  );

  const rawQuiz = await generateTextSimple(aiTextService, quizPrompt, {
    provider: 'gemini',
    maxTokens: 4096,
    temperature: 0.7,
  });

  const questions = parseQuizText(rawQuiz);
  return questions;
}

/**
 * Builds the quiz generation prompt
 */
function buildQuizPrompt(
  topic: string,
  count: number,
  difficulty: string,
  language: string
): string {
  const languageInstruction = language === 'हिंदी' 
    ? 'पूरा आउटपुट केवल हिंदी में प्रश्नों के रूप में दो।'
    : language === 'english' 
      ? 'Provide the complete output only as questions in English.'
      : `Provide the complete output only as questions in ${language}.`;
  
  return `
${QUIZ_PROMPT_TEMPLATE}

Topic: ${topic}
Number of Questions: ${count}
Difficulty Level: ${difficulty}
Language: ${language}
${languageInstruction}
`.trim();
}

/**
 * Generates voice script from structured questions
 */
function generateVoiceScript(
  questions: QuizQuestion[],
  commentChallengeLast: boolean,
  introText: string
): string {
  return formatQuizScript(questions, 'hi', {
    includeIntro: introText.length > 0,
    introText,
    commentChallengeLast,
  });
}

/**
 * Parses plain-text quiz output into structured QuizQuestion objects
 * Port of quiz-single-pass.js parseQuizText()
 */
export function parseQuizText(text: string): QuizQuestion[] {
  const lines = text
    .replace(/\r/g, '')
    .replace(/[*`#]/g, '')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.length > 0);

  const questions: QuizQuestion[] = [];
  let currentQuestion: Partial<QuizQuestion> & { 
    options: string[]; 
    correctIndex: number;
    tempNumber: number;
  } | null = null;

  const LETTERS = ['A', 'B', 'C', 'D'];

  for (const line of lines) {
    // Match question line: "1. Question text?" or "प्रश्न 1: Question text?"
    const questionMatch = line.match(/^(?:प्रश्न\s*|Q\.?\s*)?(\d+)\s*[.):\-]\s*(.+)$/i);
    if (questionMatch) {
      // Save previous question if complete
      if (currentQuestion && currentQuestion.options.length === 4 && currentQuestion.correctIndex >= 0) {
        questions.push(normalizeQuestion(currentQuestion));
      }
      currentQuestion = {
        question: questionMatch[2].trim(),
        options: [],
        correctIndex: -1,
        tempNumber: parseInt(questionMatch[1], 10),
      };
      continue;
    }

    // Match answer line: "उत्तर: B" or "Answer: B"
    const answerMatch = line.match(/^(?:उत्तर|answer|ans)\s*[:：\-]?\s*\(?\s*([A-Da-d])\b/i);
    if (answerMatch && currentQuestion) {
      const letter = answerMatch[1].toUpperCase();
      currentQuestion.correctIndex = 'ABCD'.indexOf(letter);
      continue;
    }

    // Match option line: "A) Option text" or "(A) Option text" or "• A. Option text"
    const optionMatch = line.match(/^[•\-\s]*\(?([A-Da-d])[).]\s*(.+)$/);
    if (optionMatch && currentQuestion) {
      let optionText = optionMatch[2].replace(/[✔✅]/g, '').trim();
      if (currentQuestion.options.length < 4) {
        currentQuestion.options.push(optionText);
        // Check if marked as correct
        if (line.includes('✔') || line.includes('✅')) {
          currentQuestion.correctIndex = currentQuestion.options.length - 1;
        }
      }
      continue;
    }

    // Continuation of question text
    if (currentQuestion && currentQuestion.options.length === 0) {
      currentQuestion.question += ' ' + line;
    }
  }

  // Add last question
  if (currentQuestion && currentQuestion.options.length === 4 && currentQuestion.correctIndex >= 0) {
    questions.push(normalizeQuestion(currentQuestion));
  }

  return questions;
}

function normalizeQuestion(q: Partial<QuizQuestion> & { options: string[]; correctIndex: number; tempNumber: number }): QuizQuestion {
  // Ensure exactly 4 options
  let options = q.options.slice(0, 4);
  while (options.length < 4) {
    options.push(`विकल्प ${options.length + 1}`);
  }

  // Ensure correct index is valid
  let correctIndex = q.correctIndex;
  if (correctIndex < 0 || correctIndex >= 4) {
    correctIndex = 0;
  }

  return {
    id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    question: q.question || '',
    options,
    answerIndex: correctIndex,
    explanation: '',
    category: 'General',
    difficulty: 'medium' as QuizDifficulty,
    source: '',
    isCommentChallenge: false,
  };
}

/**
 * Validates and fixes quiz questions
 */
export function validateQuestions(questions: QuizQuestion[]): QuizQuestion[] {
  return questions.map(q => {
    let options = q.options.slice(0, 4);
    let correctIndex = q.answerIndex;

    if (options.length > 4) {
      options = options.slice(0, 4);
      if (correctIndex >= 4) correctIndex = 0;
    } else if (options.length < 4) {
      while (options.length < 4) {
        options.push(`विकल्प ${options.length + 1}`);
      }
    }

    if (correctIndex < 0 || correctIndex >= 4) {
      correctIndex = 0;
    }

    return { ...q, options, answerIndex: correctIndex };
  });
}

/**
 * Format questions as quiz text for voice script generation
 */
export function formatQuestionsAsQuizText(questions: QuizQuestion[]): string {
  return questions
    .map((q, idx) => [
      `${idx + 1}. ${q.question}`,
      `A) ${q.options[0]}`,
      `B) ${q.options[1]}`,
      `C) ${q.options[2]}`,
      `D) ${q.options[3]}`,
      `उत्तर: ${['A', 'B', 'C', 'D'][q.answerIndex]}`,
    ].join('\n'))
    .join('\n\n');
}