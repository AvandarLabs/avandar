import { FitText } from "../../primitives/FitText/FitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  hasBoard: boolean;
  container: TextFitContainer;
};
/** Classroom Board Text for the authored scene. */
export function ClassroomBoardText({
  input,
  frame,
  hasBoard,
  container,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      text={input.activity.boardText}
      fit={{
        slotId: "activity.boardText",
        fieldPath: ["activity", "boardText"],
        container,
      }}
      x={360}
      y={125}
      width={310}
      fontSize={hasBoard && frame >= 72 ? 16 : 14}
      maxLines={4}
      breakLongWords
      normalizeWhitespace
    />
  );
}
