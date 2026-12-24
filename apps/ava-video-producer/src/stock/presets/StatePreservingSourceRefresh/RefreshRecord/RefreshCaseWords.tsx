import { PickerLabel } from "../../GroupedValuePicker/PickerLabel";
import { usePickerCardInk } from "../../GroupedValuePicker/usePickerCardInk";
import { usePickerType } from "../../GroupedValuePicker/usePickerType";
import {
  REFRESH_CASE,
  REFRESH_INSET,
  REFRESH_ROW,
} from "../refreshLayout.constants";
import { RefreshLiteral } from "../RefreshLiteral";
import type {
  PickerRoom,
  PickerType,
} from "../../GroupedValuePicker/getPickerLabelLayout";
import type { RefreshStep } from "../getRefreshPlanFromInput";
import type { Input } from "../StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type FieldPath = ReadonlyArray<string | number>;
type Props = {
  input: Input;
  step: RefreshStep;
  isApplied: boolean;
};

const X = REFRESH_CASE.left + REFRESH_INSET;
const ID_Y = 20;
/** The name of the case, and under it what the source had to say. */
const NAME = { y: 38, bottom: 58, width: 300, maxLines: 2 };
const NOTE = { y: 62, bottom: 96, width: 332, maxLines: 3 };

type CaseRooms = {
  /** The name before the refresh and after it, in the same place. */
  names: [PickerRoom, PickerRoom];
  note: PickerRoom & { field: "missing" | "unchanged" };
  type: PickerType;
};

/** Where the words of a case stand. All of them have one size. */
function useCaseRooms({
  input: { labels },
  step: { record, index, source, kind },
}: Readonly<Pick<Props, "input" | "step">>): CaseRooms {
  const top = REFRESH_ROW.top + index * REFRESH_ROW.pitch;
  const [name, note] = [NAME, NOTE].map((room) => {
    return { ...room, y: top + room.y, bottom: top + room.bottom };
  });
  const names: CaseRooms["names"] = [
    { ...name, text: record.label },
    { ...name, text: source?.label ?? record.label },
  ];
  const field = kind === "missing" ? "missing" : "unchanged";
  const noted = { ...note, field, text: labels[field] } as const;
  // Both names decide on the size, so the change moves nothing.
  const type = usePickerType({ step: "3xs", rooms: [...names, noted] });
  return { names, note: noted, type };
}

/** The words of a case that come from the source. */
export function RefreshCaseWords({
  input,
  step,
  isApplied,
}: Readonly<Props>): ReactNode {
  const { names, note, type } = useCaseRooms({ input, step });
  const { record, index, sourceIndex, kind } = step;
  const top = REFRESH_ROW.top + index * REFRESH_ROW.pitch;
  const box = { top, height: REFRESH_ROW.height, radius: 0, stroke: 0.5 };
  const container = { ...REFRESH_CASE, ...box };
  const isRenamed = isApplied && kind === "changed";
  const labelPath = isRenamed
    ? ["sourceRows", sourceIndex]
    : ["records", index];
  const common = { x: X, type, card: "surface" } as const;
  const getFit = (part: { name: string; fieldPath: FieldPath }) => {
    const { name, fieldPath } = part;
    return { slotId: `records.${index}.${name}`, fieldPath, container };
  };
  const nameFit = getFit({
    name: isRenamed ? "sourceLabel" : "label",
    fieldPath: [...labelPath, "label"],
  });
  return (
    <>
      <RefreshLiteral
        value={record.id}
        x={X}
        y={top + ID_Y}
        color={usePickerCardInk("surface")}
        fit={getFit({ name: "id", fieldPath: ["records", index, "id"] })}
      />
      <PickerLabel {...names[isRenamed ? 1 : 0]} {...common} fit={nameFit} />
      {isApplied && kind !== "changed" ? (
        <PickerLabel
          {...note}
          {...common}
          fit={getFit({ name: "outcome", fieldPath: ["labels", note.field] })}
        />
      ) : null}
    </>
  );
}
