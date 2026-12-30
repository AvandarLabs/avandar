import { propEq } from "@avandar/utils";
import { getRoutePointFromProgress } from "../../primitives/RoutePath/getRoutePointFromProgress";
import { GUTTER_X, PERSON, ROW, STAMP } from "./attributionLayout.constants";
import type { RoutePoint } from "../../primitives/RoutePath/getRoutePointFromProgress";
import type { Input } from "./ActorAttributionSplit.schema";

/** Room between a stamp and a mark or a guide beside it. */
const STAMP_GAP = 9;
/** A guide may come this much closer than a mark. */
const GUIDE_REACH = 4;
/** How far from the middle of the shared stamp each person's marks leave it. */
const SHARED_EXIT = 12;
/** The route helper takes points between 0 and 1, so the stage is one unit. */
const STAGE_WIDTH = 960;

type EntrySource = {
  /** The person who acts, counted from the top of the stage. */
  personIndex: number;
  phase: Input["events"][number]["phase"];
};

/** The middle of a person's head. */
export function getHeadY(personIndex: number): number {
  return PERSON.headY + personIndex * PERSON.step;
}

/** The middle of a person's own stamp, or halfway between both of them. */
export function getStampY(owner: number | "shared"): number {
  const ownerIndex = owner === "shared" ? 0.5 : owner;
  return getHeadY(ownerIndex) + PERSON.reach.y;
}

/** The person and the account recorded for an entry, by phase and by ID. */
export function getEntryAccount({
  input,
  event,
}: Readonly<{ input: Input; event: Input["events"][number] }>): {
  personIndex: number;
  accountIndex: number;
} {
  const personIndex = input.collaborators.findIndex(
    propEq("id", event.collaboratorId),
  );
  const accountId =
    event.phase === "shared"
      ? input.sharedAccountId
      : input.collaborators[personIndex].individualAccountId;
  return {
    personIndex,
    accountIndex: input.accounts.findIndex(propEq("id", accountId)),
  };
}

/**
 * Where the mark of an entry is on its way from the stamp, down the gutter
 * and into its row. It passes no name and no finished row.
 */
export function getMarkPlace({
  personIndex,
  phase,
  row,
  progress,
}: Readonly<
  EntrySource & Readonly<{ row: number; progress: number }>
>): RoutePoint {
  const isShared = phase === "shared";
  const startY = isShared
    ? getStampY("shared") + (personIndex === 0 ? -SHARED_EXIT : SHARED_EXIT)
    : getStampY(personIndex);
  const endY = ROW.tops[row] + ROW.height / 2;
  const { x, y } = getRoutePointFromProgress({
    points: [
      { x: STAMP.x + STAMP.width + STAMP_GAP, y: startY },
      { x: GUTTER_X, y: startY },
      { x: GUTTER_X, y: endY },
      { x: ROW.markX, y: endY },
    ].map((point) => {
      return { x: point.x / STAGE_WIDTH, y: point.y / STAGE_WIDTH };
    }),
    progress,
  });
  return { x: x * STAGE_WIDTH, y: y * STAGE_WIDTH };
}

/** The line from the person who acts to the stamp they use. */
export function getGuidePath({
  personIndex,
  phase,
}: Readonly<EntrySource>): string {
  const y = getStampY(personIndex);
  const start = `M${PERSON.reach.x} ${y}`;
  if (phase === "individual") {
    return `${start} H${STAMP.x - STAMP_GAP + GUIDE_REACH}`;
  }
  const halfHeight = STAMP.height / 2 + STAMP_GAP - GUIDE_REACH;
  const end =
    getStampY("shared") + (personIndex === 0 ? -halfHeight : halfHeight);
  return `${start} H${STAMP.x + STAMP.width / 2} V${end}`;
}
