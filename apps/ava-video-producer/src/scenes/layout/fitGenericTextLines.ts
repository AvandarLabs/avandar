import { prop } from "@avandar/utils";
import { getTextLayoutFromText } from "../../textMetrics/getTextLayoutFromText";
import { TEXT_METRICS_LIMITS } from "../../textMetrics/textMetrics.constants";
import { getGenericStageStyleFromRole } from "./getGenericStageStyleFromRole";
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

type FitGenericTextLinesOptions = {
  lines: readonly string[];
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
  const style = getGenericStageStyleFromRole({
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
    lines: measured.value.lines.map(prop("text")),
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
  const joined = lines
    .map((line) => {
      return line.trim().replace(/\s+/gu, " ");
    })
    .filter(Boolean)
    .join("\n");
  if (!joined) {
    throw new Error(
      "Text cannot fit legibly; shorten the copy or split it across scenes",
    );
  }
  const sizes = Array.from({ length: requested - minimum + 1 }, (_, offset) => {
    return requested - offset;
  });
  let fitted: FittedTextLines | undefined;
  sizes.some((size) => {
    fitted = _tryFitAtSize({
      joined,
      size,
      width,
      height,
      role,
      defaultLineHeight: options.defaultLineHeight,
      fixedTrackingPx: options.fixedTrackingPx,
    });
    return Boolean(fitted);
  });
  if (!fitted) {
    throw new Error(
      "Text cannot fit legibly; shorten the copy or split it across scenes",
    );
  }
  return fitted;
}
