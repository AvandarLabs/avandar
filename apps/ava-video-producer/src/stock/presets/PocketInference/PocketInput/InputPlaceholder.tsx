import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePlaceholderWidth } from "../usePlaceholderWidth";
import type { ReactNode } from "react";

type Props = { y: number };

/** Unlabelled strokes standing in for the input text. */
export function InputPlaceholder({ y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = usePlaceholderWidth();
  return (
    <SteadyShape
      shape={{ kind: "path", d: `M214 ${y + 20} h490 M214 ${y + 38} h418` }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.inactive}
      strokeWidth={strokeWidth}
    />
  );
}
