import { prop } from "@avandar/utils";
import { StageTheme } from "../../../scenes/StageTheme/StageTheme";
import { getTextLayoutFromText } from "../../../textMetrics/getTextLayoutFromText";
import { TEXT_METRICS_LIMITS } from "../../../textMetrics/textMetrics.constants";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { CuratedFontInstances } from "../../../videoTheme/videoFontRegistry/CuratedFontInstances";
import type {
  TextLayoutLine,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { VideoFontId } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { CSSProperties } from "react";

type CopyOptions = {
  text: string;
  role: Readonly<ResolvedTypeStyle>;
  /** The drawn size, in stage pixels. */
  fontSize: number;
  width: number;
};
/** One row of words and how far its letters reach from its baseline. */
export type StageRow = Readonly<{
  text: string;
  width: number;
  above: number;
  below: number;
}>;
/** Words broken into rows, and the type to draw them in. */
export type StageCopy = Readonly<{
  rows: readonly StageRow[];
  fontSize: number;
  lineHeight: number;
  /** From the top of a row to its baseline. */
  baseline: number;
  /** How far letters like g and p hang below the baseline. */
  descent: number;
  /** How thick the upright strokes of the letters are. */
  upright: number;
  style: CSSProperties;
}>;

/**
 * The faces without a metric record, each with a recorded face that sets the
 * same words at least about as wide.
 */
const MEASURED_FONTS: Partial<Record<VideoFontId, VideoFontId>> = {
  figtree: "figtreeStudio",
  arial: "inter",
  courier: "jetbrainsMono",
  systemMono: "jetbrainsMono",
};
/**
 * Rows are placed by their ink. Measured this far apart, a theme's tight line
 * height refuses no words.
 */
const MEASURED_LINE_HEIGHT = 4;
/** Letters that hang below the baseline in every face. */
const HANGING_LETTERS = "gjpqy";
/** Characters that are one upright stroke, some of them with a foot. */
const UPRIGHT_LETTERS = "lI|";

/** The type a role is measured in: a recorded face in its nearest weight. */
function _getMeasuredStyle({
  role,
  fontSize,
}: Readonly<Pick<CopyOptions, "role" | "fontSize">>): TextStyle {
  const fontId = MEASURED_FONTS[role.fontId] ?? role.fontId;
  const [fontWeight] = CuratedFontInstances.all
    .filter((instance) => {
      return instance.fontId === fontId;
    })
    .map(({ font }) => {
      return font.weight;
    })
    .sort((one, other) => {
      const [distance, otherDistance] = [one, other].map((weight) => {
        return Math.abs(weight - role.fontWeight);
      });
      return distance - otherDistance;
    });
  const style = getTextStyleFromTypeStyle({
    role: {
      ...role,
      fontId,
      fontWeight,
      fontStyle: "normal",
      fontVariantNumeric: "normal",
      textTransform: "none",
      lineHeight: undefined,
    },
    sizePx: fontSize,
    defaultLineHeight: MEASURED_LINE_HEIGHT,
  });
  if (!style.ok || style.value.profile !== "generic") {
    throw new Error(`No recorded face draws like ${role.fontId}`);
  }
  return style.value;
}

/** The text with a wide letter for each character the face does not record. */
function _getMeasurableText({
  text,
  font,
}: Readonly<{ text: string; font: TextStyle["font"] }>): string {
  return Array.from(text)
    .map((character) => {
      return font.glyphs[character.codePointAt(0)!]
        ? character
        : "W".repeat(character.length);
    })
    .join("");
}

function _getGlyphBounds({
  characters,
  font,
}: Readonly<{ characters: string; font: TextStyle["font"] }>) {
  return Array.from(characters).flatMap((character) => {
    const bounds = font.glyphs[character.codePointAt(0)!]?.bounds;
    return bounds ? [bounds] : [];
  });
}

/**
 * The text in rows no wider than a width. The ink of two rows may stick out on
 * different sides, so that together they are wider than either. Rows then
 * break sooner by as much.
 */
function _getLines({
  text,
  style,
  width,
}: Readonly<{
  text: string;
  style: TextStyle;
  width: number;
}>): readonly TextLayoutLine[] {
  const layout = getTextLayoutFromText({
    text,
    style,
    constraints: {
      width,
      maxLines: TEXT_METRICS_LIMITS.maxLines,
      breakLongWords: true,
    },
  });
  if (layout.ok) {
    return layout.value.lines;
  }
  const [{ reason, requiredWidth = Infinity }] = layout.issues;
  const narrower = width - Math.max(1, requiredWidth - width);
  if (reason !== "word-overflow" || narrower < style.fontSize) {
    throw new Error(`Words cannot be broken into rows (${reason})`);
  }
  return _getLines({ text, style, width: narrower });
}

/** How low a face hangs, and how thick its upright strokes are. */
function _getFaceStrokes({
  font,
  em,
}: Readonly<{ font: TextStyle["font"]; em: number }>): Pick<
  StageCopy,
  "descent" | "upright"
> {
  const depths = _getGlyphBounds({ characters: HANGING_LETTERS, font }).map(
    prop("yMin"),
  );
  const strokes = _getGlyphBounds({ characters: UPRIGHT_LETTERS, font }).map(
    ({ xMin, xMax }) => {
      return xMax - xMin;
    },
  );
  return {
    descent: -em * Math.min(...depths),
    upright: em * Math.min(...strokes),
  };
}

/**
 * Breaks words into the rows a stage draws them in, letter spacing included,
 * and measures what a mark under them has to keep clear of. A word wider than
 * a row goes on in the next one. The statement of a thesis beat is placed by
 * these rows.
 */
export function getStageCopyFromText({
  text,
  role,
  fontSize,
  width,
}: Readonly<CopyOptions>): StageCopy {
  const measured = _getMeasuredStyle({ role, fontSize });
  const { font } = measured;
  const words = text.replace(/\s+/gu, " ");
  const lines = _getLines({
    text: _getMeasurableText({ text: words, font }),
    style: measured,
    width,
  });
  const em = fontSize / font.unitsPerEm;
  const faceHeight = (font.ascender + font.descender) * em;
  const lineHeight = (role.lineHeight ?? 0) * fontSize || faceHeight;
  return {
    rows: lines.map(({ start, end, run }) => {
      return {
        text: words.slice(start, end).trim(),
        width: run.advance,
        above: -(run.inkBounds?.yMin ?? 0),
        below: Math.max(0, run.inkBounds?.yMax ?? 0),
      };
    }),
    fontSize,
    lineHeight,
    baseline: (lineHeight - faceHeight) / 2 + font.ascender * em,
    ..._getFaceStrokes({ font, em }),
    style: {
      ...StageTheme.getStageTextStyle({ role, sizePx: fontSize }),
      fontSize,
      lineHeight: `${lineHeight}px`,
      letterSpacing: `${measured.tracking}px`,
    },
  };
}
