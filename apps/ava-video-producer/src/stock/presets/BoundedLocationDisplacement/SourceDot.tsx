import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SIGN } from "./displacementPlaces.constants";
import type { ReactNode } from "react";

type Props = { id: string; x: number; y: number; accent: string };

/** A true place. It steps back behind the moved one. */
export function SourceDot({ id, x, y, accent }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("hairline"), SIGN.sourceSeam);
  const quiet = useQuietLineColor({ accent, on: "ground" });
  return (
    <SteadyShape
      data-local-original={id}
      shape={{ kind: "circle", cx: x, cy: y, r: SIGN.source }}
      profile={sketch.shape}
      fill={quiet}
      stroke={color.ground}
      strokeWidth={strokeWidth}
    />
  );
}
