import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { useCopyFill } from "../../../primitives/RoomyLabel/useCopyFill";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePushdownStyle } from "../usePushdownStyle";
import { getCopyPlaceFromFrame } from "./getCopyPlaceFromFrame";
import { PushdownRowWords } from "./PushdownRowWords";
import type { PushdownMatch } from "../pushdownOutcomeHelpers";
import type { PushdownRowType } from "./usePushdownRowType";
import type { ReactNode } from "react";

type Props = {
  match: PushdownMatch;
  frame: number;
  accent: string;
  type: PushdownRowType;
  /** The upper edges it has under its row and in the tray. */
  fromTop: number;
  toTop: number;
};

/** The copy of a row that fits, on its way to the query and there. */
export function PushdownCopy({
  match: { row, rowIndex, landing },
  frame,
  accent,
  type: { fontSize, copy },
  fromTop,
  toTop,
}: Readonly<Props>): ReactNode {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  const { rx, strokeWidth } = usePushdownStyle().row;
  const fill = useCopyFill();
  const color = useCardInk("copy");
  const { width, height, key, value } = copy;
  const place = getCopyPlaceFromFrame({
    ...{ frame, landing, width, fromTop, toTop, easing: travel.easing },
  });
  if (!place) {
    return undefined;
  }
  const { left, top } = place;
  const box = { left, top, width, height, radius: rx, stroke: strokeWidth / 2 };
  return (
    <g
      data-transfer-row={row.id}
      data-x={left}
      data-y={top}
      data-value={row.value}
    >
      <SteadyRect
        {...{ x: left, y: top, width, height, rx, strokeWidth, fill }}
        stroke={accent}
      />
      <PushdownRowWords
        {...{ row, rowIndex, box, fontSize, color }}
        place="transferRows"
        columns={{
          key: { ...key, x: left + key.x },
          value: { ...value, x: left + value.x },
        }}
      />
    </g>
  );
}
