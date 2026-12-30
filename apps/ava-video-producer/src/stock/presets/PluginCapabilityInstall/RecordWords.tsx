import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { CATEGORY_COLUMN, ROWS } from "./installPlaces";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  categories: Input["categories"];
  categoryIndex: number;
  isIdShown: boolean;
  y: number;
};

/** A row's ID on the left and its category in the middle of its own cell. */
export function RecordWords({
  id,
  index,
  categories,
  categoryIndex,
  isIdShown,
  y,
}: Readonly<Props>): ReactNode {
  const room = { y: y + 17, bottom: y + 40, maxLines: 3 };
  const idRoom = { ...room, text: id, width: 180 };
  const nameRoom = {
    ...room,
    text: categories[categoryIndex].label,
    width: CATEGORY_COLUMN.textWidth,
  };
  const type = useFittingType({ step: "3xs", rooms: [idRoom, nameRoom] });
  const placed = {
    type,
    middle: y + ROWS.height / 2,
    card: "surface",
  } as const;
  return (
    <g>
      {isIdShown ? (
        <PlacedLabel
          {...{ ...idRoom, ...placed }}
          x={ROWS.x + 17}
          fit={{
            slotId: `records.${index}.id`,
            fieldPath: ["records", index, "id"],
          }}
        />
      ) : null}
      <PlacedLabel
        {...{ ...nameRoom, ...placed }}
        x={CATEGORY_COLUMN.middle}
        anchor="middle"
        fit={{
          slotId: `records.${index}.categoryLabel`,
          fieldPath: ["categories", categoryIndex, "label"],
        }}
      />
    </g>
  );
}
