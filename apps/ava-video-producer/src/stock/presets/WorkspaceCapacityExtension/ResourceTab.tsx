import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

type Props = {
  resource: Input["existingResources"][number];
  x: number;
  y: number;
  index: number;
  accent: string;
  showLabel: boolean;
  isExisting?: boolean;
  requestedIndex?: number;
  isSeated?: boolean;
};

function _getResourceTabBox(left: number, top: number, radius: number) {
  return {
    left,
    top,
    width: 78,
    height: 132,
    radius,
    stroke: 0.5,
  };
}

function _getResourceBadgeFit({
  collection,
  resourceIndex,
  container,
}: Readonly<{
  collection: "existingResources" | "requestedResources";
  resourceIndex: number;
  container: ReturnType<typeof _getResourceTabBox>;
}>) {
  return [
    {
      slotId: `${collection}.${resourceIndex}.index`,
      fieldPath: [collection, resourceIndex],
      container,
    },
  ];
}

function _getResourceNameFit({
  collection,
  resourceIndex,
  container,
}: Readonly<{
  collection: "existingResources" | "requestedResources";
  resourceIndex: number;
  container: ReturnType<typeof _getResourceTabBox>;
}>) {
  return [
    {
      slotId: `${collection}.${resourceIndex}.label`,
      fieldPath: [collection, resourceIndex, "label"],
      container,
    },
  ];
}
/** Stable resource badge and optional full name within its physical tab. */
export function ResourceTab(props: Readonly<Props>): ReactNode {
  const { resource, x, y, index, accent, showLabel, requestedIndex } = props;
  const { isExisting = false, isSeated = false } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const collection = isExisting ? "existingResources" : "requestedResources";
  const resourceIndex = requestedIndex ?? index;
  const container = _getResourceTabBox(x, y, scales.corner(6));
  return (
    <g
      data-existing-resource={isExisting ? resource.id : undefined}
      data-request-resource={isExisting ? undefined : resource.id}
      data-request-state={
        isExisting ? undefined : isSeated ? "seated" : "pending"
      }
    >
      <StockRect
        data-resource-tab={resource.id}
        x={x}
        y={y}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
        stroke={accent}
        strokeDasharray={
          !isExisting && !isSeated ? atomic.dash.tight.join(" ") : undefined
        }
      />
      <LabelSlots
        fits={_getResourceBadgeFit({ collection, resourceIndex, container })}
        labels={[[String(index + 1), x + 10, y + 18, 58, 14, 1]]}
      />
      {showLabel ? (
        <LabelSlots
          fits={_getResourceNameFit({ collection, resourceIndex, container })}
          labels={[[resource.label, x + 5, y + 36, 68, 12, 6]]}
        />
      ) : null}
    </g>
  );
}
