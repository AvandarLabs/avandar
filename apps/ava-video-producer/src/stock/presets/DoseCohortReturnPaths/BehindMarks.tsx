import { CELL, getColumnX } from "./cohortLayoutHelpers";
import { VisitMark } from "./VisitMark";
import type { RowCues } from "./getCohortSchedule";
import type { VisitState } from "./visitStateHelpers";
import type { ReactNode } from "react";

type Props = {
  /** Unique on the page. */
  id: string;
  participantId: string;
  /** Where the person is. */
  x: number;
  y: number;
  frame: number;
  /** The cues of the person's row at each visit. */
  cues: readonly RowCues[];
  /** The outcomes of the person, at each visit. */
  states: readonly VisitState[];
  children: ReactNode;
};

/** Luminance values of the mask. Neither one is ever painted. */
const MASK_SHOWN = "white";
const MASK_HIDDEN = "black";
/** What stays free between a mark's line and a person behind it. */
const HALO = 1.5;
/** A person this far from a mark is clear of it. */
const PASSING = 19;
/** Room around a person for every line of theirs. */
const AREA = { x: -30, y: -30, width: 60, height: 60 };

/** The marks that are set and close to the person. */
function _getPassedMarks({
  x,
  frame,
  cues,
  states,
}: Readonly<Pick<Props, "x" | "frame" | "cues" | "states">>) {
  return cues.flatMap(({ arrival }, visitIndex) => {
    const markX = getColumnX(visitIndex) + CELL.markX;
    return frame >= arrival && Math.abs(x - markX) < PASSING
      ? [{ x: markX, state: states[visitIndex] }]
      : [];
  });
}

/**
 * Lets a person pass behind the marks of the visits they are not at. Their
 * figure leaves out the mark and a little around it, so a missed visit stays
 * readable whatever ground a theme paints.
 */
export function BehindMarks({
  id,
  participantId,
  x,
  y,
  frame,
  cues,
  states,
  children,
}: Readonly<Props>): ReactNode {
  const passed = _getPassedMarks({ x, frame, cues, states });
  if (passed.length === 0) {
    return children;
  }
  const area = { ...AREA, x: x + AREA.x, y: y + AREA.y };
  return (
    <g mask={`url(#${id})`}>
      <defs>
        <mask
          id={id}
          data-screened-person={participantId}
          maskUnits="userSpaceOnUse"
          {...area}
        >
          <rect {...area} fill={MASK_SHOWN} />
          {passed.map((mark) => {
            return (
              <VisitMark
                key={mark.x}
                {...mark}
                y={y + CELL.markY}
                color={MASK_HIDDEN}
                halo={HALO}
              />
            );
          })}
        </mask>
      </defs>
      {children}
    </g>
  );
}
