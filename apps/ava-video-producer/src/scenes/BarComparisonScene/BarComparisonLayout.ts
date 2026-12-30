import { TextLayout, type FittedTextLines } from "../layout/TextLayout";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { Rect } from "../layout/SceneGeometry";
import type { BarComparisonPanel } from "../scenes.types";

/** Gap between two panels, as a fraction of the content width. */
const PANEL_GAP = 0.06;

function _getPanelColumns({
  boundsWidth,
  panelCount,
}: Readonly<{ boundsWidth: number; panelCount: number }>): {
  gap: number;
  panelWidth: number;
} {
  const gap = boundsWidth * PANEL_GAP;
  const panelWidth = (boundsWidth - gap * (panelCount - 1)) / panelCount;
  return { gap, panelWidth };
}

function _getHeroTextFromPanel(
  panel: Readonly<Pick<BarComparisonPanel, "value" | "precision" | "unit">>,
): string {
  return `${TextLayout.formatMetric({
    value: panel.value,
    precision: panel.precision ?? 0,
  })}${panel.unit ?? ""}`;
}

function _fitHero({
  heroText,
  rect,
  text,
}: Readonly<{
  heroText: string;
  rect: Readonly<Pick<Rect, "width" | "height">>;
  text: ResolvedVideoSemantic["text"];
}>): FittedTextLines {
  return TextLayout.fitTextLines({
    lines: [heroText],
    width: rect.width,
    height: rect.height * 0.3,
    requested: 150,
    minimum: 40,
    role: text.stage.heroFigure,
  });
}

/**
 * Bar comparison panel columns and hero figure fit. `BarComparisonScene` and
 * `BarPanel` draw with them, and `evaluateBarOrWindowShot` runs them as the
 * hero check, so a panel cannot be drawn one way and checked another.
 */
export const BarComparisonLayout = {
  /** Splits the content width into the panel columns and their gap. */
  getPanelColumns: _getPanelColumns,
  /** The hero a panel draws: its value at its precision, then its unit. */
  getHeroTextFromPanel: _getHeroTextFromPanel,
  /** Fits a panel's hero figure into the top of its panel. */
  fitHero: _fitHero,
};
