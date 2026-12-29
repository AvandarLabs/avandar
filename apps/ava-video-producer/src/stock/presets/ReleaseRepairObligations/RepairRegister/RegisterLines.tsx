import { getReleaseIssueTabRect } from "../IssueMark/getReleaseIssueTabRect";
import { RELEASE_NOTCH } from "../IssueMark/ReleaseNotchGeometry.constants";
import { REGISTER_MARK_X, type Point } from "../releaseLayout.constants";
import { getRegisterRowY } from "./getRegisterRowY";
import { ObligationUnfold } from "./ObligationUnfold";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReleaseScene } from "../useReleaseScene";
import type { ReactNode } from "react";

type Props = Pick<ReleaseScene, "followUps" | "artifactX" | "linesExit"> &
  Pick<Input, "issueMarks"> & {
    frame: number;
    accent: string;
  };

/** A notch is open on this side, so a line stops before its number. */
const NUMBER_GAP = 4;

/** Where a line leaves a mark: a tab's side, or the corner of a notch. */
function _getOuterEdge({
  issueMarks,
  x,
  y,
}: Readonly<Pick<Input, "issueMarks"> & Point>): Point {
  return issueMarks === "tabs"
    ? { x: getReleaseIssueTabRect({ artifactX: x, y }).x, y }
    : { x, y: y - RELEASE_NOTCH.halfHeight };
}

/** The lines from the page to the list, which go before the page does. */
export function RegisterLines({
  followUps,
  artifactX,
  linesExit,
  issueMarks,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const numRows = followUps.length;
  return linesExit < 1 ? (
    <g opacity={1 - linesExit}>
      {followUps.map(({ issue: { id }, pageY }, index) => {
        const source = _getOuterEdge({ issueMarks, x: artifactX, y: pageY });
        const y = getRegisterRowY({ index, numRows });
        const edge = _getOuterEdge({ issueMarks, x: REGISTER_MARK_X, y });
        const x = edge.x - (issueMarks === "tabs" ? 0 : NUMBER_GAP);
        return (
          <ObligationUnfold
            key={id}
            issueId={id}
            target={{ x, y }}
            {...{ index, source, frame, accent }}
          />
        );
      })}
    </g>
  ) : undefined;
}
