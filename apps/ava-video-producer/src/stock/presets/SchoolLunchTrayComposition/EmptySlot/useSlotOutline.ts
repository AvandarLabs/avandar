import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The heaviest outlines that leave the name and the next slot free. */
const HEAVIEST = { usual: 1.5, missing: 3 };

/**
 * The outline of a slot. It is quieter than food, until the component is known
 * to be missing.
 */
export function useSlotOutline({
  accent,
  isMissing,
}: Readonly<{ accent: string; isMissing: boolean }>): {
  stroke: string;
  strokeWidth: number;
} {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const [hairline, emphasis] = [
    useCappedStroke("hairline"),
    useCappedStroke("emphasis"),
  ];
  return isMissing
    ? { stroke: highlight, strokeWidth: Math.min(emphasis, HEAVIEST.missing) }
    : { stroke: quiet, strokeWidth: Math.min(hairline, HEAVIEST.usual) };
}
