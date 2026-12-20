import { SkFont } from '@shopify/react-native-skia';
type Font = SkFont;
import { PROFILE_FIT_BOUNDS, OutputProfile } from '@/types';

/**
 * TextFitter - Pure TypeScript port of fit-text.js and bright-fit-text.js
 * Binary search text fitting for slide rendering
 */

export interface TextFitResult {
  fontSize: number;
  lines: string[];
  fits: boolean;
}

export interface FitBounds {
  question: { max: number; min: number; minHard: number; maxLines: number };
  option: { max: number; min: number; minWrap: number };
  answer: { max: number; min: number };
  explanation: { max: number; min: number };
}

/**
 * Breaks text into lines that fit within maxWidth using greedy algorithm
 */
function breakTextIntoLines(
  text: string,
  font: Font,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(' ').filter(w => w.length > 0);
  if (words.length === 0) return [];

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

  return lines;
}

/**
 * Fits text within given bounds using binary search on font size
 */
export function fitText(
  text: string,
  font: Font,
  maxWidth: number,
  maxHeight: number,
  minSize: number,
  maxSize: number,
  maxLines: number = 1
): TextFitResult {
  if (!text.trim()) {
    return { fontSize: minSize, lines: [], fits: true };
  }

  let low = minSize;
  let high = maxSize;
  let bestSize = minSize;
  let bestLines: string[] = [];
  let bestFits = false;

  while (low <= high) {
    const mid = (low + high) / 2;
    font.setSize(mid);

    const lines = breakTextIntoLines(text, font, maxWidth, maxLines);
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
 * Fits single-line text (for option pills, badges, etc.)
 */
export function fitSingleLine(
  text: string,
  font: Font,
  maxWidth: number,
  minSize: number,
  maxSize: number
): TextFitResult {
  return fitText(text, font, maxWidth, Infinity, minSize, maxSize, 1);
}

/**
 * Fits text with truncation (adds ellipsis if needed)
 */
export function fitWithTruncation(
  text: string,
  font: Font,
  maxWidth: number,
  maxHeight: number,
  minSize: number,
  maxSize: number,
  maxLines: number = 1,
  ellipsis: string = '...'
): TextFitResult {
  const result = fitText(text, font, maxWidth, maxHeight, minSize, maxSize, maxLines);
  if (result.fits) return result;

  // Try with ellipsis on last line
  let low = minSize;
  let high = maxSize;
  let bestSize = minSize;
  let bestLines: string[] = [];
  let bestFits = false;

  while (low <= high) {
    const mid = (low + high) / 2;
    font.setSize(mid);

    const lines = breakTextWithEllipsis(text, font, maxWidth, maxLines, ellipsis);
    const lineHeight = font.getSize() * 1.25;
    const totalHeight = lines.length * lineHeight;

    if (totalHeight <= maxHeight + 1 && lines.length <= maxLines) {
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

function breakTextWithEllipsis(
  text: string,
  font: Font,
  maxWidth: number,
  maxLines: number,
  ellipsis: string
): string[] {
  const words = text.split(' ').filter(w => w.length > 0);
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

  // Add ellipsis to last line if truncated
  if (lines.length === maxLines && (lines[lines.length - 1]?.length ?? 0) < text.length) {
    const lastLine = lines[lines.length - 1];
    const ellipsisWidth = font.measureText(ellipsis);
    let truncated = lastLine;
    while (font.measureText(truncated + ellipsis).width > maxWidth && truncated.length > 0) {
      truncated = truncated.slice(0, -1);
    }
    lines[lines.length - 1] = truncated + ellipsis;
  }

  return lines;
}

/**
 * Measures text bounds for a given font
 */
export function measureText(text: string, font: Font): { width: number; height: number } {
  const width = font.measureText(text).width;
  const height = font.getSize() * 1.25;
  return { width, height };
}

/**
 * Calculates line height for a font
 */
export function getLineHeight(font: Font): number {
  return font.getSize() * 1.25;
}

/**
 * Calculates baseline offset for vertical centering
 */
export function getBaselineOffset(font: Font): number {
  const metrics = font.getMetrics();
  return (metrics.descent - metrics.ascent) / 2 - metrics.descent;
}

/**
 * Get profile-specific fit bounds
 */
export function getProfileFitBounds(profile: OutputProfile): FitBounds {
  return PROFILE_FIT_BOUNDS[profile];
}

/**
 * Get scaled bounds for a profile with scale factor
 */
export function getScaledFitBounds(profile: OutputProfile, scale: number): FitBounds {
  const base = PROFILE_FIT_BOUNDS[profile];
  return {
    question: {
      max: Math.round(base.question.max * scale),
      min: Math.round(base.question.min * scale),
      minHard: Math.round(base.question.minHard * scale),
      maxLines: base.question.maxLines,
    },
    option: {
      max: Math.round(base.option.max * scale),
      min: Math.round(base.option.min * scale),
      minWrap: Math.round(base.option.minWrap * scale),
    },
    answer: {
      max: Math.round(base.answer.max * scale),
      min: Math.round(base.answer.min * scale),
    },
    explanation: {
      max: Math.round(base.explanation.max * scale),
      min: Math.round(base.explanation.min * scale),
    },
  };
}

/**
 * Bright MCQ specific option positions (from CSS --opt-y and --opt-pitch)
 */
export function getBrightMcqOptPositions(
  profileHeight: number,
  scale: number
): { index: number; topPx: number }[] {
  const baseOptY = 520 * scale;
  const baseOptPitch = 120 * scale;
  return [0, 1, 2, 3].map(index => ({
    index,
    topPx: baseOptY + index * baseOptPitch,
  }));
}