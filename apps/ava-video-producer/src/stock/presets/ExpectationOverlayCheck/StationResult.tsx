import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { StateGlyph } from "./StateGlyph";
import { RESULT } from "./stationLayout.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { CaseState } from "./getCaseState";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  state: CaseState;
  /** The first baseline of the case. */
  y: number;
  accent: string;
  type: RoomyType;
};

/** From the middle of the first line to its baseline. */
const BASELINE = 4;
const FIELDS = {
  match: "match",
  mismatch: "mismatch",
  unobserved: "untested",
} as const;

/**
 * What came out of a case, in the author's words. A case without an observed
 * value gets no verdict, only the words that nobody looked.
 */
export function StationResult({
  input: { tests, labels, showStateGlyphs },
  index,
  state,
  y,
  accent,
  type: { fontSize, drop },
}: Readonly<Props>): ReactNode {
  const field = FIELDS[state];
  const { markX, wordsX, right, maxLines, bottom } = RESULT;
  const x = showStateGlyphs ? wordsX : markX;
  return (
    <g data-verdict={state === "unobserved" ? undefined : tests[index].id}>
      {showStateGlyphs ? (
        <StateGlyph state={state} y={y + RESULT.y} accent={accent} />
      ) : null}
      <LabelInRoom
        {...{ x, maxLines, fontSize }}
        text={labels[field]}
        y={y + RESULT.y + BASELINE + drop}
        width={right - x}
        bottom={y + bottom}
        fit={{
          slotId: `tests.${index}.labels.${field}`,
          fieldPath: ["labels", field],
        }}
      />
    </g>
  );
}
