import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useWorkspaceCapacityTextSlot } from "../useWorkspaceCapacityTextSlot";
import { ResourceTabLabel } from "./ResourceTabLabel";
import type { Input } from "../WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

type Props = {
  resource: Input["existingResources"][number];
  slotPrefix: string;
  x: number;
  y: number;
  index: number;
  accent: string;
  showLabel: boolean;
  isExisting?: boolean;
  isSeated?: boolean;
};

/** Stable resource badge and optional full name within its physical tab. */
export function ResourceTab(options: Readonly<Props>): ReactNode {
  const { resource, slotPrefix, x, y, index, accent, showLabel } = options;
  const isExisting = options.isExisting ?? false;
  const isSeated = options.isSeated ?? false;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const badgeSlot = useWorkspaceCapacityTextSlot(`${slotPrefix}.badge`, x, y);
  const requestState = isExisting ? undefined : isSeated ? "seated" : "pending";
  const dash =
    !isExisting && !isSeated ? atomic.dash.tight.join(" ") : undefined;
  return (
    <g
      data-existing-resource={isExisting ? resource.id : undefined}
      data-request-resource={isExisting ? undefined : resource.id}
      data-request-state={requestState}
    >
      <StockRect
        data-resource-tab={resource.id}
        {...{ x, y, width: 78, height: 132 }}
        rx={scales.corner(6)}
        fill={tokens.color.surface}
        stroke={accent}
        strokeDasharray={dash}
      />
      <LabelSlots
        labels={[[String(index + 1), x + 10, y + 18, 58, 14, 1]]}
        slotContexts={[badgeSlot]}
      />
      {showLabel ? (
        <ResourceTabLabel
          label={resource.label}
          slotId={`${slotPrefix}.label`}
          {...{ x, y }}
        />
      ) : null}
    </g>
  );
}
