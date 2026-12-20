import {
  Skia,
  SkCanvas,
  SkPaint,
  SkFont,
  SkTypeface,
  SkImage,
  SkRect,
  SkPoint,
  ImageFormat,
  PaintStyle,
  TileMode,
} from '@shopify/react-native-skia';
import {
  ThemeSpec,
  VisualTheme,
  OutputProfile,
  ProfileTransformOverride,
  ThemePalette,
  ThemeTypographyBounds,
  SafeZoneInsets,
  SlideRenderSpec,
  SlideKind,
  BrandOverlayConfig,
  PROFILE_FIT_BOUNDS,
} from '@/types';
import { THEMES, getTheme, OUTPUT_PROFILES } from '@/constants/themes';

type Canvas = SkCanvas;
type Paint = SkPaint;
type Font = SkFont;
type Typeface = SkTypeface;
type Rect = SkRect;
type Point = SkPoint;
type Transform = {
  scale: number;
  tx: number;
  ty: number;
  showCtaButtons: boolean;
  hideDecorativeRing: boolean;
};

/**
 * ThemeEngine - Pure TypeScript port of Kotlin ThemeEngine
 * Renders quiz slides using Skia Canvas (react-native-skia)
 * No native dependencies - works with Expo Go
 */

// Font cache
const fontCache = new Map<string, Font>();

// Asset cache (base64 PNGs)
const assetCache = new Map<string, SkImage>();

/**
 * Load a font from assets
 */
async function loadFont(fontFamily: string, weight: number = 400): Promise<Font> {
  const key = `${fontFamily}_${weight}`;
  if (fontCache.has(key)) return fontCache.get(key)!;

  // Map font family names to actual font files
  const fontMap: Record<string, string> = {
    'NotoSansDevanagari': 'NotoSansDevanagari',
    'Poppins': 'Poppins',
    'Mukta': 'Mukta',
    'Baloo2': 'Baloo2',
    'PlayfairDisplay': 'PlayfairDisplay',
    'NSD': 'NotoSansDevanagari',
    'Pop': 'Poppins',
  };

  const actualFamily = fontMap[fontFamily] || fontFamily;
  const weightMap: Record<number, string> = {
    100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular',
    500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black'
  };

  const weightName = weightMap[weight] || 'Regular';
  const fontName = `${actualFamily}-${weightName}`;

  try {
    // Load font data if available via Skia.Data
    const data = await Skia.Data.fromURI(`assets/fonts/${fontName}.ttf`).catch(() => null);
    const typeface = data ? Skia.Typeface.MakeFreeTypeFaceFromData(data) : null;
    if (typeface) {
      const font = Skia.Font(typeface);
      fontCache.set(key, font);
      return font;
    }
  } catch (e) {
    console.warn(`Failed to load font ${fontName}, using default`);
  }

  // Fallback to default
  const defaultFont = Skia.Font();
  fontCache.set(key, defaultFont);
  return defaultFont;
}

/**
 * Get or create a Paint object for text rendering
 */
function createTextPaint(
  font: Font,
  fontSize: number,
  color: Float32Array | string | number,
  align: 'left' | 'center' | 'right' = 'left'
): Paint {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  if (typeof color === 'string') {
    paint.setColor(Skia.Color(color));
  } else if (typeof color === 'number') {
    paint.setColor(Skia.Color(`#${(color >>> 0).toString(16).padStart(8, '0')}`));
  } else {
    paint.setColor(color);
  }
  font.setSize(fontSize);
  void align;
  return paint;
}

/**
 * Binary search text fitting - port of fit-text.js
 */
function fitText(
  text: string,
  font: Font,
  maxWidth: number,
  maxHeight: number,
  minSize: number,
  maxSize: number,
  maxLines: number = 1
): { fontSize: number; lines: string[]; fits: boolean } {
  if (!text.trim()) return { fontSize: minSize, lines: [], fits: true };

  let low = minSize;
  let high = maxSize;
  let bestSize = minSize;
  let bestLines: string[] = [];
  let bestFits = false;

  const words = text.split(' ').filter(w => w.length > 0);

  while (low <= high) {
    const mid = (low + high) / 2;
    font.setSize(mid);

    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const width = font.measureText(testLine).width;
      
      if (width <= maxWidth) {
        currentLine = testLine;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          if (lines.length >= maxLines) break;
        }
        currentLine = word;
      }
    }
    if (currentLine && lines.length < maxLines) {
      lines.push(currentLine);
    }

    const lineHeight = font.getSize() * 1.25;
    const totalHeight = lines.length * lineHeight;
    const fitsWidth = lines.every(line => font.measureText(line).width <= maxWidth + 1);
    const fitsHeight = totalHeight <= maxHeight + 1;
    const fitsLines = lines.length <= maxLines;

    if (fitsWidth && fitsHeight && fitsLines) {
      bestSize = mid;
      bestLines = lines;
      bestFits = true;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return { fontSize: bestSize, lines: bestLines, fits: bestFits };
}

/**
 * Calculate transform for profile
 */
function calculateTransform(
  profile: OutputProfile,
  baseWidth: number,
  baseHeight: number,
  override?: ProfileTransformOverride
): Transform {
  const scale = override?.scale ?? 1.0;
  const offsetY = override?.offsetYPx ?? 0;
  const showCta = override?.showCtaButtons ?? OUTPUT_PROFILES[profile].defaultShowCtaButtons;
  const hideDecorativeRing = override?.hideDecorativeRing ?? false;

  const tx = (baseWidth - OUTPUT_PROFILES[profile].width * scale) / 2;
  const ty = (baseHeight - OUTPUT_PROFILES[profile].height * scale) / 2 + offsetY;

  return { scale, tx, ty, showCtaButtons: showCta, hideDecorativeRing };
}

/**
 * Main ThemeEngine class
 */
export class ThemeEngine {
  private theme: ThemeSpec;
  private profile: OutputProfile;
  private width: number;
  private height: number;
  private transform: Transform;
  private brand: BrandOverlayConfig;

  constructor(
    themeId: VisualTheme,
    profile: OutputProfile,
    spec: Partial<SlideRenderSpec> = {}
  ) {
    this.theme = getTheme(themeId);
    this.profile = profile;
    this.width = OUTPUT_PROFILES[profile].width;
    this.height = OUTPUT_PROFILES[profile].height;
    
    const override = this.theme.profileOverrides[profile];
    this.transform = calculateTransform(profile, 1080, 1920, override);
    
    this.brand = {
      channelName: spec.brand?.channelName || this.theme.defaults.channelName || 'Exam IQ Bharat',
      showSubscribedPill: spec.brand?.showSubscribedPill ?? (this.theme.defaults.showSubscribedPill === 'true'),
      subscribedText: spec.brand?.subscribedText || this.theme.defaults.subscribedText || 'Subscribed',
      progressMode: spec.brand?.progressMode || (this.theme.defaults.progressMode as any) || 'static',
      timerSeconds: spec.brand?.timerSeconds || parseInt(this.theme.defaults.timerSeconds || '10'),
      showExplanation: spec.brand?.showExplanation ?? (this.theme.defaults.showExplanation === 'true'),
      showCtaButtons: spec.brand?.showCtaButtons ?? this.transform.showCtaButtons,
    };
  }

  /**
   * Render a slide to SkImage (PNG)
   */
  async renderSlide(spec: SlideRenderSpec): Promise<SkImage> {
    const surface = Skia.Surface.Make(this.width, this.height);
    if (!surface) {
      throw new Error('Failed to create Skia surface');
    }
    const canvas = surface.getCanvas();

    // Apply transform
    canvas.save();
    canvas.scale(this.transform.scale, this.transform.scale);
    canvas.translate(this.transform.tx, this.transform.ty);

    // Draw background
    this.drawBackground(canvas);

    // Draw decorative elements
    if (!this.transform.hideDecorativeRing) {
      this.drawDecorativeElements(canvas);
    }

    // Draw slide content based on kind
    switch (spec.slideKind) {
      case 'quiz_question':
        await this.drawQuestionSlide(canvas, spec);
        break;
      case 'quiz_answer':
        await this.drawAnswerSlide(canvas, spec);
        break;
      case 'quiz_timer':
        await this.drawTimerSlide(canvas, spec);
        break;
      case 'quiz_comment_challenge':
        await this.drawCommentChallengeSlide(canvas, spec);
        break;
      case 'cta_outro':
        await this.drawCtaOutroSlide(canvas, spec);
        break;
      case 'hook_title':
        await this.drawHookTitleSlide(canvas, spec);
        break;
      case 'thumbnail':
        await this.drawThumbnailSlide(canvas, spec);
        break;
      default:
        await this.drawStandardSlide(canvas, spec);
    }

    // Draw brand overlay
    if (this.transform.showCtaButtons) {
      this.drawBrandOverlay(canvas, spec);
    }

    canvas.restore();
    
    return surface.makeImageSnapshot();
  }

  // ==================== Background & Decorative ====================

  private drawBackground(canvas: Canvas) {
    const gradient = Skia.Shader.MakeLinearGradient(
      { x: 0, y: 0 },
      { x: 0, y: this.height },
      this.theme.palette.backgroundGradientHex.map((c: string) => Skia.Color(c)),
      null,
      TileMode.Clamp
    );
    const paint = Skia.Paint();
    paint.setShader(gradient);
    canvas.drawRect(Skia.XYWHRect(0, 0, this.width, this.height), paint);
  }

  private drawDecorativeElements(canvas: Canvas) {
    // Override in subclasses for theme-specific decorations
  }

  // ==================== Slide Rendering ====================

  private async drawQuestionSlide(canvas: Canvas, spec: SlideRenderSpec) {
    const centerX = this.width / 2;
    const safeTop = this.theme.safeZone.topPx * this.transform.scale;
    const contentWidth = this.width - this.theme.safeZone.leftPx * this.transform.scale - this.theme.safeZone.rightPx * this.transform.scale;
    const contentLeft = this.theme.safeZone.leftPx * this.transform.scale;

    let currentY = safeTop + 100 * this.transform.scale;

    // Part/Series badge
    if (spec.partLabel || spec.seriesLabel) {
      currentY += this.drawSubPill(canvas, spec, centerX, currentY);
    }

    // Question number badge
    currentY += this.drawQuestionBadge(canvas, spec.questionNumber, centerX, currentY);

    // Question text
    const questionFont = await loadFont(this.theme.fontFamilies[0], 700);
    const questionFit = fitText(
      spec.questionText,
      questionFont,
      contentWidth,
      this.height * 0.4,
      this.theme.typographyBounds.questionMinPx * this.transform.scale,
      this.theme.typographyBounds.questionMaxPx * this.transform.scale,
      3
    );
    questionFont.setSize(questionFit.fontSize);

    const questionPaint = createTextPaint(questionFont, questionFit.fontSize, Skia.Color(this.theme.palette.textHex), 'center');
    currentY += this.drawMultilineText(canvas, questionFit.lines, questionPaint, questionFont, contentLeft, currentY, contentWidth, 'center');

    // Options
    currentY += 40 * this.transform.scale;
    this.drawOptions(canvas, spec, contentLeft, currentY, contentWidth);
  }

  private async drawAnswerSlide(canvas: Canvas, spec: SlideRenderSpec) {
    const centerX = this.width / 2;
    const contentWidth = this.width - this.theme.safeZone.leftPx * this.transform.scale - this.theme.safeZone.rightPx * this.transform.scale;
    const contentLeft = this.theme.safeZone.leftPx * this.transform.scale;

    let currentY = this.theme.safeZone.topPx * this.transform.scale + 100 * this.transform.scale;

    // Correct badge
    currentY += this.drawCorrectBadge(canvas, centerX, currentY);

    // Question text
    const questionFont = await loadFont(this.theme.fontFamilies[0], 700);
    const questionFit = fitText(spec.questionText, questionFont, contentWidth, this.height * 0.2, 28 * this.transform.scale, 36 * this.transform.scale, 2);
    questionFont.setSize(questionFit.fontSize);
    const questionPaint = createTextPaint(questionFont, questionFit.fontSize, Skia.Color(this.theme.palette.textHex), 'center');
    currentY += this.drawMultilineText(canvas, questionFit.lines, questionPaint, questionFont, contentLeft, currentY, contentWidth, 'center');

    currentY += 30 * this.transform.scale;

    // Correct answer
    const correctOption = spec.options[spec.correctIndex] || '';
    const answerFont = await loadFont(this.theme.fontFamilies[0], 700);
    const answerFit = fitText(correctOption, answerFont, contentWidth, this.height * 0.15, 36 * this.transform.scale, 48 * this.transform.scale, 1);
    answerFont.setSize(answerFit.fontSize);
    const answerPaint = createTextPaint(answerFont, answerFit.fontSize, Skia.Color(this.theme.palette.correctHex), 'center');

    // Answer background
    const lineHeight = answerFont.getSize() * 1.25;
    const answerBgRect = Skia.XYWHRect(
      contentLeft,
      currentY - lineHeight * 0.8,
      contentWidth,
      answerFit.lines.length * lineHeight + 20 * this.transform.scale
    );
    const bgPaint = Skia.Paint();
    bgPaint.setColor(Skia.Color(this.theme.palette.correctHex + '33'));
    canvas.drawRRect(Skia.RRectXY(answerBgRect, 20 * this.transform.scale, 20 * this.transform.scale), bgPaint);

    currentY += this.drawMultilineText(canvas, answerFit.lines, answerPaint, answerFont, contentLeft, currentY, contentWidth, 'center');

    // Explanation
    if (spec.explanationText) {
      currentY += 30 * this.transform.scale;
      const explFont = await loadFont(this.theme.fontFamilies[0], 400);
      const explFit = fitText(spec.explanationText, explFont, contentWidth, this.height * 0.2, 28 * this.transform.scale, 34 * this.transform.scale, 3);
      explFont.setSize(explFit.fontSize);
      const explPaint = createTextPaint(explFont, explFit.fontSize, Skia.Color(this.theme.palette.highlightHex), 'center');
      this.drawMultilineText(canvas, explFit.lines, explPaint, explFont, contentLeft, currentY, contentWidth, 'center');
    }
  }

  private async drawTimerSlide(canvas: Canvas, spec: SlideRenderSpec) {
    await this.drawQuestionSlide(canvas, spec);
    if (this.brand.progressMode !== 'off') {
      this.drawTimerBar(canvas);
    }
  }

  private async drawCommentChallengeSlide(canvas: Canvas, spec: SlideRenderSpec) {
    const centerX = this.width / 2;
    const contentWidth = this.width - this.theme.safeZone.leftPx * this.transform.scale - this.theme.safeZone.rightPx * this.transform.scale;
    const contentLeft = this.theme.safeZone.leftPx * this.transform.scale;

    const currentY = this.height / 2 - 100 * this.transform.scale;
    const challengeFont = await loadFont(this.theme.fontFamilies[0], 700);
    const challengeText = `सवाल नंबर ${spec.questionNumber} का जवाब कमेंट में दें!`;
    const challengeFit = fitText(challengeText, challengeFont, contentWidth, this.height * 0.2, 36 * this.transform.scale, 48 * this.transform.scale, 2);
    challengeFont.setSize(challengeFit.fontSize);
    const challengePaint = createTextPaint(challengeFont, challengeFit.fontSize, Skia.Color(this.theme.palette.accentHex), 'center');
    this.drawMultilineText(canvas, challengeFit.lines, challengePaint, challengeFont, contentLeft, currentY, contentWidth, 'center');
  }

  private async drawCtaOutroSlide(canvas: Canvas, spec: SlideRenderSpec) {
    const centerX = this.width / 2;
    const contentWidth = this.width - this.theme.safeZone.leftPx * this.transform.scale - this.theme.safeZone.rightPx * this.transform.scale;
    const contentLeft = this.theme.safeZone.leftPx * this.transform.scale;

    let currentY = this.height / 2 - 150 * this.transform.scale;

    // Subscribe button
    currentY += await this.drawSubscribeButton(canvas, centerX, currentY);

    // Channel name
    const channelFont = await loadFont(this.theme.fontFamilies[0], 400);
    const channelPaint = createTextPaint(channelFont, 36 * this.transform.scale, Skia.Color(this.theme.palette.textHex), 'center');
    this.drawMultilineText(canvas, [this.brand.channelName], channelPaint, channelFont, contentLeft, currentY, contentWidth, 'center');
  }

  private async drawHookTitleSlide(canvas: Canvas, spec: SlideRenderSpec) {
    const centerX = this.width / 2;
    const contentWidth = this.width - this.theme.safeZone.leftPx * this.transform.scale - this.theme.safeZone.rightPx * this.transform.scale;
    const contentLeft = this.theme.safeZone.leftPx * this.transform.scale;

    let currentY = this.height / 2 - 100 * this.transform.scale;

    const titleFont = await loadFont(this.theme.fontFamilies[0], 800);
    const titleFit = fitText(spec.titleText, titleFont, contentWidth, this.height * 0.3, 48 * this.transform.scale, this.theme.typographyBounds.titleMaxPx * this.transform.scale, 2);
    titleFont.setSize(titleFit.fontSize);
    const titlePaint = createTextPaint(titleFont, titleFit.fontSize, Skia.Color(this.theme.palette.textHex), 'center');
    this.drawMultilineText(canvas, titleFit.lines, titlePaint, titleFont, contentLeft, currentY, contentWidth, 'center');
  }

  private async drawThumbnailSlide(canvas: Canvas, spec: SlideRenderSpec) {
    await this.drawQuestionSlide(canvas, spec);
  }

  private async drawStandardSlide(canvas: Canvas, spec: SlideRenderSpec) {
    await this.drawQuestionSlide(canvas, spec);
  }

  // ==================== Helper Drawing Methods ====================

  private drawMultilineText(
    canvas: Canvas,
    lines: string[],
    paint: Paint,
    font: Font,
    left: number,
    top: number,
    maxWidth: number,
    align: 'left' | 'center' | 'right'
  ): number {
    if (lines.length === 0) return 0;
    const lineHeight = font.getSize() * 1.25;
    let currentY = top;
    const descent = font.getMetrics().descent;

    for (const line of lines) {
      const lineWidth = font.measureText(line).width;
      const x = align === 'center' ? left + (maxWidth - lineWidth) / 2 : align === 'right' ? left + maxWidth - lineWidth : left;
      canvas.drawText(line, x, currentY + descent, paint, font);
      currentY += lineHeight;
    }
    return lines.length * lineHeight;
  }

  private drawSubPill(canvas: Canvas, spec: SlideRenderSpec, centerX: number, y: number): number {
    const text = `${spec.partLabel}${spec.seriesLabel ? ` | ${spec.seriesLabel}` : ''}`;
    const font = Skia.Font();
    font.setSize(32 * this.transform.scale);
    const paint = createTextPaint(font, 32 * this.transform.scale, Skia.Color(this.theme.palette.accentHex), 'center');
    
    const bounds = font.measureText(text).width;
    const pillWidth = bounds + 40;
    const pillHeight = 28 * this.transform.scale + 20;

    const pillRect = Skia.XYWHRect(centerX - pillWidth / 2, y, pillWidth, pillHeight);
    const bgPaint = Skia.Paint();
    bgPaint.setColor(Skia.Color(this.theme.palette.primaryHex));
    canvas.drawRRect(Skia.RRectXY(pillRect, 20 * this.transform.scale, 20 * this.transform.scale), bgPaint);
    
    canvas.drawText(text, centerX - bounds / 2, y + pillHeight / 2 + font.getMetrics().descent / 2, paint, font);
    return pillHeight + 10 * this.transform.scale;
  }

  private drawQuestionBadge(canvas: Canvas, questionNumber: number, centerX: number, y: number): number {
    const text = questionNumber.toString();
    const font = Skia.Font();
    const digitCount = text.length;
    const badgeSize = digitCount === 1 ? 100 : digitCount === 2 ? 120 : 140;
    const fontSize = digitCount === 1 ? 52 : digitCount === 2 ? 40 : 30;
    
    font.setSize(fontSize * this.transform.scale);
    const paint = createTextPaint(font, fontSize * this.transform.scale, Skia.Color(this.theme.palette.textHex), 'center');
    
    const bounds = font.measureText(text).width;
    const badgeRect = Skia.XYWHRect(
      centerX - badgeSize * this.transform.scale / 2,
      y,
      badgeSize * this.transform.scale,
      badgeSize * this.transform.scale
    );
    const bgPaint = Skia.Paint();
    bgPaint.setColor(Skia.Color(this.theme.palette.primaryHex));
    canvas.drawRRect(Skia.RRectXY(badgeRect, badgeRect.width / 2, badgeRect.height / 2), bgPaint);
    
    canvas.drawText(text, centerX - bounds / 2, y + badgeRect.height / 2 + font.getMetrics().descent / 2, paint, font);
    return badgeSize * this.transform.scale + 20 * this.transform.scale;
  }

  private drawCorrectBadge(canvas: Canvas, centerX: number, y: number): number {
    const text = 'सही जवाब';
    const font = Skia.Font();
    font.setSize(36 * this.transform.scale);
    const paint = createTextPaint(font, 36 * this.transform.scale, Skia.Color(this.theme.palette.correctHex), 'center');
    
    const bounds = font.measureText(text).width;
    const badgeWidth = bounds + 40;
    const badgeHeight = 28 * this.transform.scale + 20;

    const badgeRect = Skia.XYWHRect(
      centerX - badgeWidth / 2,
      y,
      badgeWidth,
      badgeHeight
    );
    const bgPaint = Skia.Paint();
    bgPaint.setColor(Skia.Color(this.theme.palette.correctHex));
    canvas.drawRRect(Skia.RRectXY(badgeRect, 20 * this.transform.scale, 20 * this.transform.scale), bgPaint);
    canvas.drawText(text, centerX - bounds / 2, y + badgeHeight / 2 + font.getMetrics().descent / 2, paint, font);
    return badgeHeight + 20 * this.transform.scale;
  }

  private async drawOptions(canvas: Canvas, spec: SlideRenderSpec, left: number, top: number, contentWidth: number) {
    const letters = ['A', 'B', 'C', 'D'];
    const optionHeight = 80 * this.transform.scale;
    const optionSpacing = 16 * this.transform.scale;

    for (let i = 0; i < spec.options.length; i++) {
      const optionY = top + i * (optionHeight + optionSpacing);
      const isCorrect = i === spec.correctIndex;

      // Option background
      const optionRect = Skia.XYWHRect(left, optionY, contentWidth, optionHeight);
      const bgPaint = Skia.Paint();
      bgPaint.setColor(isCorrect 
        ? Skia.Color(this.theme.palette.correctHex + '33') 
        : Skia.Color(this.theme.palette.cardHex)
      );
      canvas.drawRRect(Skia.RRectXY(optionRect, 16 * this.transform.scale, 16 * this.transform.scale), bgPaint);

      // Border
      const borderPaint = Skia.Paint();
      borderPaint.setStyle(PaintStyle.Stroke);
      borderPaint.setStrokeWidth(2 * this.transform.scale);
      borderPaint.setColor(isCorrect 
        ? Skia.Color(this.theme.palette.correctHex) 
        : Skia.Color(this.theme.palette.primaryHex)
      );
      canvas.drawRRect(Skia.RRectXY(optionRect, 16 * this.transform.scale, 16 * this.transform.scale), borderPaint);

      // Letter circle
      const circleRadius = 24 * this.transform.scale;
      const circleX = left + circleRadius + 16 * this.transform.scale;
      const circleY = optionY + optionHeight / 2;

      const circlePaint = Skia.Paint();
      circlePaint.setColor(isCorrect 
        ? Skia.Color(this.theme.palette.correctHex) 
        : Skia.Color(this.theme.palette.primaryHex)
      );
      canvas.drawCircle(circleX, circleY, circleRadius, circlePaint);

      // Letter
      const letterFont = Skia.Font();
      letterFont.setSize(28 * this.transform.scale);
      const letterPaint = createTextPaint(letterFont, 28 * this.transform.scale, Skia.Color(this.theme.palette.textHex), 'center');
      const letterBounds = letterFont.measureText(letters[i]).width;
      canvas.drawText(letters[i], circleX - letterBounds / 2, circleY + letterFont.getMetrics().descent / 2, letterPaint, letterFont);

      // Option text
      const textFont = await loadFont(this.theme.fontFamilies[0], 400);
      const textPaint = createTextPaint(textFont, 36 * this.transform.scale, Skia.Color(this.theme.palette.textHex), 'left');
      const textX = circleX + circleRadius + 16 * this.transform.scale;
      const textWidth = contentWidth - (textX - left) - 16 * this.transform.scale;

      const textFit = fitText(spec.options[i], textFont, textWidth, optionHeight, 28 * this.transform.scale, 36 * this.transform.scale, 1);
      textFont.setSize(textFit.fontSize);
      
      this.drawMultilineText(canvas, textFit.lines, textPaint, textFont, textX, optionY + optionHeight / 2, textWidth, 'left');
    }
  }

  private drawTimerBar(canvas: Canvas) {
    const barHeight = 8 * this.transform.scale;
    const barY = this.height - this.theme.safeZone.bottomPx * this.transform.scale - barHeight - 20 * this.transform.scale;
    const barWidth = this.width - this.theme.safeZone.leftPx * this.transform.scale - this.theme.safeZone.rightPx * this.transform.scale;
    const barLeft = this.theme.safeZone.leftPx * this.transform.scale;

    // Background
    const bgPaint = Skia.Paint();
    bgPaint.setColor(Skia.Color('#33FFFFFF'));
    canvas.drawRRect(
      Skia.RRectXY(Skia.XYWHRect(barLeft, barY, barWidth, barHeight), barHeight / 2, barHeight / 2),
      bgPaint
    );

    // Progress (animated in real implementation)
    const progressPaint = Skia.Paint();
    progressPaint.setColor(Skia.Color(this.theme.palette.primaryHex));
    canvas.drawRRect(
      Skia.RRectXY(Skia.XYWHRect(barLeft, barY, barWidth * 0.5, barHeight), barHeight / 2, barHeight / 2),
      progressPaint
    );
  }

  private async drawSubscribeButton(canvas: Canvas, centerX: number, y: number): Promise<number> {
    const text = 'SUBSCRIBE';
    const font = Skia.Font();
    font.setSize(32 * this.transform.scale);
    const paint = createTextPaint(font, 32 * this.transform.scale, Skia.Color(this.theme.palette.textHex), 'center');
    
    const bounds = font.measureText(text).width;
    const btnWidth = bounds + 60 * this.transform.scale;
    const btnHeight = 28 * this.transform.scale + 30 * this.transform.scale;

    const btnRect = Skia.XYWHRect(
      centerX - btnWidth / 2,
      y,
      btnWidth,
      btnHeight
    );
    const bgPaint = Skia.Paint();
    bgPaint.setColor(Skia.Color(this.theme.palette.primaryHex));
    canvas.drawRRect(Skia.RRectXY(btnRect, btnHeight / 2, btnHeight / 2), bgPaint);
    canvas.drawText(text, centerX - bounds / 2, y + btnHeight / 2 + font.getMetrics().descent / 2, paint, font);
    return btnHeight + 20 * this.transform.scale;
  }

  private drawBrandOverlay(canvas: Canvas, spec: SlideRenderSpec) {
    // Channel name at top
    const channelFont = Skia.Font();
    channelFont.setSize(28 * this.transform.scale);
    const channelPaint = createTextPaint(channelFont, 28 * this.transform.scale, Skia.Color(this.theme.palette.textHex), 'left');
    
    const words = this.brand.channelName.split(' ');
    let x = this.theme.safeZone.leftPx * this.transform.scale + 20 * this.transform.scale;
    const y = this.theme.safeZone.topPx * this.transform.scale + 20 * this.transform.scale;

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      channelFont.setSize(28 * this.transform.scale);
      const bounds = channelFont.measureText(word).width;
      canvas.drawText(word, x, y + 28 * this.transform.scale, channelPaint, channelFont);
      x += bounds + 10 * this.transform.scale;
    }

    // Subscribed pill
    if (this.brand.showSubscribedPill) {
      const subText = this.brand.subscribedText;
      const subFont = Skia.Font();
      subFont.setSize(20 * this.transform.scale);
      const subPaint = createTextPaint(subFont, 20 * this.transform.scale, Skia.Color(this.theme.palette.textHex), 'left');
      const bounds = subFont.measureText(subText).width;
      const pillX = this.width - this.theme.safeZone.rightPx * this.transform.scale - bounds - 40 * this.transform.scale;
      const pillY = this.theme.safeZone.topPx * this.transform.scale + 20 * this.transform.scale;

      const pillRect = Skia.XYWHRect(
        pillX, pillY,
        bounds + 30 * this.transform.scale,
        28 * this.transform.scale + 20 * this.transform.scale
      );
      const bgPaint = Skia.Paint();
      bgPaint.setColor(Skia.Color(this.theme.palette.primaryHex));
      canvas.drawRRect(Skia.RRectXY(pillRect, 20 * this.transform.scale, 20 * this.transform.scale), bgPaint);
      canvas.drawText(subText, pillX + 15 * this.transform.scale, pillY + 24 * this.transform.scale, subPaint, subFont);
    }
  }
}

/**
 * Factory function to create theme engine
 */
export function createThemeEngine(
  themeId: VisualTheme,
  profile: OutputProfile,
  spec: Partial<SlideRenderSpec>
): ThemeEngine {
  return new ThemeEngine(themeId, profile, spec);
}

/**
 * Render a slide to base64 PNG
 */
export async function renderSlideToBase64(
  themeId: VisualTheme,
  profile: OutputProfile,
  spec: SlideRenderSpec
): Promise<string> {
  const engine = createThemeEngine(themeId, profile, spec);
  const image = await engine.renderSlide(spec);
  const data = image.encodeToBytes(ImageFormat.PNG);
  return `data:image/png;base64,${btoa(String.fromCharCode(...new Uint8Array(data)))}`;
}