import { PickerLabel } from "../../GroupedValuePicker/PickerLabel";
import { usePickerCardInk } from "../../GroupedValuePicker/usePickerCardInk";
import { usePickerType } from "../../GroupedValuePicker/usePickerType";
import {
  REFRESH_INSET,
  REFRESH_RAIL,
  REFRESH_ROW,
} from "../refreshLayout.constants";
import { RefreshLiteral } from "../RefreshLiteral";
import type { RefreshStep } from "../getRefreshPlanFromInput";
import type { ReactNode } from "react";

type Props = Pick<RefreshStep, "index" | "sourceIndex"> & {
  source: NonNullable<RefreshStep["source"]>;
};

const X = REFRESH_RAIL.left + REFRESH_INSET;
const ID_Y = 20;
/** The name as the source has it now, under its ID. */
const NAME = { y: 38, bottom: 93, maxLines: 3 };

/** One row of the source: the ID that finds its case, and the name. */
export function RefreshSourceWords({
  index,
  sourceIndex,
  source: { id, label },
}: Readonly<Props>): ReactNode {
  const top = REFRESH_ROW.top + index * REFRESH_ROW.pitch;
  const { left, width } = REFRESH_RAIL;
  const { height } = REFRESH_ROW;
  const container = { left, top, width, height, radius: 0, stroke: 0.5 };
  const name = {
    ...NAME,
    text: label,
    y: top + NAME.y,
    bottom: top + NAME.bottom,
    width: width - 2 * REFRESH_INSET,
  };
  const type = usePickerType({ step: "3xs", rooms: [name] });
  const slot = `sourceRows.${sourceIndex}`;
  return (
    <>
      <RefreshLiteral
        value={id}
        x={X}
        y={top + ID_Y}
        color={usePickerCardInk("surface")}
        fit={{
          slotId: `${slot}.id`,
          fieldPath: ["sourceRows", sourceIndex, "id"],
          container,
        }}
      />
      <PickerLabel
        {...name}
        x={X}
        card="surface"
        type={type}
        fit={{
          slotId: `${slot}.label`,
          fieldPath: ["sourceRows", sourceIndex, "label"],
          container,
        }}
      />
    </>
  );
}
