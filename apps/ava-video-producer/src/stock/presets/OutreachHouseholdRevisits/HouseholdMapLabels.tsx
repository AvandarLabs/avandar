import { HouseholdListLabels } from "./HouseholdListLabels";
import { HouseholdVisitStamps } from "./HouseholdVisitStamps";
import { OutreachCheckedLabel } from "./OutreachCheckedLabel";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { ReactNode } from "react";

type HouseholdLabelPlacement = {
  x: number;
  y: number;
  rowY: number;
  color: string;
  events: Input["visits"];
};

type Props = {
  showVisitStamps: boolean;
  household: Input["households"][number];
  index: number;
  accent: string;
  placement: Readonly<HouseholdLabelPlacement>;
};

/** Renders checked household labels and optional visit stamps for one home. */
export function HouseholdMapLabels(props: Readonly<Props>): ReactNode {
  const { showVisitStamps, household, index, accent, placement } = props;
  const digit = String(index + 1);
  return (
    <>
      <OutreachCheckedLabel
        slotId={`households.${index}.mapIndex`}
        text={digit}
        x={placement.x}
        y={placement.y + 1}
        width={30}
        fontSize={14}
        maxLines={1}
        anchor="middle"
        breakLongWords={false}
      />
      <HouseholdListLabels
        index={index}
        digit={digit}
        label={household.label}
        rowY={placement.rowY}
        color={placement.color}
      />
      {showVisitStamps ? (
        <HouseholdVisitStamps
          householdId={household.id}
          x={placement.x}
          y={placement.y}
          accent={accent}
          events={placement.events}
        />
      ) : undefined}
    </>
  );
}
