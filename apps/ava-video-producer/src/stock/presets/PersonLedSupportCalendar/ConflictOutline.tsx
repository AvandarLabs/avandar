import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLANNER_CUES } from "./plannerCues";
import { PlannerPlaces } from "./plannerPlaces";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  commitment: Input["commitments"][number];
  frame: number;
};

/** Marks the cell that is taken once, while the visit stands in it. */
export function ConflictOutline({
  input,
  commitment: { initialDayId, initialBandId },
  frame,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { proposed, moved } = PLANNER_CUES;
  const progress = (frame - proposed) / (moved - proposed);
  const cell = PlannerPlaces.getCell({
    calendar: input,
    dayId: initialDayId,
    bandId: initialBandId,
  });
  return progress <= 0 || progress >= 1 ? undefined : (
    <g data-conflict-outline="" opacity={Math.sin(Math.PI * progress)}>
      <SteadyRect
        {...PlannerPlaces.getCellBox({ calendar: input, cell })}
        fill="none"
        stroke={color.highlight}
      />
    </g>
  );
}
