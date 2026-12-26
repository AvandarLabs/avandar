import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getRowCue } from "../getReleaseSchedule";
import { IssueMark } from "../IssueMark/IssueMark";
import { REGISTER_COLUMNS, REGISTER_MARK_X } from "../releaseLayout.constants";
import { RowRule } from "./RowRule";
import { RowText } from "./RowText";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { NumberedIssue } from "../getVisibleReleaseIssueRowsFromInput";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "issueMarks"> & {
  row: NumberedIssue;
  /** Its place in the list, from 0. */
  index: number;
  /** The middle of the row. */
  y: number;
  height: number;
  fontSize: FitTextSize;
  markScale: number;
  frame: number;
  accent: string;
};

const FIELDS = ["label", "owner", "dueLabel"] as const;

/** An open point with its owner and its date, side by side. */
export function RegisterRow({
  row: { issue, ordinal },
  index,
  y,
  height,
  fontSize,
  markScale,
  issueMarks,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <CueFadeIn
      data-register-issue={issue.id}
      frame={frame}
      {...getRowCue(index)}
    >
      <RowRule issueId={issue.id} y={y + height / 2} accent={accent} />
      <IssueMark
        place="register"
        x={REGISTER_MARK_X}
        scale={markScale}
        {...{ issue, ordinal, issueMarks, y, accent }}
      />
      {FIELDS.map((field) => {
        return (
          <RowText
            key={field}
            text={issue[field]}
            fit={{
              slotId: `issues.${ordinal - 1}.register.${field}`,
              fieldPath: ["issues", ordinal - 1, field],
            }}
            {...REGISTER_COLUMNS[field]}
            {...{ y, height, fontSize }}
          />
        );
      })}
    </CueFadeIn>
  );
}
