import { propEq } from "@avandar/utils";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PointId } from "./PointId";
import type { Input } from "./MapClusterUnfold.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

function useRosterFit() {
  const { stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const left = 584 + shapes.stroke(stroke.hairline) / 2;
  return {
    bounds: {
      ...STOCK_TEXT_CANVAS,
      x: left,
      width: STOCK_TEXT_CANVAS.width - left,
    },
    unsupportedGeometry: sketch.shape.roughness
      ? ("rough-shape" as const)
      : undefined,
  };
}

/** Each keyed source identity remains listed through coincident grouping. */
export function PointRoster({ input }: Readonly<Props>): ReactNode {
  const fit = useRosterFit();
  return (
    <g>
      {input.points.map((point, index) => {
        return (
          <g key={point.id} data-roster-point={point.id}>
            <LabelSlots
              labels={[
                [
                  `${index + 1} · ${point.label} → ${input.clusters.findIndex(propEq("id", point.clusterId)) + 1}`,
                  600,
                  153 + index * 44,
                  312,
                  12,
                  2,
                ],
              ]}
              fits={[
                {
                  slotId: `points.${index}.label`,
                  fieldPath: ["points", index, "label"],
                  ...fit,
                },
              ]}
            />
            {input.showMemberIds ? (
              <PointId
                value={point.id}
                x={600}
                y={179 + index * 44}
                index={index}
                {...fit}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
