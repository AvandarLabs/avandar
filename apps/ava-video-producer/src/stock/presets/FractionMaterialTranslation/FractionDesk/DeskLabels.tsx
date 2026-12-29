import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getPaintedLabelLayout } from "../../../primitives/LabelInRoom/getPaintedLabelLayout";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DeskAnswer } from "./DeskAnswer";
import type { Input } from "../FractionMaterialTranslation.schema";
import type { FractionType } from "../useFractionType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  index: number;
  input: Input;
  type: FractionType;
  /** The middle of the material. */
  x: number;
  y: number;
};

/** The words start this far under the material and end above the caption. */
const NAME = { depth: 102, width: 220, maxLines: 5 };
const LOWEST = 186;
/** From the last line of the name to the answer, in type sizes. */
const STEP = 1.4;

/** What the material is, and under it the answer once all parts are full. */
export function DeskLabels({
  frame,
  index,
  input: { fraction, representations, showFractionNotation },
  type: { answer, label },
  x,
  y,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const field = `representations.${index}`;
  const line = {
    ...{ x, width: NAME.width, bottom: y + LOWEST },
    anchor: "middle",
  } as const;
  const name = {
    ...{ ...line, text: representations[index].materialLabel },
    ...{ y: y + NAME.depth + label.drop, maxLines: NAME.maxLines },
    fontSize: label.fontSize,
  };
  const layout = getPaintedLabelLayout({ ...name, role });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  return (
    <>
      <LabelInRoom
        {...name}
        fit={{
          slotId: `${field}.materialLabel`,
          fieldPath: ["representations", index, "materialLabel"],
        }}
      />
      {showFractionNotation ? (
        <DeskAnswer
          {...{ ...line, frame, fraction, index }}
          y={name.y + rise + STEP * answer.fontSize}
          fontSize={answer.fontSize}
        />
      ) : undefined}
    </>
  );
}
