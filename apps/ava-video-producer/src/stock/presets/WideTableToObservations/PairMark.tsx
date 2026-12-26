import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MARK_INSET } from "./observationLayout/observationLayout.constants";
import type { Room } from "./observationLayout/observationLayout.types";
import type { ReactNode } from "react";

type Props = {
  /** The card it lights up. */
  room: Room;
  accent: string;
  /** Names and heads are only tinted, the cell and its row are framed too. */
  isFramed: boolean;
  [data: `data-${string}`]: string;
};

/**
 * The light on a card that takes part in the present turn. A cell and its row
 * light up together, so they can be told to be the same measurement.
 */
export function PairMark({
  room: { x, width, top, bottom },
  accent,
  isFramed,
  ...data
}: Readonly<Props>): ReactNode {
  const { alpha } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("default");
  return (
    <SteadyRect
      {...data}
      x={x + MARK_INSET}
      y={top + MARK_INSET}
      width={width - 2 * MARK_INSET}
      height={bottom - top - 2 * MARK_INSET}
      stroke={isFramed ? accent : "none"}
      fill={accent}
      fillOpacity={scales.wash(alpha.wash)}
      {...{ strokeWidth }}
    />
  );
}
