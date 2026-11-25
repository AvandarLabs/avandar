import { JoinResultHeading } from "./JoinResultHeading";
import { JoinSourceHeadings } from "./JoinSourceHeadings/JoinSourceHeadings";
import { JoinUnmatchedHeading } from "./JoinUnmatchedHeading";
import type { Input } from "./KeyedRowZipper.schema";
import type { ReactNode } from "react";

/** Inputs for JoinHeadings. */
type Props = {
  frame: number;
  input: Input;
};

/** Result and unmatched headings belong to their distinct final regions. */
export function JoinHeadings({ frame, input }: Readonly<Props>): ReactNode {
  return (
    <g>
      {frame < 108 ? (
        <JoinSourceHeadings frame={frame} input={input} />
      ) : (
        <JoinResultHeading text={input.labels.result} />
      )}
      {input.showUnmatchedTray && frame >= 90 ? (
        <JoinUnmatchedHeading frame={frame} text={input.labels.unmatched} />
      ) : undefined}
    </g>
  );
}
