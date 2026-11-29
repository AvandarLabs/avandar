import { propEq } from "@avandar/utils";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getGeospatialLabelSlot,
  withGeospatialTextClearance,
} from "../geospatial/geospatialTextSlots";
import { getMapClusterLocationSlots } from "./getMapClusterLocationSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { GeospatialTextNeighbors } from "../geospatial/geospatialTextSlots";
import type { Input } from "./MapClusterUnfold.schema";

const ITEM = "map-cluster-unfold";
function _stroke(theme: ResolvedVideoTheme): number {
  return (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
}
function _pointSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  point: Input["points"][number],
  index: number,
): TextSlot[] {
  const text = `${index + 1} · ${point.label} → ${input.clusters.findIndex(propEq("id", point.clusterId)) + 1}`;
  const bounds = {
    x: 584 + _stroke(theme),
    y: 0,
    width: 960 - 584 - _stroke(theme),
    height: 600,
  };
  const rough = theme.semantic.sketch.shape.roughness
    ? ("rough-shape" as const)
    : undefined;
  return [
    {
      ...getGeospatialLabelSlot(
        theme,
        ITEM,
        ["points", index, "label"],
        text,
        600,
        153 + index * 44,
        312,
        12,
        2,
      ),
      availableBounds: bounds,
      unsupportedGeometry: rough,
    },
    ...(input.showMemberIds
      ? [_pointIdSlot(theme, point, index, bounds, rough)]
      : []),
  ];
}
function _pointIdSlot(
  theme: ResolvedVideoTheme,
  point: Input["points"][number],
  index: number,
  bounds: NonNullable<TextSlot["availableBounds"]>,
  rough: TextSlot["unsupportedGeometry"],
): TextSlot {
  return getLiteralDataTextSlot({
    theme,
    item: ITEM,
    slotId: `points.${index}.id`,
    fieldPath: ["points", index, "id"],
    text: point.id,
    x: 600,
    y: 179 + index * 44,
    width: 312,
    availableBounds: bounds,
    unsupportedGeometry: rough,
  });
}
function _clusterSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  cluster: Input["clusters"][number],
  index: number,
): TextSlot[] {
  const members = input.points.filter(propEq("clusterId", cluster.id)).length;
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const rough =
    theme.semantic.sketch.shape.roughness || theme.semantic.sketch.box.roughness
      ? ("rough-shape" as const)
      : undefined;
  const availableBounds = {
    x: 48 + index * 162,
    y: 500 + _stroke(theme),
    width: 150,
    height: 90 - _stroke(theme) * 2,
  };
  return (
    [
      ["label", `${index + 1} · ${cluster.label}`, 528, 3],
      ["count", String(members), 582, 1],
    ] as const
  ).map(([field, text, y, maxLines]) => {
    return {
      ...label(
        ["clusters", index, field],
        text,
        48 + index * 162,
        y,
        150,
        12,
        maxLines,
      ),
      fieldPath:
        field === "count" ? ["clusters", index] : ["clusters", index, "label"],
      availableBounds,
      unsupportedGeometry: rough,
    };
  });
}

function _relations(input: Input): GeospatialTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["copy.before", "copy.after"] },
    {
      slotId: "copy.before",
      above: ["copy.context"],
      right: ["copy.after"],
      below: ["labels.points", "labels.clusters"],
    },
    {
      slotId: "copy.after",
      above: ["copy.context"],
      left: ["copy.before"],
      below: ["points.0.label"],
    },
    ...["labels.points", "labels.clusters"].map((slotId) => {
      return { slotId, above: ["copy.before"] };
    }),
    ...input.points.flatMap((_, index) => {
      return _pointRelations(input, index);
    }),
    ...input.clusters.flatMap((_, index) => {
      return [
        {
          slotId: `clusters.${index}.label`,
          below: [`clusters.${index}.count`],
          ...(index ? { left: [`clusters.${index - 1}.label`] } : {}),
          ...(index < input.clusters.length - 1
            ? { right: [`clusters.${index + 1}.label`] }
            : {}),
        },
        {
          slotId: `clusters.${index}.count`,
          above: [`clusters.${index}.label`],
        },
      ];
    }),
    {
      slotId: "labels.total",
      above: [
        `points.${input.points.length - 1}.${input.showMemberIds ? "id" : "label"}`,
      ],
    },
  ];
}
function _pointRelations(
  input: Input,
  index: number,
): GeospatialTextNeighbors[] {
  const prefix = `points.${index}`;
  const above = index
    ? [`points.${index - 1}.${input.showMemberIds ? "id" : "label"}`]
    : ["copy.after"];
  const below =
    index < input.points.length - 1
      ? [`points.${index + 1}.label`]
      : ["labels.total"];
  return [
    {
      slotId: `${prefix}.label`,
      above,
      below: input.showMemberIds ? [`${prefix}.id`] : below,
    },
    ...(input.showMemberIds
      ? [{ slotId: `${prefix}.id`, above: [`${prefix}.label`], below }]
      : []),
  ];
}

/** Declares every map cluster string without selecting an animation frame. */
export function getMapClusterUnfoldTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const slots: TextSlot[] = [
    label(["copy", "context"], input.copy.context, 48, 28, 864, 14, 1),
    label(["copy", "before"], input.copy.before, 48, 58, 440, 14, 3),
    label(["copy", "after"], input.copy.after, 600, 58, 312, 14, 3),
    ...(["points", "clusters"] as const).map((field) => {
      return {
        ...label(["labels", field], input.labels[field], 48, 116, 480, 14, 2),
        availableBounds: {
          x: 0,
          y: 0,
          width: 528,
          height: 140 - _stroke(theme),
        },
        unsupportedGeometry: theme.semantic.sketch.box.roughness
          ? ("rough-shape" as const)
          : undefined,
      };
    }),
    ...input.points.flatMap((point, index) => {
      return _pointSlots(input, theme, point, index);
    }),
    ...input.clusters.flatMap((cluster, index) => {
      return _clusterSlots(input, theme, cluster, index);
    }),
    label(
      ["labels", "total"],
      `${input.labels.total}: ${input.points.length}`,
      600,
      536,
      312,
      14,
      3,
    ),
    ...getMapClusterLocationSlots(input, theme),
  ];
  return withGeospatialTextClearance(slots, _relations(input));
}
