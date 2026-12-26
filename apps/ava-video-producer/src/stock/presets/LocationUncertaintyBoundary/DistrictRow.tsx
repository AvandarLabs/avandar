import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AnswerCell } from "./AnswerCell";
import { DistrictSwatch } from "./DistrictSwatch";
import { getDistrictRoom } from "./getDistrictRoom";
import { ANSWER_CELL, DISTRICT_ROWS } from "./getMapPointFromPosition";
import { PossibilityMark } from "./PossibilityMark";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  district: Input["districts"][number];
  index: number;
  frame: number;
  color: string;
  isPossible: boolean;
  type: RoomyType;
};

/** A district's number, name, and whether the explained record may be there. */
export function DistrictRow({
  district: { id, label },
  index,
  frame,
  color,
  isPossible,
  type,
}: Readonly<Props>): ReactNode {
  const y = DISTRICT_ROWS.y + index * DISTRICT_ROWS.pitch;
  const { x, width, height } = ANSWER_CELL;
  const fill = GraphicThemeHooks.useGraphicTokens().color.surface;
  return (
    <g>
      <rect x={DISTRICT_ROWS.x} {...{ y, width, height, fill }} />
      <DistrictSwatch
        {...{ y, color }}
        district={index}
        x={DISTRICT_ROWS.x}
        fit={{
          slotId: `districts.${index}.index`,
          fieldPath: ["districts", index],
        }}
      />
      <RoomyLabel
        {...getDistrictRoom({ label, index })}
        x={DISTRICT_ROWS.x + 48}
        type={type}
        fit={{
          slotId: `districts.${index}.label`,
          fieldPath: ["districts", index, "label"],
        }}
      />
      <AnswerCell {...{ y, frame }}>
        <PossibilityMark
          districtId={id}
          isPossible={isPossible}
          x={x + width / 2}
          y={y + height / 2}
        />
      </AnswerCell>
    </g>
  );
}
