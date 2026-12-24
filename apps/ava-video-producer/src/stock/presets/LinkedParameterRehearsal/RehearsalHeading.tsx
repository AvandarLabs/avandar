import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { HEADINGS } from "./rehearsalLayout.constants";
import { RehearsalRule } from "./RehearsalRule";
import type { LanePath } from "./RehearsalReadout";
import type { ReactNode } from "react";

/** An output's rule and how it is placed. */
export type RowRule = {
  outputId: string;
  index: number;
  text: string;
  /** Under the ruler, or undefined for right under the heading. */
  longRuleDy: number | undefined;
};

type Props = {
  label: string;
  y: number;
  lane: LanePath;
  /** Undefined for the source, and where rules are hidden. */
  rule: RowRule | undefined;
};

/** It starts over the ruler and stays in its row. */
const FIRST_BASELINE = -14;
const NAME = { ...HEADINGS, fontSize: 14, maxLines: 3 } as const;
const NAME_BOTTOM = 25.4;
/** From a heading's last baseline to its rule. */
const RULE_STEP = 17;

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
    y: y + FIRST_BASELINE,
    bottom: y + NAME_BOTTOM,
    ...NAME,
  });
  const nameEnd =
    y + FIRST_BASELINE + (name === undefined ? 0 : getLastBaselineRise(name));
  return (
    <>
      <PaintedFitText fitted={name} />
      {rule ? (
        <RehearsalRule
          outputId={rule.outputId}
          index={rule.index}
          text={rule.text}
          y={
            rule.longRuleDy === undefined
              ? nameEnd + RULE_STEP
              : y + rule.longRuleDy
          }
          isLong={rule.longRuleDy !== undefined}
        />
      ) : undefined}
    </>
  );
}
