import { prop, propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HouseholdLabels } from "./HouseholdLabels";
import { HouseholdOutline } from "./HouseholdOutline";
import { HouseholdVisitStamps } from "./HouseholdVisitStamps";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { ReactNode } from "react";

type Props = {
  household: Input["households"][number];
  index: number;
  completed: Input["visits"];
  accent: string;
  showVisitStamps: boolean;
};

/** Paints one home, sharing its outline stroke with the ordinal's fit. */
export function HouseholdMapItem(props: Readonly<Props>): ReactNode {
  const { household, index, completed, accent, showVisitStamps } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const x = 80 + household.x * 480;
  const y = 120 + household.y * 270;
  const events = completed.filter(propEq("householdId", household.id));
  const isContacted = events.some(prop("contacted"));
  const state = isContacted
    ? "contacted"
    : events.length
      ? "no-contact"
      : "unvisited";
  const color = isContacted
    ? accent
    : events.length
      ? tokens.color.highlight
      : tokens.color.inactive;
  const strokeWidth = scales.stroke(
    isContacted ? tokens.stroke.emphasis : tokens.stroke.outline,
  );
  return (
    <g
      data-household-id={household.id}
      data-x={x}
      data-y={y}
      data-events={events.length}
      data-state={state}
    >
      <HouseholdOutline
        id={household.id}
        {...{ index, x, y, color, strokeWidth }}
      />
      <HouseholdLabels {...{ household, index, x, y, color, strokeWidth }} />
      {showVisitStamps ? (
        <HouseholdVisitStamps id={household.id} {...{ events, x, y, accent }} />
      ) : undefined}
    </g>
  );
}
