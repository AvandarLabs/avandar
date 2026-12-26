import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;
/** The contrast from which a thin line can be told from the ground. */
const VISIBLE = 1.5;
/** The shares of a color that are tried on the way to its background. */
const NUM_SHARES = 20;

/** An opaque color for a share of one color over another. */
function _getMixedColor({
  color,
  behind,
  share,
}: Readonly<{ color: string; behind: string; share: number }>): string {
  const [ink, back] = [toRgba(color), toRgba(behind)];
  const alpha = ink.a * share;
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = alpha * ink[channel] + (1 - alpha) * back[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/** The colors of the marks and of the numbers that stand on them. */
export type BufferInks = {
  /** Behind every mark that is not filled. */
  ground: string;
  /** A point that is not judged yet, and what only waits. */
  quiet: string;
  /** A point in the circle. */
  inside: string;
  /** A point beyond it, which never stands out more than one inside. */
  beyond: string;
  /** Numbers on the ground. */
  onGround: string;
  /** Numbers on a point in the circle. */
  onInside: string;
  /** The count, in the accent if that can be read. */
  count: string;
};

/** The colors of the graphic, each one visible in any theme. */
export function useBufferInks(accent: string): BufferInks {
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const { ground, highlight } = color;
  const onGround = text.graphic.data.color;
  const getContrast = ([foreground, background]: [string, string]): number => {
    return TextContrast.getContrastRatioFromColors({ foreground, background });
  };
  const inside = _getMixedColor({ color: accent, behind: ground, share: 1 });
  const most = Math.max(getContrast([inside, ground]), VISIBLE);
  const beyond = Array.from({ length: NUM_SHARES }, (_, step) => {
    return _getMixedColor({
      color: highlight,
      behind: ground,
      share: 1 - step / NUM_SHARES,
    });
  }).find((candidate) => {
    const contrast = getContrast([candidate, ground]);
    return contrast <= most && contrast >= VISIBLE;
  });
  const inks = [ground, onGround, black, white];
  return {
    ground,
    quiet,
    inside,
    beyond: beyond ?? quiet,
    onGround,
    onInside:
      inks.find((ink) => {
        return getContrast([ink, inside]) >= READABLE;
      }) ??
      inks.reduce((best, ink) => {
        return getContrast([ink, inside]) > getContrast([best, inside])
          ? ink
          : best;
      }),
    count: getContrast([inside, ground]) >= READABLE ? accent : onGround,
  };
}
