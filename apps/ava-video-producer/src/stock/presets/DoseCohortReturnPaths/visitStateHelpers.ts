import { propEq } from "@avandar/utils";
import type { Input } from "./DoseCohortReturnPaths.schema";

/** A person and their records. */
export type Participant = Input["participants"][number];
/** What is known about one person at one visit. */
export type VisitState = Participant["records"][number]["state"];

/** A person's states in visit order, however their records are listed. */
export function getVisitStates({
  visits,
  participant,
}: Readonly<{
  visits: Input["visits"];
  participant: Participant;
}>): VisitState[] {
  return visits.map(({ id }) => {
    const record = participant.records.find(propEq("visitId", id));
    if (!record) {
      throw new Error("Every participant requires a record for this visit.");
    }
    return record.state;
  });
}

/**
 * The first visit a person missed since they were last there, if they are
 * back at the visit asked about. Undefined for any other visit.
 */
export function getMissedVisitBeforeReturn({
  states,
  visitIndex,
}: Readonly<{
  states: readonly VisitState[];
  visitIndex: number;
}>): number | undefined {
  if (states[visitIndex] !== "recorded") {
    return undefined;
  }
  const lastThere = states.lastIndexOf("recorded", visitIndex - 1);
  const isBefore = visitIndex > 0;
  const missed = states.indexOf(
    "missed",
    isBefore && lastThere >= 0 ? lastThere : 0,
  );
  return isBefore && missed >= 0 && missed < visitIndex ? missed : undefined;
}
