import fs from 'node:fs';
import path from 'node:path';

export const DEVANAGARI_RE = /[\u0900-\u097F]/;

const HINDI_QA_BANK = [
  ['भारत का संविधान कब लागू हुआ था?', ['26 जनवरी 1950', '15 अगस्त 1947', '26 नवंबर 1949', '2 अक्टूबर 1950'], 0, 'भारत का संविधान 26 जनवरी 1950 को पूर्ण रूप से लागू हुआ।'],
  ['भारतीय संविधान का जनक किसे कहा जाता है?', ['महात्मा गांधी', 'डॉ. भीमराव अंबेडकर', 'जवाहरलाल नेहरू', 'सरदार पटेल'], 1, 'डॉ. भीमराव अंबेडकर प्रारूप समिति के अध्यक्ष थे और उन्हें संविधान का जनक कहा जाता है।'],
  ['भारत की सबसे लंबी नदी कौन सी है?', ['यमुना', 'गोदावरी', 'गंगा', 'ब्रह्मपुत्र'], 2, 'गंगा भारत की सबसे लंबी नदी है जिसकी लंबाई लगभग 2525 किलोमीटर है।'],
  ['मनुष्य के शरीर में कितनी हड्डियाँ होती हैं?', ['204', '206', '208', '210'], 1, 'एक वयस्क मानव शरीर में कुल 206 हड्डियाँ होती हैं।'],
  ['सौर मंडल का सबसे बड़ा ग्रह कौन सा है?', ['शनि', 'मंगल', 'बृहस्पति', 'शुक्र'], 2, 'बृहस्पति सौर मंडल का सबसे बड़ा ग्रह है।'],
  ['पानी का रासायनिक सूत्र क्या है?', ['CO2', 'H2O', 'O2', 'NaCl'], 1, 'जल दो हाइड्रोजन और एक ऑक्सीजन परमाणु से मिलकर H2O बनाता है।'],
  ['भारत का राष्ट्रीय पक्षी कौन सा है?', ['तोता', 'कबूतर', 'मोर', 'हंस'], 2, 'भारतीय मोर को 1963 में राष्ट्रीय पक्षी घोषित किया गया था।'],
  ['ताजमहल किस शहर में स्थित है?', ['दिल्ली', 'जयपुर', 'आगरा', 'लखनऊ'], 2, 'ताजमहल उत्तर प्रदेश के आगरा शहर में यमुना नदी के किनारे स्थित है।'],
  ['प्रथम विश्व युद्ध किस वर्ष शुरू हुआ था?', ['1912', '1914', '1916', '1918'], 1, 'प्रथम विश्व युद्ध 28 जुलाई 1914 को शुरू हुआ था।'],
  ['विटामिन C की कमी से कौन सा रोग होता है?', ['रतौंधी', 'बेरी-बेरी', 'स्कर्वी', 'रिकेट्स'], 2, 'विटामिन C की कमी से मसूड़ों से जुड़ा रोग स्कर्वी होता है।'],
  ['भारत के प्रथम राष्ट्रपति कौन थे?', ['डॉ. राजेंद्र प्रसाद', 'डॉ. राधाकृष्णन', 'जाकिर हुसैन', 'वी.वी. गिरी'], 0, 'डॉ. राजेंद्र प्रसाद स्वतंत्र भारत के प्रथम राष्ट्रपति थे।'],
  ['किस ग्रह को लाल ग्रह कहा जाता है?', ['बुध', 'शुक्र', 'मंगल', 'शनि'], 2, 'आयरन ऑक्साइड के कारण मंगल ग्रह लाल दिखाई देता है।'],
  ['प्रकाश की गति लगभग कितनी होती है?', ['3 लाख किमी/सेकंड', '1 लाख किमी/सेकंड', '5 लाख किमी/सेकंड', '2 लाख किमी/सेकंड'], 0, 'निर्वात में प्रकाश की गति लगभग 3 लाख किलोमीटर प्रति सेकंड होती है।'],
  ['संविधान सभा की पहली बैठक कब हुई थी?', ['9 दिसंबर 1946', '15 अगस्त 1947', '26 नवंबर 1949', '26 जनवरी 1950'], 0, 'संविधान सभा की पहली बैठक 9 दिसंबर 1946 को नई दिल्ली में हुई।'],
  ['रक्त का थक्का जमाने में कौन सा विटामिन सहायक है?', ['विटामिन A', 'विटामिन D', 'विटामिन K', 'विटामिन B'], 2, 'विटामिन K रक्त का थक्का जमाने में मुख्य भूमिका निभाता है।'],
  ['भारत का सबसे ऊँचा पर्वत शिखर कौन सा है?', ['नंदा देवी', 'कंचनजंगा', 'कामेत', 'अरावली'], 1, 'भारत में स्थित सबसे ऊँचा पर्वत शिखर कंचनजंगा है।'],
  ['महात्मा गांधी का जन्म किस स्थान पर हुआ था?', ['राजकोट', 'पोरबंदर', 'अहमदाबाद', 'सूरत'], 1, 'महात्मा गांधी का जन्म 2 अक्टूबर 1869 को गुजरात के पोरबंदर में हुआ।'],
  ['वायुमंडल में सर्वाधिक मात्रा में कौन सी गैस पाई जाती है?', ['ऑक्सीजन', 'नाइट्रोजन', 'कार्बन डाइऑक्साइड', 'आर्गन'], 1, 'वायुमंडल में लगभग 78 प्रतिशत नाइट्रोजन गैस पाई जाती है।'],
  ['भारतीय रिजर्व बैंक की स्थापना किस वर्ष हुई?', ['1930', '1935', '1947', '1950'], 1, 'आरबीआई की स्थापना 1 अप्रैल 1935 को हुई थी।'],
  ['लोकसभा का सदस्य बनने की न्यूनतम आयु क्या है?', ['21 वर्ष', '25 वर्ष', '30 वर्ष', '35 वर्ष'], 1, 'संविधान के अनुसार लोकसभा चुनाव लड़ने की न्यूनतम आयु 25 वर्ष है।'],
  ['मौलिक अधिकार संविधान के किस भाग में हैं?', ['भाग दो', 'भाग तीन', 'भाग चार', 'भाग पाँच'], 1, 'मौलिक अधिकार भारतीय संविधान के भाग 3 में अनुच्छेद 12 से 35 तक हैं।'],
  ['भारत की पहली महिला प्रधानमंत्री कौन थीं?', ['प्रतिभा पाटिल', 'इंदिरा गांधी', 'सुषमा स्वराज', 'सरोजिनी नायडू'], 1, 'इंदिरा गांधी 1966 में भारत की पहली महिला प्रधानमंत्री बनीं।'],
  ['ध्वनि की तीव्रता किस इकाई में मापी जाती है?', ['हर्ट्ज', 'डेसीबल', 'जूल', 'वाट'], 1, 'ध्वनि की तीव्रता को डेसीबल इकाई में मापा जाता है।'],
  ['भारत का राष्ट्रीय खेल दिवस कब मनाया जाता है?', ['15 अगस्त', '29 अगस्त', '5 सितंबर', '14 नवंबर'], 1, 'मेजर ध्यानचंद के जन्मदिन 29 अगस्त को राष्ट्रीय खेल दिवस मनाया जाता है।'],
  ['हीराकुंड बांध किस नदी पर बना है?', ['नर्मदा', 'महानदी', 'कृष्णा', 'कावेरी'], 1, 'हीराकुंड बांध ओडिशा में महानदी पर स्थित है।'],
];

const ENGLISH_QA_BANK = [
  ['When did the Constitution of India come into effect?', ['26 January 1950', '15 August 1947', '26 November 1949', '2 October 1950'], 0, 'The Constitution of India came into effect on 26 January 1950.'],
  ['Who is known as the Father of the Indian Constitution?', ['Mahatma Gandhi', 'Dr. B. R. Ambedkar', 'Jawaharlal Nehru', 'Sardar Patel'], 1, 'Dr. B. R. Ambedkar chaired the Drafting Committee of the Constitution.'],
  ['Which is the longest river flowing in India?', ['Yamuna', 'Godavari', 'Ganga', 'Kaveri'], 2, 'The Ganga is about 2525 km long and is the longest river in India.'],
  ['How many bones are in an adult human body?', ['204', '206', '208', '210'], 1, 'An adult human skeleton consists of 206 bones.'],
  ['Which is the largest planet in our Solar System?', ['Saturn', 'Mars', 'Jupiter', 'Venus'], 2, 'Jupiter is the largest planet in the Solar System.'],
  ['What is the chemical formula of water?', ['CO2', 'H2O', 'O2', 'NaCl'], 1, 'Water is composed of two hydrogen atoms and one oxygen atom as H2O.'],
  ['Which article of the Indian Constitution guarantees Right to Equality?', ['Article 14', 'Article 19', 'Article 21', 'Article 32'], 0, 'Article 14 guarantees equality before the law to all persons.'],
  ['In which year was the Reserve Bank of India established?', ['1930', '1935', '1947', '1950'], 1, 'The Reserve Bank of India was established on 1 April 1935.'],
  ['What is the minimum age to become a member of the Lok Sabha?', ['21 years', '25 years', '30 years', '35 years'], 1, 'A citizen must be at least 25 years old to contest Lok Sabha elections.'],
  ['Which gas makes up about 78 percent of Earths atmosphere?', ['Oxygen', 'Nitrogen', 'Carbon Dioxide', 'Argon'], 1, 'Nitrogen accounts for roughly 78 percent of the atmosphere.'],
  ['Which planet is known as the Red Planet?', ['Mercury', 'Venus', 'Mars', 'Saturn'], 2, 'Iron oxide on the surface gives Mars its reddish appearance.'],
  ['Which vitamin helps in blood clotting?', ['Vitamin A', 'Vitamin D', 'Vitamin K', 'Vitamin B12'], 2, 'Vitamin K is essential for synthesizing blood-clotting proteins.'],
  ['Where is the Taj Mahal located?', ['Delhi', 'Jaipur', 'Agra', 'Lucknow'], 2, 'The Taj Mahal stands on the banks of the Yamuna in Agra.'],
  ['Which amendment is known as the Mini Constitution of India?', ['42nd Amendment', '44th Amendment', '73rd Amendment', '86th Amendment'], 0, 'The 42nd Amendment Act of 1976 made sweeping constitutional changes.'],
  ['Who was the first President of independent India?', ['Dr. Rajendra Prasad', 'Dr. S. Radhakrishnan', 'Zakir Husain', 'V. V. Giri'], 0, 'Dr. Rajendra Prasad served as the first President from 1950 to 1962.'],
  ['What is the unit of sound intensity?', ['Hertz', 'Decibel', 'Joule', 'Watt'], 1, 'Sound intensity level is measured in decibels.'],
  ['On which river is the Hirakud Dam built?', ['Narmada', 'Mahanadi', 'Krishna', 'Godavari'], 1, 'Hirakud Dam is built across the Mahanadi river in Odisha.'],
  ['When did World War I begin?', ['1912', '1914', '1916', '1918'], 1, 'World War I began on 28 July 1914.'],
  ['Which deficiency causes Scurvy?', ['Vitamin A', 'Vitamin B1', 'Vitamin C', 'Vitamin D'], 2, 'Deficiency of Vitamin C leads to scurvy.'],
  ['What is the speed of light in vacuum approximately?', ['300000 km/s', '150000 km/s', '500000 km/s', '100000 km/s'], 0, 'Light travels at nearly 300000 km per second in vacuum.'],
  ['Which part of the Constitution contains Fundamental Rights?', ['Part II', 'Part III', 'Part IV', 'Part V'], 1, 'Part III covers Fundamental Rights from Article 12 to 35.'],
  ['Who was Indias first woman Prime Minister?', ['Pratibha Patil', 'Indira Gandhi', 'Sushma Swaraj', 'Sarojini Naidu'], 1, 'Indira Gandhi became Prime Minister in 1966.'],
  ['When is National Sports Day celebrated in India?', ['15 August', '29 August', '5 September', '14 November'], 1, '29 August marks the birth anniversary of Major Dhyan Chand.'],
  ['Where was Mahatma Gandhi born?', ['Rajkot', 'Porbandar', 'Ahmedabad', 'Surat'], 1, 'Mahatma Gandhi was born in Porbandar on 2 October 1869.'],
  ['Which is the highest mountain peak located in India?', ['Nanda Devi', 'Kanchenjunga', 'Kamet', 'Trisul'], 1, 'Kanchenjunga is the highest peak in India at 8586 meters.'],
];

const HINGLISH_QA_BANK = [
  ['Bharat ka Constitution kab laagu hua tha?', ['26 January 1950', '15 August 1947', '26 November 1949', '2 October 1950'], 0, 'Bharat ka Constitution 26 January 1950 ko poore desh mein laagu hua.'],
  ['Indian Constitution ke Father kise kaha jata hai?', ['Mahatma Gandhi', 'Dr. B. R. Ambedkar', 'Jawaharlal Nehru', 'Sardar Patel'], 1, 'Dr. B. R. Ambedkar Drafting Committee ke chairman the.'],
  ['Bharat ki sabse lambi nadi kaun si hai?', ['Yamuna', 'Godavari', 'Ganga', 'Kaveri'], 2, 'Ganga Bharat ki sabse lambi nadi hai jiski lambai 2525 km hai.'],
  ['Adult human body mein kitni haddiyan hoti hain?', ['204', '206', '208', '210'], 1, 'Ek adult human body mein total 206 bones hoti hain.'],
  ['Solar System ka sabse bada planet kaun sa hai?', ['Saturn', 'Mars', 'Jupiter', 'Venus'], 2, 'Jupiter Solar System ka sabse bada planet hai.'],
  ['Paani ka chemical formula kya hota hai?', ['CO2', 'H2O', 'O2', 'NaCl'], 1, 'Paani hydrogen aur oxygen ke milne se H2O banta hai.'],
  ['Article 19 aur 1947 Act ke baad 42nd amendment kab hua?', ['1974', '1976', '1978', '1980'], 1, '42nd Constitutional Amendment 1976 mein pass hua tha.'],
  ['Reserve Bank of India ki sthapna kab hui thi?', ['1930', '1935', '1947', '1950'], 1, 'RBI ki sthapna 1 April 1935 ko hui thi.'],
  ['Lok Sabha member banne ki minimum age kya hai?', ['21 saal', '25 saal', '30 saal', '35 saal'], 1, 'Lok Sabha election ladne ke liye minimum age 25 years hai.'],
  ['Atmosphere mein sabse zyada kaun si gas milti hai?', ['Oxygen', 'Nitrogen', 'Carbon Dioxide', 'Argon'], 1, 'Atmosphere mein lagbhag 78 percent Nitrogen gas hoti hai.'],
  ['Kis planet ko Red Planet kaha jata hai?', ['Mercury', 'Venus', 'Mars', 'Saturn'], 2, 'Iron oxide ki wajah se Mars lal dikhai deta hai.'],
  ['Blood clotting mein kaun sa vitamin madad karta hai?', ['Vitamin A', 'Vitamin D', 'Vitamin K', 'Vitamin B'], 2, 'Vitamin K blood clotting process mein helpful hota hai.'],
  ['Taj Mahal kis city mein sthit hai?', ['Delhi', 'Jaipur', 'Agra', 'Lucknow'], 2, 'Taj Mahal Agra mein Yamuna nadi ke kinare sthit hai.'],
  ['Bharat ke pehle President kaun the?', ['Dr. Rajendra Prasad', 'Dr. Radhakrishnan', 'Zakir Husain', 'V. V. Giri'], 0, 'Dr. Rajendra Prasad azaad Bharat ke pehle President the.'],
  ['Sound ki intensity kis unit mein measure hoti hai?', ['Hertz', 'Decibel', 'Joule', 'Watt'], 1, 'Sound level ko Decibel unit mein measure kiya jata hai.'],
  ['Hirakud Dam kis nadi par bana hai?', ['Narmada', 'Mahanadi', 'Krishna', 'Godavari'], 1, 'Hirakud Dam Odisha mein Mahanadi par bana hai.'],
  ['World War 1 kis saal shuru hua tha?', ['1912', '1914', '1916', '1918'], 1, 'First World War 1914 mein shuru hua tha.'],
  ['Vitamin C ki kami se kaun si bimari hoti hai?', ['Night blindness', 'Beriberi', 'Scurvy', 'Rickets'], 2, 'Vitamin C ki kami se Scurvy disease hoti hai.'],
  ['Light ki speed vacuum mein kitni hoti hai?', ['300000 km/s', '150000 km/s', '500000 km/s', '100000 km/s'], 0, 'Light vacuum mein lagbhag 3 lakh km per second chalti hai.'],
  ['Fundamental Rights Constitution ke kis part mein hain?', ['Part II', 'Part III', 'Part IV', 'Part V'], 1, 'Fundamental Rights Constitution ke Part III mein diye gaye hain.'],
  ['Bharat ki pehli mahila Prime Minister kaun thin?', ['Pratibha Patil', 'Indira Gandhi', 'Sushma Swaraj', 'Sarojini Naidu'], 1, 'Indira Gandhi 1966 mein pehli woman PM bani thin.'],
  ['National Sports Day India mein kab manaya jata hai?', ['15 August', '29 August', '5 September', '14 November'], 1, 'Major Dhyan Chand ke birthday 29 August ko manaya jata hai.'],
  ['Mahatma Gandhi ka janm kahan hua tha?', ['Rajkot', 'Porbandar', 'Ahmedabad', 'Surat'], 1, 'Gandhi ji ka janm Porbandar Gujarat mein hua tha.'],
  ['Bharat ka sabse uncha mountain peak kaun sa hai?', ['Nanda Devi', 'Kanchenjunga', 'Kamet', 'Aravalli'], 1, 'Kanchenjunga India ka sabse uncha mountain peak hai.'],
  ['Constitution Assembly ki pehli meeting kab hui thi?', ['9 December 1946', '15 August 1947', '26 November 1949', '26 January 1950'], 0, 'Constitution Assembly ki pehli meeting 9 December 1946 ko hui.'],
];

function makeQuestionsFromBank(bank, count, languageCode, offset = 0) {
  const result = [];
  for (let i = 0; i < count; i++) {
    const idx = (i + offset) % bank.length;
    const [question, options, answerIndex, explanation] = bank[idx];
    const suffix = i + offset >= bank.length ? ` (${i + 1})` : '';
    result.push({
      id: `q_${languageCode}_${i + 1 + offset}`,
      question: `${question}${suffix}`,
      options: [...options],
      answerIndex,
      explanation,
      category: 'General Knowledge',
      difficulty: 'medium',
      source: 'NCERT / Lucent GK',
      isCommentChallenge: i === count - 1,
    });
  }
  return result;
}

export function makeHindiQuestions(count = 20, offset = 0) {
  return makeQuestionsFromBank(HINDI_QA_BANK, count, 'hi', offset);
}

export function makeEnglishQuestions(count = 20, offset = 0) {
  return makeQuestionsFromBank(ENGLISH_QA_BANK, count, 'en', offset);
}

export function makeHinglishQuestions(count = 20, offset = 0) {
  return makeQuestionsFromBank(HINGLISH_QA_BANK, count, 'hi-en', offset);
}

export function questionsToQuizText(questions, language = 'hi') {
  const letters = ['A', 'B', 'C', 'D'];
  return questions
    .map((q, idx) => {
      const ansLabel = language === 'hi' ? 'उत्तर' : 'Answer';
      const expLabel = language === 'hi' ? 'व्याख्या' : 'Explanation';
      return [
        `${idx + 1}. ${q.question}`,
        `A) ${q.options[0]}`,
        `B) ${q.options[1]}`,
        `C) ${q.options[2]}`,
        `D) ${q.options[3]}`,
        `${ansLabel}: ${letters[q.answerIndex] || 'A'}`,
        `${expLabel}: ${q.explanation}`,
      ].join('\n');
    })
    .join('\n\n');
}

export function buildAiTransportResponse(reqRecord, questions, language = 'hi') {
  const isGemini = String(reqRecord.url || '').includes('generativelanguage.googleapis.com');
  const wantsJson =
    Boolean(reqRecord.data?.generationConfig?.responseMimeType === 'application/json') ||
    Boolean(reqRecord.data?.response_format?.type === 'json_object');

  const payloadText = wantsJson
    ? JSON.stringify(
        questions.map((q) => ({
          question: q.question,
          options: q.options,
          answerIndex: q.answerIndex,
          explanation: q.explanation,
          source: q.source || 'NCERT',
        }))
      )
    : questionsToQuizText(questions, language);

  if (isGemini) {
    return {
      status: 200,
      data: {
        candidates: [{ content: { parts: [{ text: payloadText }] } }],
        usageMetadata: { promptTokenCount: 150, candidatesTokenCount: 900 },
      },
    };
  }

  return {
    status: 200,
    data: {
      choices: [{ message: { content: payloadText } }],
      usage: { prompt_tokens: 150, completion_tokens: 900 },
    },
  };
}

export function createSampleProject(overrides = {}) {
  const now = Date.now();
  return {
    id: overrides.id || `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title: 'Indian Constitution Quiz',
    topic: 'Indian Constitution',
    mode: 'quiz',
    tone: 'dramatic_countdown',
    length: 'medium',
    theme: 'bright-mcq',
    outputProfile: 'shorts-9x16',
    status: 'draft',
    languageCode: 'hi',
    category: 'Indian Polity',
    difficulty: 'medium',
    questions: [],
    scenes: [],
    commentChallengeLast: true,
    totalQuestions: 20,
    createdAtEpochMs: now,
    updatedAtEpochMs: now,
    ...overrides,
  };
}

export const GOOD_LIGHT_STUDIO_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Good Light Studio</title>
<style>
  body { margin: 0; background: #F6F7FB; color: #1A1D2E; font-family: sans-serif; }
  .card { background: #FFFFFF; border: 1px solid #E5E7EB; margin: 16px; padding: 16px; border-radius: 12px; }
  .title { font-size: 20px; font-weight: 700; color: #1A1D2E; margin-bottom: 8px; }
  .sub { font-size: 14px; color: #4B5563; margin-bottom: 12px; }
  .row { display: flex; gap: 12px; }
  button { background: #5B3DF5; color: #FFFFFF; border: none; padding: 10px 16px; border-radius: 8px; font-size: 14px; }
</style>
</head>
<body>
  <div id="root">
    <div class="card">
      <div class="title">Step 5 of 9 — Voice Script</div>
      <div class="sub">All controls have accessible contrast and non-overlapping layout.</div>
      <div class="row">
        <button type="button">Regenerate</button>
        <button type="button">Save Script</button>
      </div>
    </div>
  </div>
</body>
</html>`;

export const BAD_CONTRAST_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Bad Contrast</title>
<style>
  body { margin: 0; background: #F6F7FB; font-family: sans-serif; }
  .card { background: #FFFFFF; margin: 16px; padding: 16px; }
  .invisible { color: #FFFFFF; background: #FFFFFF; font-size: 14px; }
</style>
</head>
<body>
  <div id="root"><div class="card"><span class="invisible">Invisible White Text</span></div></div>
</body>
</html>`;

export const BAD_OVERLAP_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Bad Overlap</title>
<style>
  body { margin: 0; background: #F6F7FB; font-family: sans-serif; }
  .wrap { position: relative; width: 320px; height: 120px; }
  .b1 { position: absolute; left: 10px; top: 10px; width: 120px; height: 40px; background: #5B3DF5; color: #FFF; }
  .b2 { position: absolute; left: 60px; top: 20px; width: 120px; height: 40px; background: #5B3DF5; color: #FFF; }
</style>
</head>
<body>
  <div id="root">
    <div class="wrap">
      <button class="b1" type="button">Button One</button>
      <button class="b2" type="button">Button Two</button>
    </div>
  </div>
</body>
</html>`;

export const BAD_DARK_BG_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Bad Dark Patch</title>
<style>
  body { margin: 0; background: #F6F7FB; font-family: sans-serif; }
  .dark-card { background: #1E1E1E; color: #FFFFFF; padding: 16px; margin: 16px; }
</style>
</head>
<body>
  <div id="root"><div class="dark-card">Legacy Dark Card</div></div>
</body>
</html>`;

export function writeSyntheticStaticProject(baseDir, opts = {}) {
  const write = (rel, content) => {
    const full = path.join(baseDir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  };

  write(
    'hooks/useTheme.tsx',
    `import { useState } from 'react';
const lightColors = {
  background: '#F6F7FB',
  surface: '#FFFFFF',
  surfaceContainer: '#EEF0F8',
  primary: '#5B3DF5',
  text: '#1A1D2E',
  textSecondary: '#6B7280',
  border: '#E5E7EB',
};
const darkColors = {
  background: '#0E0F1A',
  surface: '#171928',
  surfaceContainer: '#22253A',
};
export function ThemeProvider() {
  const [colorScheme] = useState<'light' | 'dark'>('light');
  return { colorScheme, colors: lightColors, darkColors };
}
`
  );

  write(
    'providers/Providers.tsx',
    `export function Providers({ children }: any) { return children; }\n`
  );

  write(
    'app.json',
    JSON.stringify({ expo: { name: 'ExamIQ', userInterfaceStyle: 'light' } }, null, 2)
  );

  write(
    'app/_layout.tsx',
    `import { StatusBar } from 'expo-status-bar';
export default function RootLayout() {
  return <><StatusBar style="dark" backgroundColor="#F6F7FB" /></>;
}
`
  );

  // constants/themes.ts MUST be ignored even with #FF5BDB / #1E1E1E
  write(
    'constants/themes.ts',
    `export const THEMES = { luxury: { bg: '#0B0B0B', accent: '#FF5BDB' } };\n`
  );

  write('components/PlatformCheckbox.tsx', `export function PlatformCheckbox({ icon }: any) { return <View>{icon}</View>; }\n`);
  write('app/settings/credentials.tsx', `export default function Credentials() { return <TextInput value={value} secureTextEntry={!show} />; }\n`);

  const steps = ['topic', 'mode', 'theme', 'review', 'script', 'preview', 'render', 'qa', 'publish'];
  steps.forEach((stepName, i) => {
    const extra = stepName === 'script' ? '<TextInput editable={true} value={script} />' : '';
    write(
      `app/builder/${stepName}.tsx`,
      `import { BuilderHeader } from '@/components/BuilderHeader';
export default function Screen() {
  return <><BuilderHeader title="${stepName}" step={${i + 1}} totalSteps={9} />${extra}</>;
}
`
    );
  });

  if (opts.breakRule === 'R3-STATIC-01') {
    write('hooks/useTheme.tsx', `const lightColors = { background: '#000000' }; const [c] = useState('dark');`);
  } else if (opts.breakRule === 'R3-STATIC-02') {
    write('app.json', JSON.stringify({ expo: { userInterfaceStyle: 'automatic' } }));
  } else if (opts.breakRule === 'R3-STATIC-03') {
    write('app/builder/mode.tsx', `<BuilderHeader title="mode" step={2} totalSteps={9} /><View style={{ backgroundColor: '#1E1E1E', borderColor: '#FF5BDB' }} />`);
  } else if (opts.breakRule === 'R3-STATIC-04') {
    write('app/(tabs)/settings.tsx', `<TouchableOpacity onPress={() => {}} />`);
  } else if (opts.breakRule === 'R3-STATIC-05') {
    write('app/builder/review.tsx', `export default function Review() { return <Text>Step 4 of 4</Text>; }`);
  } else if (opts.breakRule === 'R3-STATIC-06') {
    write('app/builder/publish.tsx', `<BuilderHeader title="publish" step={9} totalSteps={9} /><ScrollView><FlatList data={[]} /></ScrollView>`);
  }
}
