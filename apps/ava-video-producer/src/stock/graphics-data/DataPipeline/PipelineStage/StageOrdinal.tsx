import { StageText } from "../StageText";
import { ORDINAL_INSET, ORDINAL_Y } from "./PipelineStage.constants";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { StagePanelData } from "./PipelineStage.types";
import type { ReactNode } from "react";

type Props = Pick<StagePanelData, "frame" | "index" | "stage" | "textSizes"> & {
  /** The card the ordinal has to stay inside. */
  panelFit: Pick<TextFitHint, "container" | "unsupportedGeometry">;
};

/** The two-digit place of a stage in the corner of its card. */
export function StageOrdinal({
  frame,
  index,
  stage,
  textSizes,
  panelFit,
}: Readonly<Props>): ReactNode {
  return (
    <StageText
      role="pill"
      frame={frame}
      index={index}
      x={stage.x + ORDINAL_INSET}
      y={ORDINAL_Y}
      fittedSize={textSizes.pill}
      fit={{
        slotId: `stages.${index}.ordinal`,
        fieldPath: ["stages", index],
        ...panelFit,
      }}
    >
      {`0${index + 1}`}
    </StageText>
  );
}
