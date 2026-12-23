import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import {
  ROLE_MARK_SIZE,
  type HeadingPlace,
  type WordingRole,
} from "./getDialogueLayout";
import { RoleMark } from "./RoleMark";
import type { ReactNode } from "react";

type Props = {
  role: WordingRole;
  label: string;
  place: HeadingPlace;
  accent: string;
};

/** Between the mark and the name. */
const GAP = 8;
/** From the top of the mark to the baseline beside its middle. */
const MARK_RISE = 12;
const FONT_SIZE = 12;

/** What the cards of one role are, next to the mark they all carry. */
export function RoleHeading({
  role,
  label,
  place: { left, right, y, bottom },
  accent,
}: Readonly<Props>): ReactNode {
  const x = left + ROLE_MARK_SIZE.width + GAP;
  return (
    <g>
      <RoleMark {...{ role, accent }} x={left} y={y - MARK_RISE} />
      <LabelInRoom
        {...{ x, y, bottom }}
        text={label}
        width={right - x}
        fontSize={FONT_SIZE}
        maxLines={3}
        fit={{ slotId: `labels.${role}`, fieldPath: ["labels", role] }}
      />
    </g>
  );
}
