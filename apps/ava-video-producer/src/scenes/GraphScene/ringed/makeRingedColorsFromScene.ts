import { toRgba } from "@mantine/core";
import { LEAST_CONTRAST } from "../../../stock/graphics-charts/BarRace/getReadableColor";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";

type SceneColors = ResolvedVideoSemantic["color"]["scene"];

/** The least contrast at which a quiet line can still be followed. */
const LEAST_LINE_CONTRAST = 1.15;

/** The scene colors of a graph, by what they are painted on. */
export type RingedColors = Readonly<{
  /** Lines, labels and packets, on the open ground. */
  edges: SceneColors;
  /** A card of corner ticks, which has no fill of its own. */
  ticks: SceneColors;
  /** A filled card. */
  card: SceneColors;
}>;

/** A color as it is painted over an opaque one that may show through. */
function _getPaintedColor({
  color,
  surface,
}: Readonly<{ color: string; surface: string }>): string {
  const [ink, behind] = [toRgba(color), toRgba(surface)];
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = ink.a * ink[channel] + (1 - ink.a) * behind[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

function _getContrast({
  color,
  surface,
}: Readonly<{ color: string; surface: string }>): number {
  return TextContrast.getContrastRatioFromColors({
    foreground: _getPaintedColor({ color, surface }),
    background: surface,
  });
}

/** The first color that stands out enough, or else the one that does most. */
function _pickColor({
  colors,
  surface,
  least,
  most = Infinity,
}: Readonly<{
  colors: readonly string[];
  surface: string;
  least: number;
  most?: number;
}>): string {
  const contrasts = colors.map((color) => {
    return _getContrast({ color, surface });
  });
  const fitting = contrasts.findIndex((contrast) => {
    return contrast >= least && contrast <= most;
  });
  return colors[
    fitting === -1 ? contrasts.indexOf(Math.max(...contrasts)) : fitting
  ];
}

/** The scene colors that can be read on one surface, in their usual ranks. */
function _makeSurfaceColors({
  scene,
  surface,
  other,
}: Readonly<{
  scene: SceneColors;
  surface: string;
  /** The opposite surface, whose color is seen when no ink is. */
  other: string;
}>): SceneColors {
  const foreground = _pickColor({
    colors: [scene.foreground, other],
    surface,
    least: LEAST_CONTRAST.text,
  });
  const strongest = _getContrast({ color: foreground, surface });
  const mutedForeground = _pickColor({
    colors: [scene.mutedForeground, foreground],
    surface,
    least: LEAST_CONTRAST.text,
    most: strongest,
  });
  return {
    ...scene,
    foreground,
    mutedForeground,
    border: _pickColor({
      colors: [scene.border, scene.muted, mutedForeground],
      surface,
      least: LEAST_LINE_CONTRAST,
      most: _getContrast({ color: mutedForeground, surface }),
    }),
    brand: _getPaintedColor({ color: scene.brand, surface }),
  };
}

/**
 * The colors a graph with ringed packets is drawn in. The packets stand out
 * most, the words and corner ticks of the cards next, and the lines and card
 * borders least, whatever colors a theme or an author picks. A color that is
 * lost on its surface gives way to the next one that is not.
 */
export function makeRingedColorsFromScene(scene: SceneColors): RingedColors {
  // Painted on itself, a ground that lets some through counts as solid.
  const ground = _getPaintedColor({
    color: scene.ground,
    surface: scene.ground,
  });
  const card = _getPaintedColor({ color: scene.card, surface: ground });
  const edges = _makeSurfaceColors({ scene, surface: ground, other: card });
  return {
    edges,
    ticks: { ...edges, border: edges.mutedForeground },
    card: _makeSurfaceColors({ scene, surface: card, other: ground }),
  };
}
