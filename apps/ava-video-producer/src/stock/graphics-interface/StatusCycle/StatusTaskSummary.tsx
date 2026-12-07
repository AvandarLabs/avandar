import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { useStatusPanelFit } from "./useStatusPanelFit";
import { useStatusProgressFit } from "./useStatusProgressFit";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the status task summary layer for StatusCycle. */
export function StatusTaskSummary({
  progress,
  accent,
}: Readonly<Pick<Props, "progress" | "accent">>): ReactNode {
  const panelFit = useStatusPanelFit();
  const progressText = `${Math.round(progress * 100)}%`;
  const progressFit = useStatusProgressFit(progressText, panelFit);
  return (
    <>
      <Text
        role="footnote"
        x={212}
        y={408}
        fit={{
          slotId: "displayCopy.sampleTask",
          fieldPath: ["displayCopy", "sampleTask"],
          ...panelFit,
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["status-cycle"].sampleTask,
        })}
      </Text>
      {progressFit ? (
        <Text
          role="footnote"
          x={748}
          y={408}
          anchor="end"
          fill={accent}
          fit={progressFit}
        >
          {progressText}
        </Text>
      ) : null}
    </>
  );
}
