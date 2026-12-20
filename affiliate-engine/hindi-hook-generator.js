/**
 * Hindi Problem-Solution Hook Generator for E-Commerce Reels
 * 
 * Generates natural, high-converting Hinglish scripts following:
 * 1. Problem Hook (Relatable pain point: high prices, poor quality, wardrobe crisis)
 * 2. Meesho Solution (Insane budget find, premium fabric/finish)
 * 3. Urgent Call-to-Action (Comment 'LINK' for code)
 */

const { GoogleGenAI } = require('@google/genai');

const DEFAULT_PROBLEM_TEMPLATES = [
  {
    theme: 'wedding_festive',
    problem: 'Boutique me 3000 ka suit lene se pehle yeh video dekh lo!',
    solution: 'Meesho pe same heavy embroidery designer sharara set mil raha hai sirf ₹549 me! Finishing aur fabric bilkul 10 on 10 hai.',
    cta: 'Abhi comment karo "LINK" aur direct purchase code aapke DM me aa jayega!',
    badgeHook: 'Boutique Suit ₹3000 vs Meesho ₹549 🔥',
    badgeCta: 'Comment "LINK" for direct code 💌'
  },
  {
    theme: 'winter_wardrobe',
    problem: 'Kya aapka bhi winter wardrobe boring lag raha hai aur classy overcoats bohot mehenge milte hain?',
    solution: 'Toh yeh luxury burgundy long trench coat dekho jo Meesho pe sirf ₹699 me mil raha hai! Super warm aur aesthetic fit.',
    cta: 'Comment karo "LINK" aur direct product link turant pao!',
    badgeHook: 'POV: Winter Wardrobe Luxury Find ❄️',
    badgeCta: 'Comment "LINK" for product code 💌'
  },
  {
    theme: 'budget_kurti',
    problem: 'Shaadi ya college ke liye har baar naya outfit lena kitna mushkil hota hai na?',
    solution: 'Lekin ye viral kurti set dekho jo Meesho pe trending hai aur quality aisi ki log puchenge kahan se liya!',
    cta: 'Link chahiye toh comment karo "LINK" abhi ke abhi!',
    badgeHook: 'Stop Scrolling! Viral Meesho Haul ✨',
    badgeCta: 'Comment "LINK" for code & details 👗'
  }
];

class HindiHookGenerator {
  constructor(apiKey = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY) {
    this.apiKey = apiKey;
  }

  /**
   * Generates or selects a targeted Hindi problem-solution script
   */
  async generateScript({ userPrompt = '', videoDetails = '' } = {}) {
    // If Gemini API Key is available, generate a tailored dynamic script
    if (this.apiKey && process.env.GEMINI_API_KEY) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const prompt = `
You are a viral Instagram Reel scriptwriter for an Indian fashion affiliate page (Meesho/Myntra).
Write a 12-second high-energy voiceover script in natural conversational Hinglish (Hindi written in English alphabets).

Formula:
1. Problem (0-3s): Highlight a relatable pain point (e.g., mall prices are too expensive, boring clothes, weddings need new outfits).
2. Solution (3-8s): Reveal this Meesho find with excitement (mention great fabric, aesthetic look, price under ₹600).
3. CTA (8-12s): Tell them to comment "LINK" so the automated DM sends them the code.

User context/product: ${userPrompt || videoDetails || 'Indian ethnic festive dress / sharara kurti set'}

Return strictly JSON in this format:
{
  "problem": "...",
  "solution": "...",
  "cta": "...",
  "fullScript": "...",
  "badgeHook": "short 5-7 word hook for video overlay banner",
  "badgeCta": "Comment LINK for code 💌"
}
`;
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: { responseMimeType: 'application/json' }
        });

        const json = JSON.parse(response.text.trim());
        if (json.fullScript) {
          console.log('🤖 AI generated custom Hindi problem hook!');
          return json;
        }
      } catch (err) {
        console.warn('⚠️ Gemini script generation failed, falling back to proven template:', err.message);
      }
    }

    // Fallback to high-converting curated templates
    const chosen = DEFAULT_PROBLEM_TEMPLATES[Math.floor(Math.random() * DEFAULT_PROBLEM_TEMPLATES.length)];
    return {
      ...chosen,
      fullScript: `${chosen.problem} ${chosen.solution} ${chosen.cta}`
    };
  }
}

module.exports = { HindiHookGenerator };
