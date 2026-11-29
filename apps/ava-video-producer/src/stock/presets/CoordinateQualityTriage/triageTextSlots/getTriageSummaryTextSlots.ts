import {
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
} from "../../geospatial/geospatialTextSlots";
import { getCoordinateTriageGeometryFromInput } from "../getCoordinateTriageGeometryFromInput";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CoordinateQualityTriage.schema";

const ITEM = "coordinate-quality-triage";

function _ticks(theme: ResolvedVideoTheme, halfStroke: number): TextSlot[] {
  return (
    [
      ["west", "−180", 50, 410, "start"],
      ["east", "180", 390, 410, "end"],
      ["north", "90", 30, 184, "start"],
      ["south", "−90", 22, 390, "start"],
    ] as const
  ).map(([name, text, x, y, anchor]) => {
    return {
      ...getGeospatialRawSlot(theme, {
        item: ITEM,
        slotId: `ticks.${name}`,
        fieldPath: ["rows"],
        text,
        x,
        y,
        width: name === "north" || name === "south" ? 50 - x : 340,
        anchor,
      }),
      availableBounds:
        name === "north" || name === "south"
          ? { x: 0, y: 0, width: 50 - halfStroke, height: 600 }
          : {
              x: 0,
              y: 390 + halfStroke,
              width: 960,
              height: 425 - 390 - halfStroke * 2,
            },
      unsupportedGeometry:
        theme.semantic.sketch.shape.roughness ||
        theme.semantic.sketch.box.roughness
          ? "rough-shape"
          : undefined,
    };
  });
}

function _outcomeCount(
  theme: ResolvedVideoTheme,
  halfStroke: number,
  reason: keyof Input["labels"],
  index: number,
  maximum: number,
): TextSlot {
  return getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: `outcomes.${reason}.count`,
    fieldPath: ["labels", reason],
    text: String(maximum),
    envelopeTexts: Array.from({ length: maximum + 1 }, (_, value) => {
      return String(value);
    }),
    x: index ? 145 + (index - 1) * 135 : 370,
    y: index ? 422 : 132,
    width: index ? 120 : 40,
    anchor: "end",
    roleName: "body",
    inheritedFamily: true,
    availableBounds: {
      x: index ? 40 + (index - 1) * 135 : 330,
      y: index ? 390 + halfStroke : 0,
      width: index ? 120 : 60,
      height: index ? 35 - halfStroke * 2 : 180 - halfStroke,
    },
    unsupportedGeometry:
      theme.semantic.sketch.shape.roughness ||
      theme.semantic.sketch.box.roughness
        ? "rough-shape"
        : undefined,
  });
}

function _outcomeLabel(
  input: Input,
  theme: ResolvedVideoTheme,
  halfStroke: number,
  reason: keyof Input["labels"],
  index: number,
): TextSlot {
  return {
    ...getGeospatialLabelSlot(
      theme,
      ITEM,
      ["labels", reason],
      input.labels[reason],
      40 + (index - 1) * 135,
      516,
      120,
      12,
      6,
    ),
    availableBounds: {
      x: 40 + (index - 1) * 135,
      y: 493 + halfStroke,
      width: 120,
      height: 600 - 493 - halfStroke,
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-shape"
      : undefined,
  };
}

function _outcomes(
  input: Input,
  theme: ResolvedVideoTheme,
  halfStroke: number,
): TextSlot[] {
  return (["plotted", "missing", "nonNumeric", "range"] as const).flatMap(
    (reason, index) => {
      const maximum = input.rows.filter((row, rowIndex) => {
        return (
          getCoordinateTriageGeometryFromInput({ input, row, index: rowIndex })
            .reason === reason
        );
      }).length;
      return [
        _outcomeCount(theme, halfStroke, reason, index, maximum),
        ...(index
          ? [_outcomeLabel(input, theme, halfStroke, reason, index)]
          : []),
      ];
    },
  );
}

/**
 * Builds the graticule tick labels and outcome counter/label text slots for
 * the coordinate quality triage scene.
 *
 * Called by `getCoordinateQualityTriageTextSlots` alongside row slots before
 * applying geospatial neighbor clearance.
 */
export function getTriageSummaryTextSlots({
  input,
  theme,
  halfStroke,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
  halfStroke: number;
}>): TextSlot[] {
  return [..._ticks(theme, halfStroke), ..._outcomes(input, theme, halfStroke)];
}
