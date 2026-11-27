import { getTextLayoutFromText } from "../../textMetrics/getTextLayoutFromText";
import { TEXT_METRICS_LIMITS } from "../../textMetrics/textMetrics.constants";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import type {
  TextLayout as MeasuredTextLayout,
  TextStyle,
} from "../../textMetrics/textMetrics.types";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";

/** Wrapped lines, chosen font size, and optional curated layout geometry. */
export type FittedTextLines = {
  fontSize: number;
  lines: string[];
  layout?: MeasuredTextLayout;
  style?: TextStyle;
};

/** Options for resolving a stage type role into a curated `TextStyle`. */
export type GenericStageStyleOptions = {
  role: Readonly<ResolvedTypeStyle> | undefined;
  sizePx: number;
  defaultLineHeight: number;
  fixedTrackingPx?: number;
};

/** Inputs for fitting stage paragraph lines with a curated role. */
export type FitGenericTextLinesOptions = {
  lines: string[];
  width: number;
  height: number;
  requested: number;
  minimum: number;
  role: Readonly<ResolvedTypeStyle>;
  defaultLineHeight: number;
  fixedTrackingPx: number | undefined;
};

type TryFitOptions = {
  joined: string;
  size: number;
  width: number;
  height: number;
  role: Readonly<ResolvedTypeStyle>;
  defaultLineHeight: number;
  fixedTrackingPx: number | undefined;
};

/** Resolves a stage role to a curated `TextStyle`, or undefined for Classic. */
export function resolveGenericStageStyle({
  role,
  sizePx,
  defaultLineHeight,
  fixedTrackingPx,
}: Readonly<GenericStageStyleOptions>): TextStyle | undefined {
  if (!role) {
    return undefined;
  }
  const resolved = getTextStyleFromTypeStyle({
    role,
    sizePx,
    defaultLineHeight,
  });
  if (!resolved.ok) {
    const issue = resolved.issues[0];
    throw new Error(
      `Unsupported stage text style (${issue?.reason ?? "invalid-input"}: ${issue?.fontId ?? role.fontId})`,
    );
  }
  if (resolved.value.profile === "classic") {
    return undefined;
  }
  return fixedTrackingPx === undefined
    ? resolved.value
    : { ...resolved.value, tracking: fixedTrackingPx };
}

function _tryFitAtSize(
  options: Readonly<TryFitOptions>,
): FittedTextLines | undefined {
  const {
    joined,
    size,
    width,
    height,
    role,
    defaultLineHeight,
    fixedTrackingPx,
  } = options;
  const style = resolveGenericStageStyle({
    role,
    sizePx: size,
    defaultLineHeight,
    fixedTrackingPx,
  });
  if (!style) {
    return undefined;
  }
  const measured = getTextLayoutFromText({
    text: joined,
    style,
    constraints: {
      width,
      height,
      maxLines: TEXT_METRICS_LIMITS.maxLines,
      normalizeWhitespace: false,
      breakLongWords: false,
    },
  });
  if (!measured.ok || !measured.value.lines.length) {
    return undefined;
  }
  return {
    fontSize: size,
    lines: measured.value.lines.map((line) => {
      return line.text;
    }),
    layout: measured.value,
    style,
  };
}

/** Picks the largest readable integer font size for curated stage copy. */
export function fitGenericTextLines(
  options: Readonly<FitGenericTextLinesOptions>,
): FittedTextLines {
  const { lines, width, height, requested, minimum, role } = options;
  if (!Number.isFinite(requested)) {
    throw new Error("fontSize must be finite");
  }
  if (requested < minimum || requested > 160) {
    throw new Error(`fontSize must be from ${minimum} to 160`);
  }
  const paragraphs = lines
    .map((line) => {
      return line.trim().replace(/\s+/gu, " ");
    })
    .filter(Boolean);
  if (!paragraphs.length) {
    throw new Error(
      "Text cannot fit legibly; shorten the copy or split it across scenes",
    );
  }
  const joined = paragraphs.join("\n");
  for (let size = requested; size >= minimum; size -= 1) {
    const fitted = _tryFitAtSize({
      joined,
      size,
      width,
      height,
      role,
      defaultLineHeight: options.defaultLineHeight,
      fixedTrackingPx: options.fixedTrackingPx,
    });
    if (fitted) {
      return fitted;
    }
  }
  throw new Error(
    "Text cannot fit legibly; shorten the copy or split it across scenes",
  );
}
