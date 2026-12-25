import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  path: string;
  accent: string;
  /** Heavier while its part is being sampled. */
  weight: "default" | "emphasis";
};

/** The quiet border of one part of the map. */
export function StratumBorder({
  path,
  accent,
  weight,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const strokeWidth = useCappedStroke(weight);
  return (
    <SteadyShape
      shape={{ kind: "path", d: path }}
      profile={sketch.shape}
      stroke={quiet}
      strokeWidth={strokeWidth}
    />
  );
}
