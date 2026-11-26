import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { SAVED_SEED_ITEM } from "../SavedSeedSeasonReturnTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SavedSeedSeasonReturn.schema";

type SeedHeaderSlotOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
};

type SlotSpec = Readonly<{
  path: readonly string[];
  text: string;
  x: number;
  y: number;
  width: number;
  size: FitTextSize;
  maxLines: number;
  envelope?: readonly string[];
}>;

function _createBaseSlot(
  theme: ResolvedVideoTheme,
  spec: SlotSpec,
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    SAVED_SEED_ITEM,
    spec.path,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.size,
    spec.maxLines,
  );
  return {
    ...baseSlot,
    ...(spec.envelope ? { envelopeTexts: spec.envelope } : {}),
  };
}

function _getTopHeaderSpecs(input: Readonly<Input>): SlotSpec[] {
  return [
    {
      path: ["evidenceLabel"],
      text: input.evidenceLabel,
      x: 48,
      y: 40,
      width: 864,
      size: 14,
      maxLines: 2,
    },
    {
      path: ["crop", "label"],
      text: input.crop.label,
      x: 48,
      y: 85,
      width: 350,
      size: 16,
      maxLines: 3,
    },
    {
      path: ["crop", "unitLabel"],
      text: input.crop.unitLabel,
      x: 445,
      y: 85,
      width: 180,
      size: 14,
      maxLines: 3,
    },
  ];
}

function _getLowerHeaderSpecs(input: Readonly<Input>): SlotSpec[] {
  return [
    {
      path: ["cultivator", "label"],
      text: input.cultivator.label,
      x: 635,
      y: 85,
      width: 277,
      size: 14,
      maxLines: 3,
    },
    {
      path: ["cultivator", "choiceLabel"],
      text: input.cultivator.choiceLabel,
      x: 48,
      y: 151,
      width: 864,
      size: 16,
      maxLines: 2,
    },
    {
      path: ["seasons", "harvestLabel"],
      text: input.seasons.harvestLabel,
      x: 48,
      y: 204,
      width: 864,
      size: 16,
      maxLines: 2,
      envelope: [
        ...new Set([
          input.seasons.harvestLabel,
          input.seasons.storageLabel,
          input.seasons.plantingLabel,
        ]),
      ],
    },
  ];
}

/**
 * Declares base top header, cultivator choice, and seasonal caption slots for
 * `saved-seed-season-return` prior to neighbor and obstacle clearance.
 */
export function getSeedHeaderSlots({
  input,
  theme,
}: Readonly<SeedHeaderSlotOptions>): WrappedTextSlot[] {
  return [..._getTopHeaderSpecs(input), ..._getLowerHeaderSpecs(input)].map(
    (spec) => {
      return _createBaseSlot(theme, spec);
    },
  );
}
