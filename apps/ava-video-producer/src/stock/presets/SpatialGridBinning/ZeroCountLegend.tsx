import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BOXES, ONE_LINE } from "./gridPlaces.constants";
import type { ReactNode } from "react";

/** A small box, and the words beside it. */
const SAMPLE = { x: BOXES.x, y: 131, width: 32, height: 25 };
const CAPTION = { x: 496, width: 424, maxLines: 3, y: 147, bottom: 161 };
const VALUE = { text: "0", width: 28, maxLines: ONE_LINE, y: 149, bottom: 154 };

type Props = { label: string };

/** The zero caption names a legend sample, including when no cell is empty. */
export function ZeroCountLegend({ label }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const fieldPath = ["labels", "zero"];
  const caption = { ...CAPTION, text: label };
  const captionType = useRoomyType({ step: "3xs", rooms: [caption] });
  const { fontSize, drop } = useRoomyType({ step: "md", rooms: [VALUE] });
  return (
    <g data-zero-legend="observed">
      <SteadyRect
        data-zero-sample="observed"
        {...{ ...SAMPLE, strokeWidth }}
        fill="none"
        stroke={color.line}
      />
      <g data-zero-value={0}>
        <LabelInRoom
          {...{ ...VALUE, fontSize, y: VALUE.y + drop }}
          x={SAMPLE.x + SAMPLE.width / 2}
          anchor="middle"
          fit={{ slotId: "zero.sample", fieldPath }}
        />
      </g>
      <RoomyLabel
        {...{ ...caption, type: captionType }}
        fit={{ slotId: "labels.zero", fieldPath }}
      />
    </g>
  );
}
