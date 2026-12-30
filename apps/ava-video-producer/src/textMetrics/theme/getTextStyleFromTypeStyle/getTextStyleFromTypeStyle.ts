import { CuratedFontInstances } from "../../../videoTheme/videoFontRegistry/CuratedFontInstances";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { ClassicTextMetrics } from "../../compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getIssuesFromTextStyle } from "../../getIssuesFromTextStyle";
import { setBoundedCacheEntry } from "../../setBoundedCacheEntry/setBoundedCacheEntry";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { Result, TextIssue, TextStyle } from "../../textMetrics.types";
import type { ThemeTextStyle } from "../theme.types";

const DISABLED_FEATURES = {
  kerning: false,
  ligatures: false,
  contextualAlternates: false,
  opticalSizing: false,
  synthesis: false,
} as const;

function _getInstanceIssue(role: Readonly<ResolvedTypeStyle>): TextIssue {
  return {
    reason: "unsupported-instance",
    field: "weight/style",
    fontId: role.fontId,
    instanceId: String(role.fontWeight),
  };
}

function _getDimensionIssues(
  dimensions: Readonly<Pick<TextStyle, "fontSize" | "lineHeight" | "tracking">>,
): TextIssue[] {
  return (["fontSize", "lineHeight", "tracking"] as const)
    .filter((field) => {
      return (
        !Number.isFinite(dimensions[field]) ||
        (field !== "tracking" && dimensions[field] <= 0)
      );
    })
    .map((field) => {
      return { reason: "invalid-input", field };
    });
}

function _getFigureIssues(style: Readonly<TextStyle>): TextIssue[] {
  if (style.figures !== "tabular") {
    return [];
  }
  const variant = style.font.numericVariants.tabular;
  const digits = Array.from({ length: 10 }, (_, index) => {
    return variant.glyphs[String(48 + index)]?.advance;
  });
  const hasEqualDigits = digits.every((advance) => {
    return Number.isFinite(advance) && advance === digits[0];
  });
  const hasSubstitution =
    variant.mode === "tnum" && style.font.features.gsub.includes("tnum");
  return hasEqualDigits && (variant.mode === "inherent" || hasSubstitution)
    ? []
    : [
        {
          reason: "unsupported-feature",
          field: "figures",
          fontId: style.font.fontId,
        },
      ];
}

type GenericStyleOptions = Readonly<{
  role: Readonly<ResolvedTypeStyle>;
  dimensions: Pick<TextStyle, "fontSize" | "lineHeight" | "tracking">;
}>;

function _makeGenericStyle({
  role,
  dimensions,
}: GenericStyleOptions): Result<TextStyle> {
  const instance = CuratedFontInstances.all.find((candidate) => {
    return (
      candidate.fontId === role.fontId &&
      candidate.font.weight === role.fontWeight &&
      candidate.font.style === (role.fontStyle ?? "normal")
    );
  });
  if (!instance) {
    return { ok: false, issues: [_getInstanceIssue(role)] };
  }
  if (
    ![undefined, "normal", "tabular-nums"].includes(role.fontVariantNumeric)
  ) {
    return {
      ok: false,
      issues: [
        {
          reason: "unsupported-feature",
          field: "figures",
          fontId: role.fontId,
        },
      ],
    };
  }
  const style: TextStyle = {
    profile: "generic",
    font: instance.font,
    metricsSha256: instance.metricsSha256,
    fallbacks: CuratedFontInstances.getFallbacks(instance),
    ...dimensions,
    textTransform: role.textTransform ?? "none",
    figures: role.fontVariantNumeric === "tabular-nums" ? "tabular" : "normal",
    features: DISABLED_FEATURES,
  };
  const issues = [...getIssuesFromTextStyle(style), ..._getFigureIssues(style)];
  return issues.length ? { ok: false, issues } : { ok: true, value: style };
}

/** Most measured styles kept. */
const MAX_STYLES = 1024;
/** Measured styles by the parts of a role that decide their geometry. */
const GENERIC_STYLES = new Map<string, Result<TextStyle>>();

/** The one shared style object of equal roles, for caches keyed by style. */
function _getGenericStyle(options: GenericStyleOptions): Result<TextStyle> {
  const { role, dimensions } = options;
  const key = JSON.stringify([
    role.fontId,
    role.fontWeight,
    role.fontStyle,
    role.fontVariantNumeric,
    role.textTransform,
    dimensions,
  ]);
  const known = GENERIC_STYLES.get(key);
  if (known) {
    return known;
  }
  const style = _makeGenericStyle(options);
  if (style.ok) {
    Object.freeze(style.value);
  }
  setBoundedCacheEntry({
    cache: GENERIC_STYLES,
    key,
    value: Object.freeze(style),
    maxEntries: MAX_STYLES,
  });
  return style;
}

/**
 * Gets the exact geometry policy for a drawn theme role. Pass the actual
 * size, such as a fitted size, so tracking and line boxes match the paint.
 * Default line height is a font-size multiplier, like the role's own value.
 */
export function getTextStyleFromTypeStyle({
  role,
  sizePx,
  defaultLineHeight,
}: Readonly<{
  role: Readonly<ResolvedTypeStyle>;
  sizePx: number;
  defaultLineHeight: number;
}>): Result<ThemeTextStyle> {
  const font = VIDEO_FONT_REGISTRY[role.fontId];
  if (!font) {
    return {
      ok: false,
      issues: [{ reason: "unsupported-instance", fontId: role.fontId }],
    };
  }
  const dimensions = {
    fontSize: sizePx,
    lineHeight: (role.lineHeight ?? defaultLineHeight) * sizePx,
    tracking: (role.letterSpacing ?? 0) * sizePx,
  };
  const dimensionIssues = _getDimensionIssues(dimensions);
  if (dimensionIssues.length) {
    return { ok: false, issues: dimensionIssues };
  }
  if (font.source !== "curated") {
    return {
      ok: true,
      value: {
        profile: "classic",
        role,
        ...dimensions,
        metrics: ClassicTextMetrics,
      },
    };
  }
  return _getGenericStyle({ role, dimensions });
}
