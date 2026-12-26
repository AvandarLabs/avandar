import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PAIR } from "../stationLayout.constants";
import { ExactValue } from "./ExactValue";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["tests"][number];
  index: number;
  /** The first baseline of the case. */
  y: number;
  labels: Input["labels"];
  type: RoomyType;
  field: "expected" | "observed";
  stroke: string;
};

/** The corner of a slot before the corner style scales it. */
const SLOT_CORNER = 2;

/** One value under its caption. Nothing was observed in a dashed slot. */
export function ValueSlot({
  item,
  index,
  y,
  labels,
  type: { fontSize, drop },
  field,
  stroke,
}: Readonly<Props>): ReactNode {
  const { color, dash } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const ink = useCardInk("surface");
  const { x, width, height } = PAIR;
  const baseline = y + PAIR.captions[field];
  const box = { x, y: baseline + PAIR.slotDrop, width, height };
  const value = item[field];
  const isEmpty = value === null;
  return (
    <>
      <LabelInRoom
        {...{ x, width, fontSize }}
        text={labels[field]}
        y={baseline + drop}
        maxLines={1}
        bottom={box.y}
        fit={{
          slotId: `tests.${index}.labels.${field}`,
          fieldPath: ["labels", field],
        }}
      />
      <g {...{ [`data-${field}-slot`]: item.id }}>
        <SteadyRect
          {...{ ...box, stroke, strokeWidth }}
          rx={scales.corner(SLOT_CORNER)}
          fill={isEmpty ? "none" : color.surface}
          strokeDasharray={isEmpty ? dash.placeholder.join(" ") : undefined}
        />
      </g>
      {isEmpty ? null : (
        <ExactValue {...{ value, index, field, box }} color={ink} />
      )}
    </>
  );
}
