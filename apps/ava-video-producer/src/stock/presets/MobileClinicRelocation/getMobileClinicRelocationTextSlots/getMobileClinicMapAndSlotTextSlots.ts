import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { MOBILE_CLINIC_ITEM } from "../MobileClinicRelocationTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MobileClinicRelocation.schema";

function _createMapHeadingSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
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
    getStockLabelSlot(
      theme,
      MOBILE_CLINIC_ITEM,
      ["copy", "map"],
      input.copy.map,
      50,
      72,
      850,
      14,
      2,
    ),
    getStockLabelSlot(
      theme,
      MOBILE_CLINIC_ITEM,
      ["copy", "clinic"],
      input.copy.clinic,
      50,
      334,
      480,
      14,
      3,
    ),
  ];
}

function _createSiteSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return input.sites.map((site, index) => {
    return getStockLabelSlot(
      theme,
      MOBILE_CLINIC_ITEM,
      ["sites", index, "label"],
      site.label,
      500,
      190 + index * 70,
      110,
      12,
      4,
    );
  });
}

function _createAppointmentSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return input.slots.map((slot, index) => {
    return getStockLabelSlot(
      theme,
      MOBILE_CLINIC_ITEM,
      ["slots", index, "label"],
      slot.label,
      680,
      162 + index * 44,
      240,
      14,
      2,
    );
  });
}

/**
 * Declares scene heading, map/clinic captions, site labels, and appointment
 * slot labels before directional text-to-text and obstacle clearance.
 */
export function getMobileClinicMapAndSlotTextSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    ..._createMapHeadingSlots(input, theme),
    ..._createSiteSlots(input, theme),
    ..._createAppointmentSlots(input, theme),
  ];
}
