import { INK, LINE_PITCH } from "./revisionLayoutHelpers";
import { RevisionText } from "./RevisionText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** Which saved version's lines the document shows. */
  shownIndex: number;
  container: TextFitContainer;
};

const FONT_SIZE = 16;
const FIRST_BASELINE = 176;

/** One version's lines, each in the slot of its own position. */
export function RevisionCurrentLines({
  input,
  shownIndex,
  container,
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
    </g>
  );
}
