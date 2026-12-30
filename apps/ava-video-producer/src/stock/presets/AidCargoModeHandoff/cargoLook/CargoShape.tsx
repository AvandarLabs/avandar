import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCargoLine, type CargoPart } from "./useCargoLine";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<ComponentProps<typeof SteadyShape>, "shape" | "fill"> & {
  /** Which part of the picture it belongs to, for the width of its line. */
  part: CargoPart;
  color: string;
};

/** One shape in the theme's line, which stays within the room it has. */
export function CargoShape({
  shape,
  part,
  color,
  fill = "none",
}: Readonly<Props>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const strokeWidth = useCargoLine(part);
  return (
    <SteadyShape {...{ shape, profile, fill, strokeWidth }} stroke={color} />
  );
}
