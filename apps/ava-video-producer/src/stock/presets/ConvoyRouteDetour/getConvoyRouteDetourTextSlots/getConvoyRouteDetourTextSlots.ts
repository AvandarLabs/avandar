import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CONVOY_ITEM,
  getConvoyNativeValueRole,
  getConvoySlotBands,
  getConvoySlotDiagnostic,
  getConvoyThemeMetrics,
  type ConvoyFramePose,
  type ConvoyThemeMetrics,
} from "../ConvoyRouteDetourTextGeometry";
import { getConvoyRouteFromRole } from "../getConvoyRouteFromRole";
import { getConvoyClearanceRelations } from "./getConvoyClearanceRelations";
import { getConvoyObstaclesForBands } from "./getConvoyObstacleBoxes";
import { getConvoyTimelineFromTheme } from "./getConvoyTimelineFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ConvoyRouteDetour.schema";

type ConvoyBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly ConvoyFramePose[];
  metrics: ConvoyThemeMetrics;
};

type CopySpec = Readonly<{
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
}>;

function _finalizeSlot<Slot extends TextSlot>(
  context: Readonly<ConvoyBuildContext>,
  baseSlot: Slot,
  extraObstacles: readonly StockObstacleBox[] = [],
): Slot {
  const { input, theme, timeline, metrics } = context;
  const bands = getConvoySlotBands(baseSlot);
  const obstacles = [
    ...getConvoyObstaclesForBands(input, timeline, metrics, bands),
    ...extraObstacles,
  ];
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getConvoySlotDiagnostic(theme),
  };
}

function _getCaptionSpecs(input: Readonly<Input>): CopySpec[] {
  return [
    {
      fieldPath: ["scenarioCaption"],
      text: input.scenarioCaption,
      x: 40,
      y: 38,
      width: 880,
      fontSize: 16,
    },
    {
      fieldPath: ["locations", "depotLabel"],
      text: input.locations.depotLabel,
      x: 65,
      y: 95,
      width: 245,
      fontSize: 14,
    },
    {
      fieldPath: ["locations", "destinationLabel"],
      text: input.locations.destinationLabel,
      x: 365,
      y: 95,
      width: 245,
      fontSize: 14,
    },
    {
      fieldPath: ["locations", "junctionLabel"],
      text: input.locations.junctionLabel,
      x: 665,
      y: 95,
      width: 245,
      fontSize: 14,
    },
    {
      fieldPath: ["obstruction", "label"],
      text: input.obstruction.label,
      x: 40,
      y: 505,
      width: 280,
      fontSize: 14,
    },
  ];
}

function _getCopyWrappedSlots(
  context: Readonly<ConvoyBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const routeSpecs: CopySpec[] = input.showRouteLabels
    ? input.routes.map((route, index) => {
        return {
          fieldPath: ["routes", index, "label"],
          text: route.label,
          x: 350 + index * 300,
          y: 505,
          width: 270,
          fontSize: 14,
        };
      })
    : [];
  return [..._getCaptionSpecs(input), ...routeSpecs].map((spec) => {
    const baseSlot = getStockLabelSlot(
      theme,
      CONVOY_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      3,
    );
    return _finalizeSlot(context, baseSlot);
  });
}

function _getCopyIndexSlots(
  context: Readonly<ConvoyBuildContext>,
): SingleLineTextSlot[] {
  const valueRole = getConvoyNativeValueRole(context.theme);
  const fields = ["depotLabel", "destinationLabel", "junctionLabel"] as const;
  return fields.map((field, index) => {
    const baseSlot: SingleLineTextSlot = {
      item: CONVOY_ITEM,
      slotId: `copy.index.${index}`,
      fieldPath: ["locations", field],
      tokenPath: "text.graphic.value",
      text: String(index + 1),
      role: valueRole,
      fontSize: valueRole.fontSize,
      x: 40 + index * 300,
      y: 95,
      width: STOCK_TEXT_CANVAS.width,
      anchor: "start",
      policy: "single-line",
      classicValidation: { policy: "unbounded" },
    };
    return _finalizeSlot(context, baseSlot);
  });
}

function _getLandmarkSlots(
  context: Readonly<ConvoyBuildContext>,
): SingleLineTextSlot[] {
  const { input, theme } = context;
  const valueRole = getConvoyNativeValueRole(theme);
  const points = getConvoyRouteFromRole({ input, role: "blocked" }).points;
  const landmarkPoints = [points[0], points[points.length - 1], points[1]];
  const fields = ["depotLabel", "destinationLabel", "junctionLabel"] as const;
  const baseSlots: SingleLineTextSlot[] = landmarkPoints.map((point, index) => {
    return {
      item: CONVOY_ITEM,
      slotId: `landmarks.${index}`,
      fieldPath: ["locations", fields[index]],
      tokenPath: "text.graphic.value",
      text: String(index + 1),
      role: valueRole,
      fontSize: valueRole.fontSize,
      x: 80 + point.x * 800,
      y: 180 + point.y * 280 + 44,
      width: STOCK_TEXT_CANVAS.width,
      anchor: "middle",
      policy: "single-line",
      classicValidation: { policy: "unbounded" },
    };
  });
  const paints = baseSlots.map((slot) => {
    return getStockTextPaint(slot);
  });
  return baseSlots.map((baseSlot, index) => {
    const peerObstacles = paints.flatMap((paint, peerIndex) => {
      return peerIndex !== index && paint ? [paint] : [];
    });
    return _finalizeSlot(context, baseSlot, peerObstacles);
  });
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares header, location, route, obstruction, index, and landmark text
 * slots for `convoy-route-detour` across every animated pose and route shape.
 */
export function getConvoyRouteDetourTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getConvoyTimelineFromTheme(input, theme);
  const metrics = getConvoyThemeMetrics(theme);
  const context: ConvoyBuildContext = { input, theme, timeline, metrics };
  const slots: TextSlot[] = [
    ..._getCopyWrappedSlots(context),
    ..._getCopyIndexSlots(context),
    ..._getLandmarkSlots(context),
  ];
  return withStockTextClearance(slots, getConvoyClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
