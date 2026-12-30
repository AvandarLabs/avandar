import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PlannerCard } from "./PlannerCard";
import { PlannerPlaces } from "./plannerPlaces";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

/** What the person has already. None of these cards ever changes. */
export function TakenCommitments({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  const { accentAlt } = GraphicThemeHooks.useGraphicTokens().color;
  return (
    <g>
      {input.commitments.map((commitment, index) => {
        const cell = PlannerPlaces.getCell({
          calendar: input,
          dayId: commitment.initialDayId,
          bandId: commitment.initialBandId,
        });
        return commitment.kind === "support" ? undefined : (
          <PlannerCard
            key={commitment.id}
            {...{ commitment, index }}
            box={PlannerPlaces.getTakenBox({ calendar: input, cell })}
            color={accentAlt}
          />
        );
      })}
    </g>
  );
}
