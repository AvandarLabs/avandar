import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CaseNumber } from "./CaseNumber";
import { ROSTER } from "./clusterPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  /** The place of the case in the list. */
  index: number;
  /** Its upper edge. */
  y: number;
};

/** The number of a case in a small box at the start of its row. */
export function RosterKey({ index, y }: Readonly<Props>): ReactNode {
  const { color, corner, text } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const ink = useCardInk("surface") ?? text.graphic.data.color;
  const { x, chip } = ROSTER;
  const bounds = { x, y, width: chip, height: chip };
  return (
    <g>
      <SteadyRect
        {...bounds}
        rx={Math.min(scales.corner(corner.chip), chip / 2)}
        fill={color.surface}
        stroke={color.line}
      />
      <CaseNumber mark="key" color={ink} {...{ index, bounds }} />
    </g>
  );
}
