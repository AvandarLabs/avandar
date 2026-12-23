import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import {
  ROLE_MARK_SIZE,
  type HeadingPlace,
  type WordingRole,
} from "./getDialogueLayout";
import { HeadingRule } from "./HeadingRule";
import { RoleMark } from "./RoleMark";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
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
/** The line beside a row's heading: how far off it is, and its least. */
const RULE = { distance: 14, shortest: 22 };

/** How wide a name is painted. An Arial layout reports far more than that. */
function _getNameWidth(fitted: StockTextLayout): number {
  if (fitted.slot.role.fontId !== "arial") {
    return fitted.width;
  }
  return Math.max(
    0,
    ...getTextLinesFromLayout(fitted).map((text) => {
      return getConservativeWidthFromText({ text, fontSize: FONT_SIZE });
    }),
  );
}

/**
 * What the cards of one role are, next to the mark they all carry. The name
 * of a whole row stands in its middle, between two lines that reach over the
 * cards on either side.
 */
export function RoleHeading({
  role,
  label,
  place: { left, right, y, bottom, isAcrossRow },
  accent,
}: Readonly<Props>): ReactNode {
  const lead = ROLE_MARK_SIZE.width + (label.trim() ? GAP : 0);
  const margin = isAcrossRow ? RULE.distance + RULE.shortest : 0;
  const fitted = useLabelInRoom({
    ...{ y, bottom },
    text: label,
    x: isAcrossRow ? (left + right + lead) / 2 : left + lead,
    width: right - left - lead - 2 * margin,
    anchor: isAcrossRow ? "middle" : "start",
    fontSize: FONT_SIZE,
    maxLines: 3,
    fit: { slotId: `labels.${role}`, fieldPath: ["labels", role] },
  });
  const width = lead + (fitted ? _getNameWidth(fitted) : 0);
  const start = isAcrossRow ? (left + right - width) / 2 : left;
  const top = y - MARK_RISE;
  return (
    <g>
      <RoleMark {...{ role, accent }} x={start} y={top} />
      <PaintedFitText fitted={fitted} />
      {isAcrossRow ? (
        <HeadingRule
          {...{ left, right }}
          y={top + ROLE_MARK_SIZE.height / 2}
          gap={{
            from: start - RULE.distance,
            to: start + width + RULE.distance,
          }}
        />
      ) : undefined}
    </g>
  );
}
