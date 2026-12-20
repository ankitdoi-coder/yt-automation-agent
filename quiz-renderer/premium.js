'use strict';

/**
 * Premium GK Quiz Slide Renderer (1080x1920, 9:16, 30fps).
 *
 * One renderer shared by BOTH YouTube Shorts and Instagram Reels. Produces:
 *   - SLIDE A (question): topic pill, part pill, white question card with pink
 *     accent + pink Q badge, four option pills, footer branding, progress bar.
 *   - SLIDE B (answer):   identical layout, correct option highlighted green,
 *     incorrect options muted purple/grey.
 *
 * Entrance animations (driven by the Web Animations API so they are seekable
 * frame-by-frame for deterministic capture):
 *   - question card slides in from the RIGHT
 *   - options slide DOWN one-by-one (staggered)
 *   - footer progress bar grows to the question index
 *
 * The module never depends on the older templates (base.css / quiz-question.html)
 * so the E2E visual-diff parity tests keep passing unchanged.
 */

const fs = require('fs');
const path = require('path');

const FONTS_DIR = path.join(__dirname, 'fonts');
const LETTERS = ['A', 'B', 'C', 'D'];

// ---- Font embedding (offline @font-face, Devanagari + Latin) ----------------
function fontB64(file) {
  return fs.readFileSync(path.join(FONTS_DIR, file)).toString('base64');
}

const FONT_FACE_CSS = `
@font-face{font-family:'Mukta';font-style:normal;font-weight:400;src:url('data:font/woff2;base64,${fontB64('mukta-devanagari-700-normal.woff2')}') format('woff2');unicode-range:U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF;}
@font-face{font-family:'Mukta';font-style:normal;font-weight:400;src:url('data:font/woff2;base64,${fontB64('mukta-latin-700-normal.woff2')}') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+FEFF,U+FFFD;}
@font-face{font-family:'Mukta';font-style:normal;font-weight:600;src:url('data:font/woff2;base64,${fontB64('mukta-devanagari-700-normal.woff2')}') format('woff2');unicode-range:U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF;}
@font-face{font-family:'Mukta';font-style:normal;font-weight:600;src:url('data:font/woff2;base64,${fontB64('mukta-latin-700-normal.woff2')}') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+FEFF,U+FFFD;}
@font-face{font-family:'Mukta';font-style:normal;font-weight:700;src:url('data:font/woff2;base64,${fontB64('mukta-devanagari-700-normal.woff2')}') format('woff2');unicode-range:U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF;}
@font-face{font-family:'Mukta';font-style:normal;font-weight:700;src:url('data:font/woff2;base64,${fontB64('mukta-latin-700-normal.woff2')}') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+FEFF,U+FFFD;}
@font-face{font-family:'Mukta';font-style:normal;font-weight:800;src:url('data:font/woff2;base64,${fontB64('mukta-devanagari-800-normal.woff2')}') format('woff2');unicode-range:U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF;}
@font-face{font-family:'Mukta';font-style:normal;font-weight:800;src:url('data:font/woff2;base64,${fontB64('mukta-latin-800-normal.woff2')}') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+FEFF,U+FFFD;}
@font-face{font-family:'Noto Devanagari';font-style:normal;font-weight:700;src:url('data:font/woff2;base64,${fontB64('noto-sans-devanagari-devanagari-700-normal.woff2')}') format('woff2');unicode-range:U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF;}
`;

// ---- THEME ------------------------------------------------------------------
// Deep purple/violet gradient + pink & blue ambient lights + decorative ring.
const PREMIUM_THEME_CSS = `
:root{
  --ink:#1b1350;            /* dark navy question text */
  --ink-soft:#3b3570;
  --purple-1:#2a0f54;
  --purple-2:#3d1670;
  --purple-3:#1c0a3e;
  --pink:#ff4fa3;
  --pink-soft:#ff8fc2;
  --blue:#4f7cff;
  --cyan:#22d3ee;
  --yellow:#ffd54a;
  --yellow-deep:#f5b301;
  --option-bg:#ffffff;
  --option-bg-alt:#f4f1ff;
  --green:#22c55e;
  --green-deep:#16a34a;
  --red:#ff2d2d;
  --white:#ffffff;
}
*{box-sizing:border-box;margin:0;padding:0;}
html,body{width:1080px;height:1920px;overflow:hidden;}
body{
  font-family:'Mukta','Noto Devanagari',sans-serif;
  background:
    radial-gradient(120% 55% at 18% 8%, rgba(255,79,163,.35) 0%, rgba(255,79,163,0) 45%),
    radial-gradient(120% 55% at 92% 22%, rgba(79,124,255,.35) 0%, rgba(79,124,255,0) 45%),
    radial-gradient(130% 80% at 50% 120%, rgba(34,211,238,.18) 0%, rgba(34,211,238,0) 55%),
    linear-gradient(160deg, var(--purple-1) 0%, var(--purple-2) 48%, var(--purple-3) 100%);
  color:var(--white);
}
.canvas{
  position:relative;
  width:1080px;height:1920px;
  overflow:hidden;
}
/* decorative blurred ambient light blobs - placed BELOW all UI */
.blob{position:absolute;border-radius:50%;filter:blur(70px);opacity:.55;pointer-events:none;z-index:1;}
.blob.pink{width:520px;height:520px;background:var(--pink);top:-140px;left:-120px;}
.blob.blue{width:620px;height:620px;background:var(--blue);top:120px;right:-200px;}
.blob.cyan{width:420px;height:420px;background:var(--cyan);bottom:120px;left:-140px;opacity:.35;}
/* decorative ring near lower-right */
.ring{
  position:absolute;right:-140px;bottom:120px;width:520px;height:520px;
  border-radius:50%;
  border:3px solid rgba(255,255,255,.14);
  box-shadow:0 0 0 26px rgba(255,255,255,.04), 0 0 0 60px rgba(255,255,255,.02);
  pointer-events:none;z-index:2;
}
/* rounded outer corners supported by canvas mask - lower z-index than UI */
.canvas::after{
  content:'';position:absolute;inset:-6px;z-index:2;
  border-radius:40px;
  background:
    radial-gradient(120% 55% at 18% 8%, rgba(255,79,163,.35) 0%, rgba(255,79,163,0) 45%),
    radial-gradient(120% 55% at 92% 22%, rgba(79,124,255,.35) 0%, rgba(79,124,255,0) 45%),
    linear-gradient(160deg, var(--purple-1) 0%, var(--purple-2) 48%, var(--purple-3) 100%);
  pointer-events:none;
  opacity:.35;
}
/* header pills stack - HIGH z-index to sit above background */
.header{
  position:relative;z-index:20;max-width:860px;margin:0 auto 14px auto;padding-top:60px;
}
.topic-pill{
  display:inline-block;padding:12px 30px;border-radius:40px;background:linear-gradient(90deg,var(--yellow),var(--yellow-deep));
  color:#14101b;font-weight:800;font-size:40px;letter-spacing:-0.4px;
  box-shadow:0 6px 20px rgba(255,213,74,.35);
}
.part-pill{
  display:inline-block;margin-top:12px;padding:10px 28px;border-radius:36px;
  background:linear-gradient(135deg,#1d4ed8,#22d3ee);color:#ffffff;
  font-weight:700;font-size:34px;box-shadow:0 6px 18px rgba(34,211,238,.4);
}
/* question card */
.q-card-wrap{position:relative;z-index:10;margin:18px auto 0 auto;width:820px;}
.q-card{
  position:relative;
  background:var(--white);border-radius:34px;padding:30px 30px 30px 34px;overflow:visible;
  box-shadow:0 18px 40px rgba(0,0,0,.45);
}
/* pink vertical accent strip on left */
.q-accent{
  position:absolute;left:0;top:14px;bottom:14px;width:14px;border-radius:10px;background:var(--pink);
}
/* question number badge overlapping upper-left corner */
.q-badge{
  position:absolute;top:-28px;left:-22px;z-index:3;
  width:82px;height:82px;border-radius:50%;background:linear-gradient(135deg,var(--pink),#d93aa8);
  color:#fff;display:grid;place-items:center;font-weight:800;font-size:30px;
  box-shadow:0 6px 18px rgba(217,58,168,.55);
  border:4px solid var(--white);
}
.q-text{
  color:var(--ink);font-size:48px;font-weight:700;line-height:1.5;text-align:center;
  padding-right:24px;
}
/* options */
.options-list{display:flex;flex-direction:column;gap:16px;margin-top:44px;}
.option{
  display:flex;align-items:center;gap:20px;
  background:var(--option-bg);border-radius:26px;padding:16px 24px 16px 22px;
  min-height:110px;box-shadow:0 8px 16px rgba(0,0,0,.08);
  border:2px solid #e4e1ee;position:relative;overflow:visible;
}
.option-letter{
  flex:none;width:62px;height:62px;border-radius:50%;background:linear-gradient(135deg,var(--purple-2),#6b21a8);
  color:#fff;display:grid;place-items:center;font-weight:800;font-size:30px;
}
.option-text{
  color:#1a1a2e;font-weight:700;font-size:36px;line-height:1.25;flex:1;
}
/* answer state: correct option green */
.option.correct{
  background:var(--green);border-color:var(--green-deep);box-shadow:0 10px 24px rgba(34,197,94,.45);
}
.option.correct .option-letter{background:var(--green-deep);color:#fff;}
.option.correct .option-text{color:#ffffff;text-shadow:0 1px 2px rgba(0,0,0,.15);}
/* incorrect options muted */
.option.muted{
  background:#eef0f8;border-color:#d9d7e6;opacity:.92;
}
.option.muted .option-text{color:#5a5a80;}
/* footer branding */
.footer{
  position:absolute;bottom:44px;left:0;right:0;z-index:10;padding:0 60px;display:flex;flex-direction:column;gap:12px;align-items:center;
}
.footer-row{display:flex;gap:18px;}
.pill{
  display:flex;align-items:center;gap:10px;border-radius:34px;padding:10px 22px;font-weight:800;font-size:30px;
}
.pill.left{background:#1e1a4a;color:#ffffff;border:2px solid #4a3fb0;}
.pill.right{background:var(--red);color:#ffffff;border:2px solid #ff6b6b;display:flex;align-items:center;gap:10px;}
.play-icon{width:26px;height:26px;background:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;}
.play-icon::after{content:'';display:block;width:10px;height:14px;background:#1a1a2e;margin-left:2px;}
.progress-wrap{width:100%;height:12px;background:rgba(255,255,255,.12);border-radius:8px;overflow:hidden;}
.progress-fill{height:100%;background:linear-gradient(90deg,var(--pink),var(--blue));width:0%;transition:none;}

/* animation controller states */
body[data-state="question"] .option.correct{background:var(--option-bg);border-color:#e4e1ee;}
body[data-state="question"] .option.correct .option-text{color:#1a1a2e;}
/* hide answer-specific marks on question slide */
.body-q-only{display:none;}
/* hide question-only marks on answer slide */
.data-ans-only{display:none;}
`;

// Entrance + reveal animations driven by Web Animations API (seekable).
const ANIM_SCRIPT = `
(function(){
  const root=document.documentElement;
  const ANIMATIONS=[]; const SEEKABLE=[]; let settled=false;
  function create(el,keyframes,opts){
    const a=el.animate(keyframes,{duration:opts.duration||500,delay:opts.delay||0,easing:'cubic-bezier(.22,1,.36,1)',fill:'both',iterations:1,autoplay:false,pseudo:opts.pseudo});
    ANIMATIONS.push(a); SEEKABLE.push({a,el});
    return a;
  }
  window.__animationsReady=false;
  function seek(t){
    ANIMATIONS.forEach(a=>{a.currentTime=Math.min(t,a.effect.getTiming().duration+(a.effect.getTiming().delay||0));});
  }
  function settle(){
    if(settled)return; settled=true;
    seek(9999);
    document.body.setAttribute('data-settled','1');
    // pin progress bar width to target
    const bar=document.getElementById('progressFill'); const wrap=document.getElementById('progressWrap');
    if(bar&&wrap){ bar.style.width=wrap.dataset.target||'100%'; }
    window.__animationsReady=true;
    const ev=new CustomEvent('premiumReady');window.dispatchEvent(ev);
  }
  window.__seek=seek;
  window.__settle=settle;
  window.premiumSeek=seek;
  window.premiumSettle=settle;
})();
`;

// buildSkeleton returns { html, footerTextLeft, footerTextRight } so callers know
// what text appears where (kept for documentation). Rendering self-contained.
function slideHtml({kind, subject, subjectPart, qNo, total, question, options, answerIndex, explanation, progressPct, logoUri}) {
  const isAnswer = kind === 'answer';
  const safePart = String(subjectPart || 'भाग 1');
  const safeSubject = String(subject || 'सामान्य ज्ञान');
  const esc = (s)=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  const qBadgeLabel = `Q.${qNo}`;
  const questionCls = (question.length||0) > 150 ? 'tiny' : (question.length > 100 ? 'small' : '');
  const questionStyle = questionCls === 'tiny' ? 'font-size:38px;line-height:1.4;' :
                        questionCls === 'small' ? 'font-size:42px;line-height:1.45;' : '';

  let optionsHtml='';
  options.forEach((opt,i)=>{
    const letter = LETTERS[i] || String(i+1);
    const isCorrect = isAnswer && i === answerIndex;
    const cls=['option'];
    if(isCorrect) cls.push('correct');
    else if(isAnswer) cls.push('muted');
    const letterStyle = isCorrect ? 'background:linear-gradient(135deg,#16a34a,#15803d);color:#fff;' : '';
    const check = isCorrect ? '<span class="check">✓</span>' : '';
    optionsHtml += `
      <div class="${cls.join(' ')}" id="opt${i}" style="${isCorrect?'':''}">
        <div class="option-letter" style="${letterStyle}">${letter}</div>
        <div class="option-text">${esc(opt)}${check}</div>
      </div>`;
  });

  const checkMark = isAnswer && answerIndex>=0 ? `<div class="checkMark">✔ सही उत्तर: ${esc(options[answerIndex]||'')}</div>` : '';
  const explHtml = isAnswer && explanation ? `<div class="expl">${esc(explanation)}</div>` : '';

  const footerLeft = 'Smart Study Plus 2';
  const footerRight = 'Subscribe';
  const progressTarget = Math.min(100, Math.max(5, Math.round((qNo/Math.max(1,total))*100)));

  return `<!DOCTYPE html><html lang="hi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Premium Quiz</title>
<style>${FONT_FACE_CSS}${PREMIUM_THEME_CSS}</style></head>
<body data-state="${isAnswer?'answer':'question'}">
<div class="canvas">
  <div class="blob pink"></div><div class="blob blue"></div><div class="blob cyan"></div>
  <div class="ring"></div>
  <div class="header">
    <div class="topic-pill">${esc(safeSubject)} क्विज</div>
    <div class="part-pill">${safePart} | टॉप ${total} प्रश्न</div>
  </div>
  <div class="q-card-wrap">
    <div class="q-card">
      <div class="q-accent"></div>
      <div class="q-badge">${qBadgeLabel}</div>
      <div class="q-text" style="${questionStyle}">${esc(question)}</div>
    </div>
  </div>
  <div class="options-list">${optionsHtml}</div>
  ${checkMark}${explHtml}
  <div class="footer">
    <div class="footer-row">
      <div class="pill left">${esc(footerLeft)}</div>
      <div class="pill right"><div class="play-icon"></div>${esc(footerRight)}</div>
    </div>
    <div class="progress-wrap" id="progressWrap" data-target="${progressTarget}%">
      <div class="progress-fill" id="progressFill"></div>
    </div>
  </div>
</div>
<script>
${ANIM_SCRIPT}
(function(){
  const card=document.querySelector('.q-card');
  const badge=document.querySelector('.q-badge');
  const opts=document.querySelectorAll('.option');
  const topic=document.querySelector('.topic-pill');
  const part=document.querySelector('.part-pill');
  const bar=document.getElementById('progressFill');
  const wrap=document.getElementById('progressWrap');
  const totalEntrance=620;
  // card slides in from RIGHT
  createAnim(card,[{transform:'translateX(160px)',opacity:0},{transform:'translateX(0)',opacity:1}],{duration:600});
  // badge pop + slide
  createAnim(badge,[{transform:'translateX(140px) scale(.78)',opacity:0},{transform:'translateX(0) scale(1)',opacity:1}],{duration:560,delay:40});
  // header pills fade up
  createAnim(topic,[{transform:'translateY(-40px)',opacity:0},{transform:'translateY(0)',opacity:1}],{duration:480,delay:60});
  createAnim(part,[{transform:'translateY(-40px)',opacity:0},{transform:'translateY(0)',opacity:1}],{duration:480,delay:120});
  // options slide DOWN staggered
  opts.forEach((el,i)=>{
    createAnim(el,[{transform:'translateY(-46px)',opacity:0},{transform:'translateY(0)',opacity:1}],{duration:520,delay:180+i*70});
  });
  // answer highlight: correct option pop + dim others
  ${isAnswer ? `
  const correct=document.querySelector('.option.correct');
  if(correct){ createAnim(correct,[{transform:'scale(.96)'},{transform:'scale(1.02)'},{transform:'scale(1)'}],{duration:500,delay:260}); }
  opts.forEach((el,i)=>{ if(el.classList.contains('muted')){ el.style.opacity='.5'; createAnim(el,[{opacity:'1'},{opacity:'.45'}],{duration:400,delay:220}); } });
  ` : ''}
  // progress bar grows during hold (WAAPI-driven so it is seekable)
  if(bar&&wrap){
    const target=wrap.dataset.target||'100%';
    bar.style.width='0%';
    createAnim(bar,[{width:'0%'},{width:target}],{duration:700,delay:480});
  }
  function createAnim(el,k,o){ const a=el.animate(k,{duration:o.duration,delay:o.delay||0,easing:'cubic-bezier(.22,1,.36,1)',fill:'both',iterations:1,autoplay:false}); window.__anims=window.__anims||[]; window.__anims.push(a); }
  window.__seekAll=function(t){ window.__anims.forEach(a=>{const d=a.effect.getTiming(); a.currentTime=Math.min(t,d.duration+(d.delay||0));}); };
  window.__settleAll=function(){ window.__seekAll(9999); document.body.setAttribute('data-settled','1'); if(bar&&wrap){bar.style.transition='none';bar.style.width=wrap.dataset.target||'100%';} window.__ready=true; const ev=new CustomEvent('premiumReady');window.dispatchEvent(ev); };
  window.__ready=false;
})();
</script>
</body></html>`;
}

const { chromium } = require('playwright');

/**
 * Captures a single slide (question or answer) at its settled state.
 * Uses Playwright's clock API for deterministic frame-perfect rendering.
 */
async function captureSlide({browser, item, kind, profile = {}}) {
  const { width = 1080, height = 1920, deviceScaleFactor = 1 } = profile;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor,
  });
  const page = await context.newPage();

  const html = slideHtml({
    kind,
    subject: item.subject,
    subjectPart: item.subjectPart,
    qNo: item.qNo,
    total: item.total,
    question: item.question,
    options: item.options,
    answerIndex: item.answerIndex,
    explanation: item.explanation,
    progressPct: Math.min(100, Math.max(5, Math.round((item.qNo / Math.max(1, item.total)) * 100))),
    logoUri: null,
  });

  await page.setContent(html, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.fonts.ready);

  // Wait for fonts, images, and WAAPI animations to settle.
  await page.evaluate(async () => {
    await new Promise(r => setTimeout(r, 50)); // layout stabilization
    await window.premiumSettle(); // seek all animations to end + fire premiumReady
    return window.__ready;
  });

  const png = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width, height } });

  await page.close();
  await context.close();
  return png;
}

/**
 * Renders one question-answer pair, returning {questionPng, answerPng, item}.
 */
async function renderPair({browser, item, profile = {}}) {
  const questionPng = await captureSlide({browser, item, kind: 'question', profile});
  const answerPng = await captureSlide({browser, item, kind: 'answer', profile});
  return {questionPng, answerPng, item};
}

/**
 * Renders a batch of question-answer pairs efficiently (reuses one browser/context).
 * Items: array of {subject, subjectPart, qNo, total, question, options[4], answerIndex, explanation}.
 */
async function renderBatch({items, profile = {}, concurrency = 1}) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const results = [];
    for (let i = 0; i < items.length; i += concurrency) {
      const batch = items.slice(i, i + concurrency);
      const promises = batch.map(it => renderPair({browser, item: it, profile}));
      const batchResults = await Promise.all(promises);
      results.push(...batchResults);
    }
    return results;
  } finally {
    await browser.close().catch(() => {});
  }
}

module.exports={FONT_FACE_CSS,PREMIUM_THEME_CSS,slideHtml,LETTERS,renderPair,renderBatch};