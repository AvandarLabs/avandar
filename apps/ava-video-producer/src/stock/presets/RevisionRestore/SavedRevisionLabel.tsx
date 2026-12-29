import { INK } from "./revisionLayoutHelpers";
import { RevisionText } from "./RevisionText";
import { SAVED_LINES } from "./SavedRevisionLines";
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
    <RevisionText
      box={{
        text,
        x: container.left + 10,
        y: container.top + 21,
        width: 185,
        fontSizes: [12],
        maxLines: 2,
        bottom: SAVED_LINES.firstBaseline - SAVED_LINES.fontSize * INK.above,
        fit: {
          slotId: `revisions.${index}.label`,
          fieldPath: ["revisions", index, "label"],
          container,
        },
      }}
      color={color}
    />
  );
}
