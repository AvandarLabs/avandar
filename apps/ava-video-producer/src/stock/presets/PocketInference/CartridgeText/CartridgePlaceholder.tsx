import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePlaceholderWidth } from "../usePlaceholderWidth";
import type { ReactNode } from "react";

type Props = { y: number };

/** Unlabelled strokes standing in for the cartridge text. */
export function CartridgePlaceholder({ y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = usePlaceholderWidth();
  return (
    <SteadyShape
      shape={{ kind: "path", d: `M220 ${y + 28} h240 M544 ${y + 28} h164` }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.inactive}
      strokeWidth={strokeWidth}
    />
  );
}
