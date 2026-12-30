import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { CATEGORY_COLUMN, ROWS } from "./installPlaces";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** What the rows are, and the name of the field over its own column. */
export function RecordHeadings({ input }: Readonly<Props>): ReactNode {
  const title = {
    text: input.copy.records,
    width: 390,
    maxLines: 3,
    y: 74,
    bottom: 111,
  };
  const heading = {
    text: input.utility.fieldLabel,
    width: CATEGORY_COLUMN.headingWidth,
    maxLines: 3,
    y: 131,
    bottom: 149,
  };
  const type = useFittingType({ step: "3xs", rooms: [title, heading] });
  return (
    <g>
      <PlacedLabel
        {...{ ...title, type }}
        x={ROWS.x + 10}
        fit={{ slotId: "copy.records", fieldPath: ["copy", "records"] }}
      />
      <PlacedLabel
        {...{ ...heading, type }}
        x={CATEGORY_COLUMN.middle}
        anchor="middle"
        fit={{
          slotId: "utility.fieldLabel",
          fieldPath: ["utility", "fieldLabel"],
        }}
      />
    </g>
  );
}
