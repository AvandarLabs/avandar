import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD } from "../backfillPlaces.constants";
import { SnapshotTotal } from "./SnapshotTotal";
import { SnapshotWords } from "./SnapshotWords";
import type { CardLayout, CardWords } from "./getCardLayoutFromWords";
import type { ReactNode } from "react";

type Props = {
  id: "earlier" | "revised";
  /** The place of the snapshot in the input. */
  index: 0 | 1;
  words: CardWords;
  layout: CardLayout;
  /** How many reports it holds, or none until that is told. */
  total: number | undefined;
};

/** One snapshot: what it is, up to when it counts, and how many it holds. */
export function SnapshotCard({
  id,
  layout,
  total,
  ...rest
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const { width, padding } = CARD;
  return (
    <g>
      <g data-snapshot-card={id}>
        <SteadyRect
          {...{ width, strokeWidth, x: CARD.x[id] }}
          y={layout.top}
          height={layout.height}
          rx={Math.min(scales.corner(corner.card), padding)}
          fill={color.surface}
          stroke={color.line}
        />
      </g>
      <SnapshotWords {...{ ...rest, id, layout }} />
      {total === undefined ? null : (
        <SnapshotTotal {...{ id, layout, total }} />
      )}
    </g>
  );
}
