import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  width: number;
  height: number;
  accent: string;
  /** The ID of the texture. */
  texture: string;
};

/** The heaviest border, so that the texture inside stays visible. */
const HEAVIEST = 2;

/** A piece of the map with a stratum's texture, for the key and the list. */
export function StratumSwatch({
  accent,
  texture,
  ...box
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  return (
    <g data-stratum-swatch="">
      <rect {...box} fill={color.surface} />
      <rect {...box} fill={`url(#${texture})`} />
      <SteadyRect
        {...box}
        fill="none"
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
