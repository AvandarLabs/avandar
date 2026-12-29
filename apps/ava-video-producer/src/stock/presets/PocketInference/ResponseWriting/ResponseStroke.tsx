import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePlaceholderWidth } from "../usePlaceholderWidth";
import type { ReactNode } from "react";

type Props = { index: number; accent: string };

/** One writing stroke standing in for a response line. */
export function ResponseStroke({ index, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = usePlaceholderWidth();
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M214 ${378 + index * 34} h${490 - index * 32}`,
      }}
      profile={tokens.sketch.shape}
      data-response-stroke={index}
      stroke={accent}
      strokeWidth={strokeWidth}
    />
  );
}
