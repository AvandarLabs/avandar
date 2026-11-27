import { makeVideoShapeScalesFromSemanticTokens } from "../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { SceneGeometry } from "./SceneGeometry";
import { TextLayout } from "./TextLayout";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../videoTheme/videoTheme.types";
import type { CaptionCue } from "../scenes.types";

/** Theme and render overrides shared by caption reservation and drawing. */
export type CaptionThemeOptions = {
  theme?: Readonly<ResolvedVideoTheme>;
  role?: Readonly<ResolvedTypeStyle>;
  fontSize?: number;
  bottom?: number;
  borderWidth?: number;
};

/** Inputs for measuring one caption box and its reserved film band. */
export type CaptionGeometryOptions = CaptionThemeOptions & {
  text: string;
  width: number;
  height: number;
};

/** Inputs for reserving the tallest caption band across all film cues. */
export type CaptionBandOptions = CaptionThemeOptions & {
  cues: ReadonlyArray<Pick<CaptionCue, "text">>;
  width: number;
  height: number;
};

/** A caption's fitted lines, box metrics and the band it reserves. */
export type CaptionGeometry = {
  fontSize: number;
  lines: string[];
  maxWidth: number;
  paddingX: number;
  paddingY: number;
  borderWidth: number;
  lineHeight: number;
  bottom: number;
  boxHeight: number;
  clearance: number;
  requiredBand: number;
};

const DEFAULT_FONT_SIZE = 38;
const DEFAULT_BOTTOM = 48;
const DEFAULT_BORDER_WIDTH = 1;
const DEFAULT_LINE_HEIGHT = 1.22;

type CaptionDimensionOptions = {
  width: number;
  height: number;
  bottom: number;
  borderWidth: number;
};

function _assertCaptionDimensions({
  width,
  height,
  bottom,
  borderWidth,
}: Readonly<CaptionDimensionOptions>): void {
  SceneGeometry.assertFinite({ value: width, name: "caption width" });
  SceneGeometry.assertFinite({ value: height, name: "caption height" });
  SceneGeometry.assertFinite({ value: bottom, name: "caption bottom" });
  SceneGeometry.assertFinite({
    value: borderWidth,
    name: "caption borderWidth",
  });
  if (width <= 0 || height <= 0) {
    throw new Error("Caption dimensions must be positive");
  }
  if (borderWidth < 0) {
    throw new Error("Caption borderWidth must be nonnegative");
  }
  if (bottom < 0 || bottom > height / 2) {
    throw new Error(
      "Caption bottom must fit inside the lower half of the canvas",
    );
  }
}

function _getCaptionOptionsFromTheme({
  theme,
  role,
  fontSize,
  bottom,
  borderWidth,
}: Readonly<CaptionThemeOptions>): {
  role: Readonly<ResolvedTypeStyle> | undefined;
  fontSize: number;
  bottom: number;
  borderWidth: number;
} {
  const resolvedRole = role ?? theme?.semantic.text.stage.caption;
  const scaledBorder = theme
    ? makeVideoShapeScalesFromSemanticTokens(theme.semantic).stroke(
        theme.semantic.stroke.hairline,
      )
    : DEFAULT_BORDER_WIDTH;
  return {
    role: resolvedRole,
    fontSize: fontSize ?? resolvedRole?.fontSize ?? DEFAULT_FONT_SIZE,
    bottom: bottom ?? DEFAULT_BOTTOM,
    borderWidth: borderWidth ?? scaledBorder,
  };
}

function _captionGeometry(
  options: Readonly<CaptionGeometryOptions>,
): CaptionGeometry {
  const { text, width, height } = options;
  const resolved = _getCaptionOptionsFromTheme(options);
  _assertCaptionDimensions({
    width,
    height,
    bottom: resolved.bottom,
    borderWidth: resolved.borderWidth,
  });
  const maxWidth = width * 0.84;
  const paddingX = 32;
  const paddingY = 18;
  const lineHeight = resolved.role?.lineHeight ?? DEFAULT_LINE_HEIGHT;
  const clearance = 8;
  const fitted = TextLayout.fitTextLines({
    lines: [text],
    width: maxWidth - 2 * (paddingX + resolved.borderWidth),
    height: height * 0.23,
    requested: resolved.fontSize,
    minimum: 28,
    role: resolved.role,
    defaultLineHeight: DEFAULT_LINE_HEIGHT,
  });
  const contentHeight = fitted.layout
    ? fitted.layout.height
    : fitted.lines.length * fitted.fontSize * lineHeight;
  const boxHeight = Math.ceil(
    contentHeight + 2 * (paddingY + resolved.borderWidth),
  );
  return {
    fontSize: fitted.fontSize,
    lines: fitted.lines,
    maxWidth,
    paddingX,
    paddingY,
    borderWidth: resolved.borderWidth,
    lineHeight,
    bottom: resolved.bottom,
    boxHeight,
    clearance,
    requiredBand: Math.ceil(boxHeight + resolved.bottom + clearance),
  };
}

function _captionBand({
  cues,
  width,
  height,
  ...themeOptions
}: Readonly<CaptionBandOptions>): number {
  if (!cues.length) {
    return 0;
  }
  const resolved = _getCaptionOptionsFromTheme(themeOptions);
  return Math.max(
    160,
    ...cues.map((cue) => {
      return _captionGeometry({
        text: cue.text,
        width,
        height,
        ...resolved,
      }).requiredBand;
    }),
  );
}

function _safePublicPath(src: string): string {
  if (
    !src ||
    src.startsWith("/") ||
    // intentional: rejecting control characters in a media URL
    // oxlint-disable-next-line no-control-regex
    /[\\:%?#\u0000-\u001f]/.test(src) ||
    src.split("/").some((part) => {
      return !part || part === "." || part === "..";
    })
  ) {
    throw new Error(
      "Media src must be a public-relative file path without traversal, URLs, queries, or fragments",
    );
  }
  return src;
}

function _validateCaptions(cues: CaptionCue[]): void {
  const ids = new Set<string>();
  cues.forEach((cue, index) => {
    SceneGeometry.assertFrame({
      value: cue.startFrame,
      name: "caption.startFrame",
    });
    SceneGeometry.assertFrame({
      value: cue.endFrame,
      name: "caption.endFrame",
    });
    if (!cue.id || ids.has(cue.id)) {
      throw new Error(`Duplicate or empty caption id: ${cue.id}`);
    }
    if (!cue.text.trim() || cue.endFrame <= cue.startFrame) {
      throw new Error(`Invalid caption cue: ${cue.id}`);
    }
    if (index && cue.startFrame < cues[index - 1].endFrame) {
      throw new Error("Caption cues must be ordered and must not overlap");
    }
    ids.add(cue.id);
  });
}

function _activeCaption({
  frame,
  cues,
}: Readonly<{
  frame: number;
  cues: CaptionCue[];
}>): CaptionCue | undefined {
  return cues.find((cue) => {
    return frame >= cue.startFrame && frame < cue.endFrame;
  });
}

/**
 * Positions and validates caption bands for scene layout and narration
 * playback.
 */
export const CaptionLayout = {
  /** Resolves effective caption role, size, bottom inset, and border. */
  getCaptionOptionsFromTheme: _getCaptionOptionsFromTheme,
  /**
   * One geometry calculation controls both the caption box and its reserved
   * band.
   */
  captionGeometry: _captionGeometry,
  /**
   * Reserve the tallest cue for the entire film so scenes never resize between
   * cues.
   */
  captionBand: _captionBand,
  /** Returns a safe public-relative media path or throws for unsafe input. */
  safePublicPath: _safePublicPath,
  /** Rejects invalid, duplicate, unordered, or overlapping caption cues. */
  validateCaptions: _validateCaptions,
  /** Returns the caption active at a frame, if any, for caption rendering. */
  activeCaption: _activeCaption,
};
