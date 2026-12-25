import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EntitySpineRow } from "./EntitySpineRow";
import { SPINE_CUES } from "./spineCues.constants";
import { SPINE_ROW_WORDS, SPINE_ROWS } from "./spineLayout.constants";
import { SpineMissingValue } from "./SpineMissingValue";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./EntitySpineAssembly.schema";
import type { SpineGroup } from "./getSpineGroupsFromInput";
import type { ReactNode } from "react";

type Props = {
  entities: Input["entities"];
  missingLabel: string;
  groups: readonly SpineGroup[];
  frame: number;
  valueType: RoomyType;
  accent: string;
};

/** A row's corner before the theme's corner style. */
const CORNER = 6;

/** One row for each place, however many records it has. */
export function EntitySpineRows({
  entities,
  missingLabel,
  groups,
  frame,
  valueType,
  accent,
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const stroke = useCappedStroke("hairline") / 2;
  const type = useRoomyType({
    step: "xs",
    rooms: entities.map(({ label }) => {
      const width = SPINE_ROW_WORDS.besideValue;
      return { ...SPINE_ROW_WORDS, width, text: label };
    }),
  });
  const { left, width, height, top, pitch } = SPINE_ROWS;
  const box = { left, width, height, stroke, radius: scales.corner(CORNER) };
  const isAttached = frame >= SPINE_CUES.missing;
  return groups.map(({ entityId, records, rowIndex }) => {
    const container = { ...box, top: top + rowIndex * pitch };
    const sum = records[records.length - 1]?.sum ?? null;
    return (
      <g
        key={entityId}
        data-entity-row={entityId}
        data-value={isAttached ? String(sum) : "pending"}
      >
        <EntitySpineRow
          {...{ type, container, accent }}
          entity={entities[rowIndex]}
          index={rowIndex}
        />
        {isAttached && sum === null ? (
          <SpineMissingValue
            {...{ rowIndex, container }}
            text={missingLabel}
            type={valueType}
          />
        ) : undefined}
      </g>
    );
  });
}
