import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../primitives/getColorOver/getColorOver";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SHELTER_CUES, SHELTER_FADE_ENDS } from "./shelterCues.constants";
import type { Input } from "./ShelterUsableAreaCapacity.schema";

/** The use of a floor tile. */
export type FloorRole = Input["floorTiles"][number]["role"];

/** Opaque colors of an area, its edge, and the number that stands on it. */
export type AreaPaint = { fill: string; line: string; ink: string };

/** The paints of one frame. */
export type ShelterPaints = {
  /** What people sleep on, on the plan and on the ruler alike. */
  sleeping: AreaPaint;
  /** The other roles, from their own look to the one that steps back. */
  other: AreaPaint;
  /** What is left of the usable area after the last whole place. */
  rest: AreaPaint;
  /** The line around the whole floor. */
  outline: string;
  /** The line around a result. */
  box: string;
};

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;
/** Sleeping tiles stay filled, however little a theme leaves of a color. */
const LEAST_FILL = 0.25;

/** Gives a paint the first ink that can be read on its fill. */
function _getPaintWithInk({
  inks,
  ...paint
}: Readonly<Omit<AreaPaint, "ink"> & { inks: readonly string[] }>): AreaPaint {
  const { fill } = paint;
  const ink = inks.find((color) => {
    const contrast = TextContrast.getContrastRatioFromColors({
      foreground: getColorOver({ color, behind: fill }),
      background: fill,
    });
    return contrast >= READABLE;
  });
  return { ...paint, ink: ink ?? inks[inks.length - 1] };
}

/** How far the other roles have stepped back, from 0 to 1. */
function useQuietProgress(frame: number): number {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const { shares } = SHELTER_CUES;
  return getSteadyProgress({
    frame,
    from: shares,
    to: Math.min(shares + reveal.duration, SHELTER_FADE_ENDS.quiet),
    easing: reveal.easing,
  });
}

/**
 * The colors of a frame. The other roles and the outline step back at the
 * same time, and then never stand out more than what people sleep on.
 */
export function useShelterPaints({
  accent,
  frame,
}: Readonly<{ accent: string; frame: number }>): ShelterPaints {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { alpha, color, text } = GraphicThemeHooks.useGraphicTokens();
  const quietLine = useQuietLineColor({ accent, on: "ground" });
  const quiet = useQuietProgress(frame);
  const { ground } = color;
  const inks = [text.graphic.data.color, color.onAccent, white, black];
  const getQuieter = ({
    from,
    to,
  }: Readonly<{ from: string; to: string }>): string => {
    const behind = getColorOver({ color: from, behind: ground });
    return getColorOver({ color: to, opacity: quiet, behind });
  };
  const sleepingOpacity = Math.max(LEAST_FILL, alpha.dimmed);
  return {
    sleeping: _getPaintWithInk({
      inks,
      fill: getColorOver({
        ...{ color: accent, opacity: sleepingOpacity, behind: ground },
      }),
      line: getColorOver({ color: accent, behind: ground }),
    }),
    other: _getPaintWithInk({
      inks,
      fill: getQuieter({ from: color.surface, to: ground }),
      line: getQuieter({ from: color.highlight, to: quietLine }),
    }),
    rest: _getPaintWithInk({ inks, fill: ground, line: quietLine }),
    outline: getQuieter({ from: color.text, to: quietLine }),
    box: quietLine,
  };
}
