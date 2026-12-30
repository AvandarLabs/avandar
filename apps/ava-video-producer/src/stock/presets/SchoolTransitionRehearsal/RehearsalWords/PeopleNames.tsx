import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "../SchoolTransitionRehearsal.schema";
import type { RehearsalScene } from "../useRehearsalScene";
import type { ReactNode } from "react";

type Props = Pick<Input, "people"> &
  Pick<RehearsalScene, "learnerX" | "companionX">;

const NAME = { y: 457, bottom: 503, maxLines: 5 };
/** The learner's name starts by their foot and goes on ahead of them. */
const LEARNER = { width: 194, offset: -14 };
/** The companion's name, which at the start stays inside the picture. */
const COMPANION = { width: 148, leastMiddle: 122 };
/** The least room between the two names. */
const GAP = 12;

/**
 * The two names, which walk along under the feet of whom they name. When the
 * companion is close behind, the learner's name goes on a little further
 * ahead.
 */
export function PeopleNames({
  people,
  learnerX,
  companionX,
}: Readonly<Props>): ReactNode {
  const middle = Math.max(COMPANION.leastMiddle, companionX);
  const names = [
    {
      ...NAME,
      who: "learner",
      text: people.learner,
      width: LEARNER.width,
      x: Math.max(
        learnerX + LEARNER.offset,
        middle + COMPANION.width / 2 + GAP,
      ),
    },
    {
      ...NAME,
      who: "companion",
      text: people.companion,
      width: COMPANION.width,
      x: middle,
      anchor: "middle",
    },
  ] as const;
  const type = useRoomyType({ step: "xs", rooms: names });
  return (
    <g>
      {names.map(({ who, ...name }) => {
        return (
          <RoomyLabel
            key={who}
            {...name}
            type={type}
            fit={{ slotId: `people.${who}`, fieldPath: ["people", who] }}
          />
        );
      })}
    </g>
  );
}
