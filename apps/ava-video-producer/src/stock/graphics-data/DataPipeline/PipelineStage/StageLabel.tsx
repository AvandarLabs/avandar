import { StageText } from "../StageText";
import { LABEL_Y } from "./PipelineStage.constants";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  x: number;
  label: string;
  detail: string;
  index: number;
  frame: number;
}> &
  Pick<TextFitHint, "container" | "unsupportedGeometry">;

/** The stage's title and note, centred under its icon. */
export function StageLabel({
  x,
  label,
  detail,
  index,
  frame,
  ...enclosure
}: Props): ReactNode {
  return (
    <>
      <StageText
        {...{ frame, index }}
        role="cardTitle"
        x={x}
        y={LABEL_Y}
        anchor="middle"
        fit={{
          slotId: `stages.${index}.label`,
          fieldPath: ["stages", index, "label"],
          classicReference: { fontId: "arial", fontSize: 22, width: 152 },
          ...enclosure,
        }}
      >
        {label}
      </StageText>
      <StageText
        {...{ frame, index }}
        role="note"
        x={x}
        y={371}
        anchor="middle"
        fit={{
          slotId: `stages.${index}.detail`,
          fieldPath: ["stages", index, "detail"],
          classicReference: { fontId: "arial", fontSize: 15, width: 152 },
          ...enclosure,
        }}
      >
        {detail}
      </StageText>
    </>
  );
}
