import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;
/** The contrast from which a thin line can be told from the ground. */
const VISIBLE = 1.5;
/** The shares of a color that are tried between nothing and all of it. */
const NUM_SHARES = 20;

/** The colors of the marks, their numbers and the grid that is laid over. */
export type RegistrationInks = {
  /** Behind everything. It also fills the marks of the first grid. */
  ground: string;
  /** The first grid's marks, and all numbers on the ground. */
  source: string;
  /** The second grid's marks and its lines over the first grid. */
  target: string;
  /** Numbers on a mark of the second grid. */
  onTarget: string;
  /** The second grid's numbers, in its own color if that can be read. */
  targetText: string;
  /** What still waits for its landmark. */
  quiet: string;
  /** How much of the second grid's lines stays once they rest. */
  restingShare: number;
};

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

function _getContrast([foreground, background]: readonly [
  string,
  string,
]): number {
  return TextContrast.getContrastRatioFromColors({ foreground, background });
}

/**
 * The share of a line that can still be seen and stands out no more than the
 * marks it lies under, as close as possible to the usual one.
 */
function _getRestingShare({
  line,
  mark,
  ground,
  usual,
}: Readonly<{
  line: string;
  mark: string;
  ground: string;
  usual: number;
}>): number {
  const most = Math.max(VISIBLE, _getContrast([mark, ground]));
  const shares = Array.from({ length: NUM_SHARES }, (_, step) => {
    return (step + 1) / NUM_SHARES;
  }).filter((share) => {
    const color = _getMixedColor({ color: line, behind: ground, share });
    const contrast = _getContrast([color, ground]);
    return contrast >= VISIBLE && contrast <= most;
  });
  return shares.reduce((best, share) => {
    return Math.abs(share - usual) < Math.abs(best - usual) ? share : best;
  }, shares[0] ?? 1);
}

/** The colors of the graphic, each one visible in any theme. */
export function useRegistrationInks(accent: string): RegistrationInks {
  const { atomic, mantine } = GraphicThemeHooks.useGraphicTheme();
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const { ground } = color;
  const source = text.graphic.data.color;
  const mixed = _getMixedColor({ color: accent, behind: ground, share: 1 });
  // An accent that is lost on the ground leaves the marks to the text color.
  const isVisible = _getContrast([mixed, ground]) >= VISIBLE;
  const target = isVisible ? mixed : source;
  const inks = [ground, source, mantine.black, mantine.white];
  return {
    ground,
    source,
    target,
    onTarget: inks.reduce((best, ink) => {
      const isBetter =
        _getContrast([best, target]) < READABLE &&
        _getContrast([ink, target]) > _getContrast([best, target]);
      return isBetter ? ink : best;
    }),
    targetText: _getContrast([target, ground]) >= READABLE ? target : source,
    quiet,
    restingShare: _getRestingShare({
      line: target,
      mark: source,
      ground,
      usual: atomic.opacity["50"],
    }),
  };
}
