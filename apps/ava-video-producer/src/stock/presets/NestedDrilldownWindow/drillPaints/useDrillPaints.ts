import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { useCopyFill } from "../../../primitives/RoomyLabel/useCopyFill";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getInkContrast, getQuietInk } from "./quietInkHelpers";
import type { Input } from "../NestedDrilldownWindow.schema";

/** The colors, lines and corners the parts of the graphic share. */
export type DrillPaints = {
  accent: string;
  /** The line of a box that is not chosen, on the stage or in a window. */
  lines: { ground: string; surface: string };
  /** The fill of a compartment, and the ink on it. */
  surface: string;
  ink: string;
  /** The ink of a group that was not chosen. */
  quietInk: string;
  /** The fill of a card. No compartment shows through it. */
  card: string;
  /** The ink on a card, if the theme's own is lost on it. */
  cardInk: string | undefined;
  thin: number;
  /** The line of the window around what is chosen. */
  bold: number;
  /** Whether that line runs inside the edge instead of on it. */
  isInset: boolean;
  corners: { box: number; card: number };
};

/** The widest line there is room for between two nested boxes. */
const WIDEST_LINE = 5;

/**
 * The theme's line for a box that is not chosen, as long as it stands out less
 * than the accent there. On light cards a dark line would be the stronger one.
 */
function useRestingLine({
  accent,
  on,
}: Readonly<{ accent: string; on: "ground" | "surface" }>): string {
  const { line, ground, surface } = GraphicThemeHooks.useGraphicTokens().color;
  const quiet = useQuietLineColor({ accent, on });
  const card = on === "ground" ? ground : surface;
  const [lineContrast, accentContrast] = [line, accent].map((color) => {
    return getInkContrast({ color, card, ground });
  });
  return lineContrast <= accentContrast ? line : quiet;
}

/** The paints of a theme for one input. */
export function useDrillPaints({
  accent,
  selectionStyle,
}: Readonly<{
  accent: string;
  selectionStyle: Input["selectionStyle"];
}>): DrillPaints {
  const { color, corner, stroke, text } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const thin = useCappedStroke("hairline");
  const usual = useCappedStroke("default");
  const isInset = selectionStyle === "inset-frame";
  const heavy = Math.min(scales.stroke(stroke.heavy), WIDEST_LINE);
  const ink = useCardInk("surface") ?? text.graphic.data.color;
  return {
    accent,
    lines: {
      ground: useRestingLine({ accent, on: "ground" }),
      surface: useRestingLine({ accent, on: "surface" }),
    },
    surface: color.surface,
    ink,
    quietInk: getQuietInk({
      ink,
      muted: color.textMuted,
      card: color.surface,
      ground: color.ground,
    }),
    card: useCopyFill(),
    cardInk: useCardInk("copy"),
    thin,
    bold: isInset ? heavy : usual,
    isInset,
    corners: {
      box: scales.corner(corner.cell),
      card: scales.corner(corner.chip),
    },
  };
}
