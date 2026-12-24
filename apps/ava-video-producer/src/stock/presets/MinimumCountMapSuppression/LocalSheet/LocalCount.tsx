import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MissingSign } from "../CellSign/MissingSign";
import { CountLabel } from "../CountLabel";
import { CARD_ROOMS } from "../suppressionPlaces.constants";
import { useCountType } from "../useCountType";
import type { CardPlace } from "../getCardPlace";
import type { ReactNode } from "react";

type Props = { count: number | null; index: number; place: CardPlace };

/** What a cell counted itself, or a dash where it has no data. */
export function LocalCount({
  count,
  index,
  place: { y, middle },
}: Readonly<Props>): ReactNode {
  const { text } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const color = useCardInk("surface") ?? text.graphic.data.color;
  const { fontSize, drop } = useCountType();
  return count === null ? (
    <MissingSign
      {...{ x: middle, y: y + CARD_ROOMS.signY, color, strokeWidth }}
    />
  ) : (
    <g data-local-count={count}>
      <CountLabel
        {...{ value: count, x: middle, fontSize, color }}
        y={y + CARD_ROOMS.countY + drop}
        fit={{
          slotId: `cells.${index}.local.count`,
          fieldPath: ["cells", index, "count"],
        }}
      />
    </g>
  );
}
