import { FitText } from "../../primitives/FitText/FitText";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { Input } from "./DuplicateReviewStack.schema";
import type { ReactNode } from "react";

type Props = { input: Input; opacity: number };

const TITLE_SIZE = 24;
/** Where the title's room ends, above the comparison field's name. */
const TITLE_BOTTOM = 96;

/** The review's title over the field the candidates are compared on. */
export function ReviewHeadings({ input, opacity }: Readonly<Props>): ReactNode {
  return (
    <g opacity={opacity}>
      <LabelInRoom
        fit={{ slotId: "title", fieldPath: ["title"] }}
        text={input.title}
        x={44}
        y={50}
        width={872}
        fontSize={TITLE_SIZE}
        maxLines={2}
        bottom={TITLE_BOTTOM}
      />
      <FitText
        fit={{
          slotId: "comparisonFieldLabel",
          fieldPath: ["comparisonFieldLabel"],
        }}
        text={input.comparisonFieldLabel}
        x={44}
        y={110}
        width={872}
        fontSize={14}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
