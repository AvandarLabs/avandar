import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { RULER } from "../shelterPlaces.constants";
import type { AreaPaint } from "../useShelterPaints";
import type { ReactNode } from "react";

type Props = {
  x: number;
  /** The upper edge, which is the ruler's own once it has landed. */
  y: number;
  width: number;
  strokeWidth: number;
  paint: AreaPaint;
  [data: `data-${string}`]: string | number | undefined;
};

/** A length of the ruler, or one on its way there. */
export function RulerPiece({
  paint: { fill, line },
  ...piece
}: Readonly<Props>): ReactNode {
  return (
    <SteadyRect {...piece} height={RULER.height} fill={fill} stroke={line} />
  );
}
