import { StageText } from "../StageText";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { StagePanelData } from "./PipelineStage.types";
import type { ReactNode } from "react";

type Props = Pick<StagePanelData, "frame" | "index" | "stage"> & {
  /** The card the ordinal has to stay inside. */
  panelFit: Pick<TextFitHint, "container" | "unsupportedGeometry">;
};

/** The two-digit place of a stage in the corner of its card. */
export function StageOrdinal({
  frame,
  index,
  stage,
  panelFit,
}: Readonly<Props>): ReactNode {
  return (
    <StageText
      role="pill"
      frame={frame}
      index={index}
      x={stage.x + 22}
      y={239}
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
