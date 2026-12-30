import { isRecord } from "../isRecord";
import type { TokenRow } from "./TokenRows.types";

/**
 * The handful of tokens that change a look the most: the Look and feel
 * rows. The editor shows them first, above the tiers, in this order. Each
 * global option (line weight, corner style, shadow intensity, tint
 * strength, easing family, stagger, entrance style, loop fade) sits beside
 * the token it adjusts and starts at its identity value, so it changes
 * nothing until a producer moves it.
 */
export const ESSENTIAL_TOKEN_PATHS = [
  "color.accent",
  "color.ground",
  "color.text",
  "atomic.fontFamily.primary",
  "atomic.fontFamily.code",
  "atomic.fontFamily.arial",
  "atomic.fontFamily.courier",
  "atomic.fontFamily.figtree",
  "atomic.fontFamily.systemMono",
  "stroke.default",
  "stroke.scale",
  "corner.panel",
  "corner.scale",
  "elevation.strength",
  "alpha.washScale",
  "motion.tempo",
  "motion.easingProfile",
  "motion.staggerScale",
  "motion.entranceStyle",
  "motion.loopFade.graphic",
  "sketch.box",
  "sketch.shape",
  "sketch.annotation",
  "color.categorical.1",
  "color.categorical.2",
  "color.categorical.3",
  "color.categorical.4",
  "color.categorical.5",
  "color.categorical.6",
  "color.categorical.7",
  "color.categorical.8",
  "color.categorical.9",
] as const;

function _isEssentialFontRowIncluded({
  rows,
  row,
  surface,
}: Readonly<{
  rows: readonly TokenRow[];
  row: Readonly<TokenRow>;
  surface?: "graphic" | "composition";
}>): boolean {
  if (!row.path.startsWith("atomic.fontFamily.")) {
    return true;
  }
  if (row.overrideState !== "none") {
    return true;
  }
  const reference = `$${row.path}`;
  const linked = rows.filter((candidate) => {
    return (
      candidate.definition.kind === "typeStyle" &&
      isRecord(candidate.value) &&
      candidate.value.family === reference
    );
  });
  if (surface === "graphic") {
    return linked.some((candidate) => {
      return candidate.definition.surface === "graphic";
    });
  }
  return linked.length > 0;
}

/**
 * The Essentials rows, in their fixed order, keeping only font family tokens
 * referenced by relevant text roles or explicitly edited in the active scope.
 */
export function getEssentialRows(
  rows: readonly TokenRow[],
  options?: Readonly<{ surface?: "graphic" | "composition" }>,
): readonly TokenRow[] {
  return ESSENTIAL_TOKEN_PATHS.flatMap((path) => {
    return rows.filter((row) => {
      return (
        row.path === path &&
        _isEssentialFontRowIncluded({ rows, row, surface: options?.surface })
      );
    });
  });
}
