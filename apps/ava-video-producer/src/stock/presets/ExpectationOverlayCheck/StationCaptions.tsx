import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["tests"][number];
  index: number;
  input: Input;
  y: number;
};

/** Paints the station's captions and optional input label. */
export function StationCaptions({
  item,
  index,
  input,
  y,
}: Readonly<Props>): ReactNode {
  const label = {
    slotId: `tests.${index}.label`,
    fieldPath: ["tests", index, "label"],
  };
  return (
    <>
      <LabelSlots
        fits={[
          label,
          {
            slotId: `tests.${index}.labels.expected`,
            fieldPath: ["labels", "expected"],
          },
          {
            slotId: `tests.${index}.labels.observed`,
            fieldPath: ["labels", "observed"],
          },
        ]}
        labels={[
          [item.label, 45, y, 220, 12, 3],
          [input.labels.expected, 300, y - 15, 190, 12, 3],
          [input.labels.observed, 300, y + 69, 190, 12, 3],
        ]}
      />
      {input.showInputs ? (
        <g data-input={item.id}>
          <LabelSlots
            labels={[[item.inputLabel, 45, y + 48, 220, 12, 3]]}
            fits={_getStationInputFits(index)}
          />
        </g>
      ) : undefined}
    </>
  );
}

function _getStationInputFits(
  index: number,
): Parameters<typeof LabelSlots>[0]["fits"] {
  return [
    {
      slotId: `tests.${index}.inputLabel`,
      fieldPath: ["tests", index, "inputLabel"],
    },
  ];
}
