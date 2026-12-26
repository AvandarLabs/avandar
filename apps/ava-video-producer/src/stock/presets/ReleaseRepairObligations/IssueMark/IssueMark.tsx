import { IssueMarkShape } from "./IssueMarkShape";
import { IssueNumber } from "./IssueNumber";
import { useIssueColor } from "./useIssueColor";
import { useMarkStroke } from "./useMarkStroke";
import type { NumberedIssue } from "../getVisibleReleaseIssueRowsFromInput";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type Props = NumberedIssue &
  Pick<Input, "issueMarks"> & {
    /** Whether it hangs on the page or in the list. */
    place: "artifact" | "register";
    /** The edge it hangs on. */
    x: number;
    y: number;
    /** How large it is, from the edge it hangs on. */
    scale: number;
    accent: string;
  };

/** From the edge a mark hangs on to the middle of its number. */
const EDGE_TO_NUMBER = 5.3;

/**
 * The mark of a point with its number. It is the same on the page and in the
 * list, so the two are known to be one point when nothing joins them.
 */
export function IssueMark({
  issue,
  ordinal,
  scale,
  accent,
  ...place
}: Readonly<Props>): ReactNode {
  const strokeWidth = useMarkStroke();
  const color = useIssueColor({ issue, accent, on: "ground" });
  // It grows from the edge it hangs on, so its number stays off that edge.
  const [x, y] = [place.x, place.y].map((center) => {
    return center * (1 - scale);
  });
  return (
    <g
      transform={
        scale === 1 ? undefined : `translate(${x} ${y}) scale(${scale})`
      }
    >
      <IssueMarkShape
        issueId={issue.id}
        {...place}
        {...{ color, strokeWidth }}
      />
      <IssueNumber
        middle={place.x + EDGE_TO_NUMBER}
        {...place}
        {...{ ordinal, strokeWidth }}
      />
    </g>
  );
}
