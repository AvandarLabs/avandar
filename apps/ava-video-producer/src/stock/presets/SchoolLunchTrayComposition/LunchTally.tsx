import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { getNumCompleteTrays } from "./getNumCompleteTrays";
import { LUNCH_PLACES } from "./lunchPlaces.constants";
import { MissingKey } from "./MissingKey";
import type { Input } from "./SchoolLunchTrayComposition.schema";
import type { LunchType } from "./useLunchType";
import type { ReactNode } from "react";

type Props = { accent: string; input: Input; type: LunchType };

const FIRST = { y: 535, bottom: 541 };
const SECOND = { y: 555, bottom: 563 };
const COUNT = { x: LUNCH_PLACES.left, y: 547, width: 84, bottom: 560 };
const WORDS = { x: 124, width: 480, maxLines: 1 };

/**
 * How many trays have everything, beside the words for its two numbers, and
 * what the outline of a missing component means.
 */
export function LunchTally({
  accent,
  input,
  type: { tally, word },
}: Readonly<Props>): ReactNode {
  const { emphasizeMissingComponents, labels, trays } = input;
  const numComplete = getNumCompleteTrays(input);
  const first = { ...FIRST, y: FIRST.y + word.drop, fontSize: word.fontSize };
  const second = {
    ...SECOND,
    y: SECOND.y + word.drop,
    fontSize: word.fontSize,
  };
  return (
    <g data-complete-trays={numComplete} data-planned-trays={trays.length}>
      <LabelInRoom
        {...COUNT}
        y={COUNT.y + tally.drop}
        text={`${numComplete} / ${trays.length}`}
        fontSize={tally.fontSize}
        maxLines={1}
        fit={{ slotId: "tally.complete", fieldPath: ["trays"] }}
      />
      <LabelInRoom
        {...{ ...WORDS, ...first }}
        text={labels.matchesPlan}
        fit={{
          slotId: "labels.matchesPlan",
          fieldPath: ["labels", "matchesPlan"],
        }}
      />
      <LabelInRoom
        {...{ ...WORDS, ...second }}
        text={labels.plannedTrays}
        fit={{
          slotId: "labels.plannedTrays",
          fieldPath: ["labels", "plannedTrays"],
        }}
      />
      {emphasizeMissingComponents ? (
        <MissingKey {...{ accent, word }} text={labels.missing} />
      ) : undefined}
    </g>
  );
}
