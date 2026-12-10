import { TextLayout } from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";

type LockupBox = { x: number; y: number; width: number; height: number };

/** Pixel boxes of the mark and wordmark, and the wordmark's font size. */
type LockupGeometry = {
  mark: LockupBox;
  wordmarkFontSize: number;
  wordmark: LockupBox | undefined;
};

type LockupGeometryOptions = {
  logo: Readonly<{ height?: number; aspectRatio?: number }>;
  wordmark?: string | undefined;
  cta?: object | undefined;
  width: number;
  height: number;
  text: ResolvedVideoSemantic["text"];
};

function _getGeometry({
  logo,
  wordmark,
  cta,
  width,
  height,
  text,
}: Readonly<LockupGeometryOptions>): LockupGeometry {
  const wordmarkRole = text.stage.wordmark;
  const markHeight = logo.height ?? Math.round(height * 0.167);
  const markWidth = markHeight * (logo.aspectRatio ?? 1);
  const wordmarkFontSize = markHeight * 0.72;
  const gap = markHeight * 0.22;
  const wordmarkWidth = wordmark
    ? TextLayout.measureTextWidth({
        text: wordmark,
        fontSize: wordmarkFontSize,
        role: wordmarkRole,
        defaultLineHeight: 1,
        classicScale: 1.05,
      })
    : 0;
  const groupWidth = markWidth + (wordmark ? gap + wordmarkWidth : 0);
  const left = (width - groupWidth) / 2;
  const top = height * (cta ? 0.235 : 0.445) - markHeight / 2;
  const mark = { x: left, y: top, width: markWidth, height: markHeight };
  const wordmarkBox = wordmark
    ? {
        x: left + markWidth + gap,
        y: top,
        width: wordmarkWidth,
        height: markHeight,
      }
    : undefined;
  return { mark, wordmarkFontSize, wordmark: wordmarkBox };
}

/**
 * Brand lockup geometry. `BrandLockupScene` draws with it, and
 * `evaluateBarOrWindowShot` runs it as the wordmark check, so the wordmark
 * is measured once, the way it is drawn.
 */
export const BrandLockupLayout = {
  /** Pixel boxes of the mark and wordmark, centred together as one lockup. */
  getGeometry: _getGeometry,
};
