import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  MOBILE_CLINIC_ITEM,
  createMobileClinicNeighbor,
  getMobileClinicSlotDiagnostic,
} from "../MobileClinicRelocationTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MobileClinicRelocation.schema";

type MapAndSlotOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  mapObstacles: readonly StockObstacleBox[];
  bookingObstacles: readonly StockObstacleBox[];
  slotTabs: readonly StockObstacleBox[];
  peopleGlyphs: readonly StockObstacleBox[];
};

function _clearWrapped(
  slot: Readonly<WrappedTextSlot>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(slot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
  };
}

function _buildClearedMapSlot(
  theme: ResolvedVideoTheme,
  key: "map" | "clinic",
  text: string,
  y: number,
  width: number,
  maxLines: number,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    MOBILE_CLINIC_ITEM,
    ["copy", key],
    text,
    50,
    y,
    width,
    14,
    maxLines,
  );
  return {
    ..._clearWrapped(base, obstacles),
    ...getMobileClinicSlotDiagnostic({
      theme,
      shapeNeighbor: createMobileClinicNeighbor("clinic.map", "sketch.shape"),
      motionKinds: ["travel", "exit", "entrance"],
      motionNeighbor: createMobileClinicNeighbor(
        "clinic.vehicle",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildMapHeadingSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  mapObstacles: readonly StockObstacleBox[],
  bookingObstacles: readonly StockObstacleBox[],
  peopleGlyphs: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      MOBILE_CLINIC_ITEM,
      ["sceneLabel"],
      input.sceneLabel,
      50,
      38,
      850,
      14,
      2,
    ),
    _buildClearedMapSlot(
      theme,
      "map",
      input.copy.map,
      72,
      850,
      2,
      mapObstacles,
    ),
    _buildClearedMapSlot(theme, "clinic", input.copy.clinic, 334, 480, 3, [
      ...mapObstacles,
      ...bookingObstacles,
      ...peopleGlyphs,
    ]),
  ];
}

function _buildSiteSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const siteDiag = getMobileClinicSlotDiagnostic({
    theme,
    shapeNeighbor: createMobileClinicNeighbor("clinic.sites", "sketch.shape"),
    motionKinds: ["travel", "exit", "entrance"],
    motionNeighbor: createMobileClinicNeighbor(
      "clinic.vehicle",
      "motion.travel.easing",
    ),
  });
  return input.sites.map((site, index) => {
    return {
      ..._clearWrapped(
        getStockLabelSlot(
          theme,
          MOBILE_CLINIC_ITEM,
          ["sites", index, "label"],
          site.label,
          500,
          190 + index * 70,
          110,
          12,
          4,
        ),
        obstacles,
      ),
      ...siteDiag,
    };
  });
}

function _buildAppointmentSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const hasBooked = input.people.some((person) => {
    return person.slotId !== null;
  });
  const slotDiag = getMobileClinicSlotDiagnostic({
    theme,
    boxNeighbor: createMobileClinicNeighbor("clinic.slotTabs", "sketch.box"),
    shapeNeighbor: hasBooked
      ? createMobileClinicNeighbor("clinic.bookingConnectors", "sketch.shape")
      : undefined,
  });
  return input.slots.map((slot, index) => {
    return {
      ..._clearWrapped(
        getStockLabelSlot(
          theme,
          MOBILE_CLINIC_ITEM,
          ["slots", index, "label"],
          slot.label,
          680,
          162 + index * 44,
          240,
          14,
          2,
        ),
        obstacles,
      ),
      ...slotDiag,
    };
  });
}

/**
 * Declares scene heading, map/clinic captions, site labels, and appointment
 * slot labels for `getMobileClinicRelocationTextSlots`.
 */
export function getMobileClinicMapAndSlotTextSlots({
  input,
  theme,
  mapObstacles,
  bookingObstacles,
  slotTabs,
  peopleGlyphs,
}: Readonly<MapAndSlotOptions>): WrappedTextSlot[] {
  return [
    ..._buildMapHeadingSlots(
      input,
      theme,
      mapObstacles,
      bookingObstacles,
      peopleGlyphs,
    ),
    ..._buildSiteSlots(input, theme, [
      ...mapObstacles,
      ...bookingObstacles,
      ...slotTabs,
    ]),
    ..._buildAppointmentSlots(input, theme, [
      ...slotTabs,
      ...bookingObstacles,
      ...peopleGlyphs,
    ]),
  ];
}
