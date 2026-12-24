import { useVideoShapeScales } from "../../../videoTheme/useVideoShapeScales";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";

/** The heaviest line that still leaves the port and its neighbors free. */
const HEAVIEST = 6;
/** The widest edge of the ground color beside it. */
const WIDEST_BORDER = 3;
/** An arrowhead's reach to each side of the line, and its length to that. */
const HEAD = { reach: 6, proportion: 1.8 };

/** The weights a signal's line is drawn with. */
export type SignalPen = Readonly<{
  strokeWidth: number;
  /** The width of the ground color on each side of the line. */
  border: number;
  dash: readonly number[];
  head: Readonly<{ length: number; reach: number }>;
}>;

/** The theme's connector as the pen of a `SignalLine`. */
export function useSignalPen(): SignalPen {
  const theme = useVideoProps({ name: "Connector", props: {} });
  const { stroke } = useVideoTokens();
  const scales = useVideoShapeScales();
  const strokeWidth = Math.min(theme.strokeWidth, HEAVIEST);
  const reach = strokeWidth + HEAD.reach;
  return {
    strokeWidth,
    border: Math.min(scales.stroke(stroke.outline), WIDEST_BORDER),
    dash: theme.dash,
    head: { reach, length: reach * HEAD.proportion },
  };
}
