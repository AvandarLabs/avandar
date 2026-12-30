import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { ReactNode } from "react";

type Props = {
  text: string;
  accent: string;
  /** Whether a list of names stands beside the slab. */
  hasList: boolean;
};

const TYPE = { fontSize: 16, maxLines: 3 } as const;
const OVER_LIST = { x: 660, y: 146, bottom: 196, width: 264 };
const BESIDE_BRACKET = { x: 638, y: 352, bottom: 410, width: 286 };

/** What the pieces are together: over their list, or beside the bracket. */
export function WorkGroupingLabel({
  text,
  accent,
  hasList,
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      fit={{ slotId: "groupingLabel", fieldPath: ["groupingLabel"] }}
      text={text}
      {...(hasList ? OVER_LIST : BESIDE_BRACKET)}
      {...TYPE}
      color={accent}
    />
  );
}
