import {
  makeStockTextExtremes,
  STOCK_THEME_EXTREMES,
} from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";

/** A built-in theme and the patches that push it to an edge. */
export type StillDiagramTheme = {
  name: string;
  themeId: string;
  patches: readonly VideoThemePatch[];
};

/** A row of Classic with one patch of its semantic tokens. */
function _makeRow({
  name,
  ...semantic
}: Readonly<{ name: string } & Record<string, unknown>>): StillDiagramTheme {
  return {
    name,
    themeId: "classic",
    patches: [{ other: { video: { semantic } } }],
  };
}

/** Every text role the label and the two pictures draw with. */
function _setTextRoles(role: Record<string, unknown>): object {
  return {
    stage: { floatingLabel: role },
    graphic: { data: role, label: role },
  };
}

const ANTICIPATING = [0.25, -1, 0.75, 2];
/**
 * The themes a still diagram has to keep its places, words and cues under: the
 * built-in ones and what the theme editor allows at its edges.
 */
export const STILL_DIAGRAM_THEMES: ReadonlyArray<Readonly<StillDiagramTheme>> =
  [
    ...["classic", "avandar", "figtree-studio", "inter-studio"].map(
      (themeId) => {
        return { name: themeId, themeId, patches: [] };
      },
    ),
    ...STOCK_THEME_EXTREMES,
    ...makeStockTextExtremes({
      fontSizeSteps: ["3xs", "xs", "md", "xl", "2xl", "5xl"],
      textRoles: ["label"],
    }),
    ...[0.125, 0.24, 0.4].map((letterSpacing) => {
      return _makeRow({
        name: `letter-spacing-${letterSpacing}`,
        text: _setTextRoles({ letterSpacing }),
      });
    }),
    _makeRow({
      name: "wide-letters-at-96",
      text: _setTextRoles({ letterSpacing: 0.4, size: 96 }),
    }),
    ...[0.8, 3.5].map((lineHeight) => {
      return _makeRow({
        name: `label-line-height-${lineHeight}`,
        text: { stage: { floatingLabel: { lineHeight } } },
      });
    }),
    _makeRow({ name: "light-surface", color: { surface: "#eef2f5" } }),
    _makeRow({
      name: "light-ground",
      color: { ground: "#ffffff", text: "#101820", surface: "#ffffff" },
    }),
    _makeRow({ name: "clear-ground", color: { ground: "#0b121940" } }),
    _makeRow({
      name: "clear-accent",
      color: { accent: "#ffffff40", inactive: "#ffffff00" },
    }),
    _makeRow({ name: "white-scrim", color: { scrim: "#ffffff99" } }),
    _makeRow({ name: "heaviest-lines", stroke: { default: 12, scale: 3 } }),
    _makeRow({ name: "slowest-tempo", motion: { tempo: 0.8 } }),
    _makeRow({ name: "no-tempo", motion: { tempo: 0, staggerScale: 0 } }),
    ...["reveal", "travel", "entrance", "depart"].map((step) => {
      return _makeRow({
        name: `anticipating-${step}`,
        motion: { [step]: { easing: ANTICIPATING, duration: 60 } },
      });
    }),
    _makeRow({
      name: "late-reveal",
      motion: { reveal: { easing: [0.25, 0, 0.75, 0] } },
    }),
  ];
