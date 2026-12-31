import { propEq } from "@avandar/utils";
import { PlannerPlaces, type PlannerBox } from "./plannerPlaces";
import type { Input } from "./PersonLedSupportCalendar.schema";

/** The one commitment that moves, and the places it is at. */
export type Visit = {
  commitment: Input["commitments"][number];
  /** Its place among the commitments. */
  index: number;
  /** Beside the calendar. */
  waiting: PlannerBox;
  /** Where the worker brings it, in the cell that is taken. */
  proposed: PlannerBox;
  /** Where the person moves it. */
  agreed: PlannerBox;
};

/** Finds the support visit and the three places it stands at. */
export function getVisitFromInput(calendar: Readonly<Input>): Visit {
  const index = calendar.commitments.findIndex(propEq("kind", "support"));
  const commitment = calendar.commitments[index];
  const { initialDayId, initialBandId, agreedDayId, agreedBandId } = commitment;
  const [proposed, agreed] = [
    { dayId: initialDayId, bandId: initialBandId },
    { dayId: agreedDayId, bandId: agreedBandId },
  ].map((ids) => {
    const cell = PlannerPlaces.getCell({ calendar, ...ids });
    return PlannerPlaces.getVisitBox({ calendar, cell });
  });
  return {
    commitment,
    index,
    waiting: PlannerPlaces.getWaitingBox(calendar),
    proposed,
    agreed,
  };
}
