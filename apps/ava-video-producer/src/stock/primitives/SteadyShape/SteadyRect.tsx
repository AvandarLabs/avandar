import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { StockRect } from "../StockRect";
import { SteadyShape } from "./SteadyShape";
import type { ReactNode, SVGProps } from "react";

type Props = Omit<
  SVGProps<SVGRectElement>,
  "x" | "y" | "width" | "height" | "strokeWidth" | "children"
> & {
  x: number;
  y: number;
  width: number;
  height: number;
  strokeWidth?: number;
};

/**
 * A `StockRect` for boxes that must stay in their place under every theme.
 * Smooth themes draw the same box. Hand-drawn ones keep the exact fill and an
 * outline that strays no further than `SteadyShape` allows.
 */
export function SteadyRect(props: Readonly<Props>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.box;
  const { x, y, width, height, stroke, strokeWidth = 1, ...rest } = props;
  if (profile.roughness === 0 || !stroke || stroke === "none") {
    return <StockRect {...props} />;
  }
  const { fill = "none", rx: _rx, ry: _ry, ...attributes } = rest;
  return (
    <g {...attributes} data-rough-box={profile.roughness}>
      <SteadyShape
        shape={{ kind: "rect", x, y, width, height }}
        {...{ profile, fill, stroke, strokeWidth }}
      />
    </g>
  );
}
