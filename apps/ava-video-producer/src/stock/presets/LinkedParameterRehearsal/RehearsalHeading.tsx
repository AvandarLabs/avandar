import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { NAME, NAME_ROOM } from "./getRulePlaceFromOutput";
import { HEADINGS } from "./rehearsalLayout.constants";
import { RehearsalRule } from "./RehearsalRule";
import type { RulePlace } from "./getRulePlaceFromOutput";
import type { LanePath } from "./RehearsalReadout";
import type { ReactNode } from "react";

/** An output's rule and how it is placed. */
export type RowRule = {
  outputId: string;
  index: number;
  text: string;
  place: RulePlace;
};

type Props = {
  label: string;
  y: number;
  lane: LanePath;
  /** Undefined for the source, and where rules are hidden. */
  rule: RowRule | undefined;
};

/** What a ruler stands for and the rule it follows. */
export function RehearsalHeading({
  label,
  y,
  lane,
  rule,
}: Readonly<Props>): ReactNode {
  const name = useLabelInRoom({
    text: label,
    fit: {
      slotId: [...lane, "label"].join("."),
      fieldPath: [...lane, "label"],
    },
    x: HEADINGS.x,
    y: y + NAME_ROOM.y,
    bottom: y + NAME_ROOM.bottom,
    ...NAME,
  });
  return (
    <>
      <PaintedFitText fitted={name} />
      {rule ? <RehearsalRule {...rule} y={y + rule.place.dy} /> : undefined}
    </>
  );
}
