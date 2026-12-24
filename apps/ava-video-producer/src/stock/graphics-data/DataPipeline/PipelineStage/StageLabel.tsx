import { StageText } from "../StageText";
import { LABEL_WIDTH, LABEL_Y, NOTE_Y } from "./PipelineStage.constants";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { StageTextSizes } from "./useStageTextSizes";
import type { ReactNode } from "react";

type Enclosure = Pick<TextFitHint, "container" | "unsupportedGeometry">;
type Props = Readonly<{
  x: number;
  label: string;
  detail: string;
  index: number;
  frame: number;
  textSizes: StageTextSizes;
}> &
  Enclosure;

/** What Classic admits in a card, whatever size the theme sets. */
const FIT_HINTS = {
  label: {
    classicReference: { fontId: "arial", fontSize: 22, width: LABEL_WIDTH },
  },
  detail: {
    classicReference: { fontId: "arial", fontSize: 15, width: LABEL_WIDTH },
  },
} as const;

function _getFitHint({
  index,
  field,
  enclosure,
}: Readonly<{
  index: number;
  field: keyof typeof FIT_HINTS;
  enclosure: Enclosure;
}>): TextFitHint {
  return {
    slotId: `stages.${index}.${field}`,
    fieldPath: ["stages", index, field],
    ...FIT_HINTS[field],
    ...enclosure,
  };
}

/** The stage's title and note, centred under its icon. */
export function StageLabel({
  x,
  label,
  detail,
  index,
  frame,
  textSizes,
  ...enclosure
}: Props): ReactNode {
  const line = { x, index, frame, anchor: "middle" } as const;
  return (
    <>
      <StageText
        {...line}
        role="cardTitle"
        y={LABEL_Y}
        fittedSize={textSizes.cardTitle}
        fit={_getFitHint({ index, field: "label", enclosure })}
      >
        {label}
      </StageText>
      <StageText
        {...line}
        role="note"
        y={NOTE_Y}
        fittedSize={textSizes.note}
        fit={_getFitHint({ index, field: "detail", enclosure })}
      >
        {detail}
      </StageText>
    </>
  );
}
