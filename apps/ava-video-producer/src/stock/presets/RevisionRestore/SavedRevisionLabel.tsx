import { FitText } from "../../primitives/FitText/FitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  index: number;
  color: string;
  container: TextFitContainer;
};

/** Paints the title inside its historical revision card. */
export function SavedRevisionLabel({
  text,
  index,
  color,
  container,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      fit={{
        slotId: `revisions.${index}.label`,
        fieldPath: ["revisions", index, "label"],
        container,
      }}
      text={text}
      x={container.left + 10}
      y={403}
      width={185}
      maxLines={2}
      fontSize={12}
      normalizeWhitespace
      breakLongWords
      color={color}
    />
  );
}
