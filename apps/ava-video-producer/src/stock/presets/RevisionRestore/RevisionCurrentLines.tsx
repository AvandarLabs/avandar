import { ChangeMarks, type Marks } from "./ChangeMarks";
import { INK, LINE_PITCH } from "./revisionLayout";
import { RevisionText } from "./RevisionText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** Which saved version's lines the document shows. */
  shownIndex: number;
  container: TextFitContainer;
  marks: Marks;
};

const FONT_SIZE = 16;
const FIRST_BASELINE = 176;

/** One version's lines, and a mark beside each line the restore changes. */
export function RevisionCurrentLines({
  input,
  shownIndex,
  container,
  marks,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.revisions[shownIndex].content.map((text, index) => {
        const y = FIRST_BASELINE + index * LINE_PITCH;
        return (
          <RevisionText
            key={index}
            box={{
              text,
              x: 294,
              y,
              width: 370,
              fontSizes: [FONT_SIZE, 14, 12],
              maxLines: 2,
              bottom: y + LINE_PITCH - FONT_SIZE * INK.above,
              fit: {
                slotId: `current.content.${index}`,
                fieldPath: ["revisions", shownIndex, "content", index],
                container,
              },
            }}
          />
        );
      })}
      {input.showChangedLines && marks.opacity > 0 ? (
        <ChangeMarks input={input} marks={marks} />
      ) : undefined}
    </g>
  );
}
