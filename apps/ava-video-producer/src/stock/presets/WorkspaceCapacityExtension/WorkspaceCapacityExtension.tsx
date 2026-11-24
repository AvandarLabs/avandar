import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CapacityTray } from "./CapacityTray";
import { getWorkspaceCapacityTextSlots } from "./getWorkspaceCapacityTextSlots/getWorkspaceCapacityTextSlots";
import { PendingResources } from "./PendingResources/PendingResources";
import { ResourceTab } from "./ResourceTab/ResourceTab";
import { WorkspaceCapacityHeadings } from "./WorkspaceCapacityHeadings";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

/** Authored resource collections, allowances and explicit choice. */
export type Props = GraphicProps & { input: Input };

/** Expand the same workspace only after an authored capacity choice. */
export function WorkspaceCapacityExtension({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getWorkspaceCapacityTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  const isExpanded = input.choice.decision === "expand" && frame >= 125;
  const allowance = isExpanded
    ? input.allowances.expandedAllowance
    : input.allowances.currentAllowance;
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g data-selected-limit={allowance.limit}>
        <WorkspaceCapacityHeadings
          input={input}
          frame={frame}
          isExpanded={isExpanded}
        />
        <CapacityTray input={input} frame={frame} accent={accent} />
        {input.existingResources.map((resource, index) => {
          return (
            <ResourceTab
              key={resource.id}
              resource={resource}
              slotPrefix={`existingResources.${index}`}
              x={90 + index * 86}
              y={240}
              index={index}
              accent={accent}
              showLabel={input.showResourceLabels}
              isExisting
            />
          );
        })}
        <PendingResources input={input} frame={frame} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
