import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CapacityTray } from "./CapacityTray";
import { PendingResources } from "./PendingResources/PendingResources";
import { ResourceTab } from "./ResourceTab";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

/** Authored resource collections, allowances and explicit choice. */
export type Props = GraphicProps & { input: Input };

function _getCapacityHeadingFits(
  allowanceField: "expandedAllowance" | "currentAllowance",
) {
  return [
    { slotId: "copy.workspace", fieldPath: ["copy", "workspace"] },
    { slotId: "copy.capacity", fieldPath: ["copy", "capacity"] },
    {
      slotId: `allowances.${allowanceField}.label`,
      fieldPath: ["allowances", allowanceField, "label"],
    },
    { slotId: "copy.retained", fieldPath: ["copy", "retained"] },
    { slotId: "copy.example", fieldPath: ["copy", "example"] },
  ];
}

function ExistingResourceTabs({
  input,
  accent,
}: Readonly<Pick<Props, "input" | "accent">>): ReactNode {
  return input.existingResources.map((resource, index) => {
    return (
      <ResourceTab
        key={resource.id}
        resource={resource}
        x={90 + index * 86}
        y={240}
        index={index}
        accent={accent}
        showLabel={input.showResourceLabels}
        isExisting
      />
    );
  });
}

/** Expand the same workspace only after an authored capacity choice. */
export function WorkspaceCapacityExtension({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const allowanceField =
    input.choice.decision === "expand" && frame >= 125
      ? "expandedAllowance"
      : "currentAllowance";
  const allowance = input.allowances[allowanceField];
  return (
    <g data-selected-limit={allowance.limit}>
      <LabelSlots
        fits={_getCapacityHeadingFits(allowanceField)}
        labels={[
          [input.copy.workspace, 60, 45, 840, 18, 2],
          [input.copy.capacity, 60, 95, 430, 12, 3],
          [`${allowance.label}: ${allowance.limit}`, 520, 95, 380, 12, 3],
          [input.copy.retained, 80, 191, 800, 14, 1],
          [input.copy.example, 60, 577, 840, 14, 1],
        ]}
      />
      <g opacity={motion.ramp(frame, 51, motion.scale(29))}>
        <LabelSlots
          fits={[{ slotId: "choice.label", fieldPath: ["choice", "label"] }]}
          labels={[[input.choice.label, 60, 158, 840, 16, 1]]}
        />
      </g>
      <CapacityTray input={input} frame={frame} accent={accent} />
      <ExistingResourceTabs input={input} accent={accent} />
      <PendingResources input={input} frame={frame} accent={accent} />
    </g>
  );
}
