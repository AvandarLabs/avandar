import { propEq } from "@avandar/utils";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MAP_PLOT } from "./MapClusterUnfold.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./MapClusterUnfold.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = { input: Input; accent: string };
type Label = ComponentProps<typeof LabelSlots>["labels"][number];
type CountLabelOptions = {
  index: number;
  clusterLabel: string;
  numMembers: number;
  columnLeft: number;
  halfStroke: number;
  isRough: boolean;
};

const BAR_LENGTH_PER_MEMBER = 12;
const COUNT_BAR_Y = 590;
const COUNT_COLUMN_WIDTH = 150;

function _getCountLabels(
  options: Readonly<CountLabelOptions>,
): ComponentProps<typeof LabelSlots> {
  const { index, clusterLabel, numMembers, columnLeft, halfStroke, isRough } =
    options;
  const mapBottom = MAP_PLOT.y + MAP_PLOT.height;
  const bounds = {
    x: columnLeft,
    y: mapBottom + halfStroke,
    width: COUNT_COLUMN_WIDTH,
    height: COUNT_BAR_Y - mapBottom - 2 * halfStroke,
  };
  const unsupportedGeometry = isRough ? "rough-shape" : undefined;
  const title = `${index + 1} · ${clusterLabel}`;
  const pairs: Array<[Label, TextFitHint]> = [
    [
      [title, columnLeft, 528, COUNT_COLUMN_WIDTH, 12, 3],
      {
        slotId: `clusters.${index}.label`,
        fieldPath: ["clusters", index, "label"],
        bounds,
        unsupportedGeometry,
      },
    ],
    [
      [String(numMembers), columnLeft, 582, COUNT_COLUMN_WIDTH, 12, 1],
      {
        slotId: `clusters.${index}.count`,
        fieldPath: ["clusters", index],
        bounds,
        unsupportedGeometry,
      },
    ],
  ];
  return {
    labels: pairs.map(([label]) => {
      return label;
    }),
    fits: pairs.map(([, fit]) => {
      return fit;
    }),
  };
}

/** Draws each anchor's membership subtotal for `ClusterLedger`. */
export function ClusterCounts({ input, accent }: Readonly<Props>): ReactNode {
  const { stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = shapes.stroke(stroke.hairline);
  const isRough = Boolean(sketch.shape.roughness || sketch.box.roughness);
  return (
    <g>
      {input.clusters.map((cluster, index) => {
        const numMembers = input.points.filter(
          propEq("clusterId", cluster.id),
        ).length;
        const columnLeft = MAP_PLOT.x + index * 162;
        const labels = _getCountLabels({
          index,
          clusterLabel: cluster.label,
          numMembers,
          columnLeft,
          halfStroke: strokeWidth / 2,
          isRough,
        });
        return (
          <g key={cluster.id} data-cluster={cluster.id} data-count={numMembers}>
            <LabelSlots {...labels} />
            <SketchedShape
              shape={{
                kind: "path",
                d: `M${columnLeft} ${COUNT_BAR_Y} h${numMembers * BAR_LENGTH_PER_MEMBER}`,
              }}
              profile={sketch.shape}
              stroke={accent}
              strokeWidth={strokeWidth}
            />
          </g>
        );
      })}
    </g>
  );
}
