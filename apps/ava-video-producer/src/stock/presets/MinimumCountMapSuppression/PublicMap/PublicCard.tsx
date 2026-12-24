import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CellName } from "../CellName";
import { getCardPlace } from "../getCardPlace";
import { CARD } from "../suppressionPlaces.constants";
import type { PublicCell } from "../makePublicCellsFromInput";
import type { ReactNode } from "react";

type Props = { cell: PublicCell; accent: string };

/** The frame and the name of one public cell. */
export function PublicCard({
  cell: { id, index, label, status },
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const place = getCardPlace({ index, side: "public" });
  return (
    <g data-public-state={status}>
      <SteadyRect
        data-public-tile={id}
        {...{ x: place.x, y: place.y, strokeWidth }}
        width={CARD.width}
        height={CARD.height}
        rx={shapes.corner(corner.cell)}
        fill="none"
        stroke={status === "released" ? accent : color.line}
      />
      <CellName {...{ index, place }} name={label} side="public" />
    </g>
  );
}
