import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReleaseRepairTextSlots } from "./getReleaseRepairTextSlots/getReleaseRepairTextSlots";
import { ReleaseArtifact } from "./ReleaseArtifact/ReleaseArtifact";
import { ReleaseRecipientBay } from "./ReleaseRecipientBay";
import { RepairRegisterAndHeldBracket } from "./RepairRegisterAndHeldBracket";
import { useReleaseRepairObligationsPresentation } from "./useReleaseRepairObligationsPresentation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A physical release gate preserves every unresolved limitation and commitment.
 */
export function ReleaseRepairObligations(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const presentation = useReleaseRepairObligationsPresentation(props);
  const slots = getReleaseRepairTextSlots({
    input: props.input,
    theme,
    canvas: { width: 960, height: 600 },
  });

  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ReleaseRecipientBay {...presentation} />
        <g opacity={presentation.motion.reveal(props.frame, 12)}>
          <CheckedLabels
            slots={slots}
            ids={["labels.resolved", "labels.open"]}
          />
        </g>
        <ReleaseArtifact
          input={props.input}
          frame={props.frame}
          accent={props.accent}
          artifactX={presentation.artifactX}
        />
        <RepairRegisterAndHeldBracket
          props={props}
          presentation={presentation}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
