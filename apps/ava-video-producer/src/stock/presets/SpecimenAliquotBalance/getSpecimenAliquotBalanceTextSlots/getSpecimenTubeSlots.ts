import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { SPECIMEN_ALIQUOT_BALANCE_ITEM } from "../SpecimenAliquotBalanceTextGeometry";
import { getSpecimenVolumeEnvelopeTexts } from "./getSpecimenVolumeEnvelopeTexts";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SpecimenAliquotBalance.schema";

type TubeSlotOptions = {
  theme: ResolvedVideoTheme;
  tube: Input["parent"];
  fieldPrefix: ReadonlyArray<string | number>;
  centerX: number;
  settledVolume: number;
  minimumVolume: number;
  maximumVolume: number;
  showLineage: boolean;
};

type AllTubeSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  settledRemainder: number;
};

function _createTubeVolumeSlot(
  options: Readonly<TubeSlotOptions>,
): WrappedTextSlot {
  const {
    theme,
    fieldPrefix,
    centerX,
    settledVolume,
    minimumVolume,
    maximumVolume,
  } = options;
  const volumeBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SPECIMEN_ALIQUOT_BALANCE_ITEM,
      [...fieldPrefix, "volume"],
      settledVolume.toFixed(1),
      centerX,
      310,
      110,
      20,
      1,
    ),
    anchor: "middle",
    breakLongWords: false,
  };
  return {
    ...volumeBase,
    envelopeTexts: getSpecimenVolumeEnvelopeTexts({
      slot: volumeBase,
      minimum: minimumVolume,
      maximum: maximumVolume,
    }),
  };
}

function _createSingleTubeSlots(
  options: Readonly<TubeSlotOptions>,
): WrappedTextSlot[] {
  const { theme, tube, fieldPrefix, centerX, showLineage } = options;
  const labelSlot = getStockLabelSlot(
    theme,
    SPECIMEN_ALIQUOT_BALANCE_ITEM,
    [...fieldPrefix, "label"],
    tube.label,
    centerX - 55,
    345,
    110,
    14,
    5,
  );
  const idSlot = showLineage
    ? [
        getStockLabelSlot(
          theme,
          SPECIMEN_ALIQUOT_BALANCE_ITEM,
          [...fieldPrefix, "id"],
          tube.id,
          centerX - 55,
          435,
          110,
          12,
          3,
        ),
      ]
    : [];
  return [_createTubeVolumeSlot(options), labelSlot, ...idSlot];
}

/**
 * Declares base parent and child tube volume, label, and conditional lineage
 * ID slots for `specimen-aliquot-balance`.
 */
export function getSpecimenTubeSlots(
  options: Readonly<AllTubeSlotsOptions>,
): WrappedTextSlot[] {
  const { input, theme, settledRemainder } = options;
  const parentSlots = _createSingleTubeSlots({
    theme,
    tube: input.parent,
    fieldPrefix: ["parent"],
    centerX: 110,
    settledVolume: settledRemainder,
    minimumVolume: settledRemainder,
    maximumVolume: input.parent.volume,
    showLineage: input.showLineage,
  });
  const childSlots = input.aliquots.flatMap((aliquot, index) => {
    return _createSingleTubeSlots({
      theme,
      tube: aliquot,
      fieldPrefix: ["aliquots", index],
      centerX: 250 + index * 130,
      settledVolume: aliquot.volume,
      minimumVolume: 0,
      maximumVolume: aliquot.volume,
      showLineage: input.showLineage,
    });
  });
  return [...parentSlots, ...childSlots];
}
