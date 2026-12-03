import { getPopulationRateFromCounts } from "../getPopulationRateFromCounts";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PopulationNormalizedMap.schema";
import type { PopulationMotionKind } from "../PopulationNormalizedMapTextGeometry";

/** Authored geometry and visibility descriptor for one map text slot. */
export type PopulationSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  envelopeTexts?: readonly string[];
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  ownMotions: readonly PopulationMotionKind[];
  isVisibleAtFrame: (frame: number) => boolean;
};

type SpecExtra = Readonly<{
  envelopeTexts?: readonly string[];
  ownMotions?: readonly PopulationMotionKind[];
  isVisibleAtFrame?: (frame: number) => boolean;
}>;

const NO_MOTIONS: readonly PopulationMotionKind[] = [];
const REVEAL_MOTIONS: readonly PopulationMotionKind[] = ["reveal"];

function _isAlwaysVisible(): boolean {
  return true;
}

function _isNormalizedVisible(frame: number): boolean {
  return frame >= 72;
}

function _createSpec(
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, FitTextSize, number],
  extra: SpecExtra = {},
): PopulationSlotSpec {
  const [x, y, width, fontSize, maxLines] = geometry;
  return {
    slotId,
    fieldPath,
    text,
    envelopeTexts: extra.envelopeTexts,
    x,
    y,
    width,
    fontSize,
    maxLines,
    ownMotions: extra.ownMotions ?? NO_MOTIONS,
    isVisibleAtFrame: extra.isVisibleAtFrame ?? _isAlwaysVisible,
  };
}

function _getHeaderLegendSpecs(input: Readonly<Input>): PopulationSlotSpec[] {
  const { copy, colorDomains } = input;
  return [
    _createSpec(
      "copy.context",
      ["copy", "context"],
      copy.context,
      [40, 36, 880, 18, 2],
    ),
    _createSpec(
      "copy.legend",
      ["copy", "countLegend"],
      copy.countLegend,
      [40, 82, 880, 14, 1],
      { envelopeTexts: [copy.normalizedLegend] },
    ),
    _createSpec(
      "colorDomains.range",
      ["colorDomains", "countMaximum"],
      `0 – ${colorDomains.countMaximum}`,
      [300, 112, 620, 12, 1],
      { envelopeTexts: [`0 – ${colorDomains.normalizedMaximum}`] },
    ),
  ];
}

function _getFooterLegendSpecs(input: Readonly<Input>): PopulationSlotSpec[] {
  const { copy } = input;
  return [
    _createSpec(
      "copy.records",
      ["copy", "records"],
      copy.records,
      [40, 500, 580, 12, 1],
    ),
    _createSpec(
      "copy.population",
      ["copy", "population"],
      copy.population,
      [40, 539, 580, 12, 1],
    ),
    _createSpec("copy.per", ["copy", "per"], copy.per, [660, 510, 290, 12, 3]),
    _createSpec(
      "periodLabel",
      ["periodLabel"],
      input.periodLabel,
      [40, 578, 600, 12, 1],
    ),
    _createSpec(
      "rateBase",
      ["rateBase"],
      String(input.rateBase),
      [660, 578, 250, 14, 1],
    ),
    _createSpec(
      "rateBase.normalized",
      ["rateBase"],
      String(input.rateBase),
      [40, 140, 200, 12, 1],
      { isVisibleAtFrame: _isNormalizedVisible },
    ),
  ];
}

function _createZoneFractionSpecs(
  input: Readonly<Input>,
  zone: Readonly<Input["zones"][number]>,
  index: number,
  y: number,
): PopulationSlotSpec[] {
  return [
    _createSpec(
      `zones.${index}.records`,
      ["zones", index, "records"],
      String(zone.records),
      [655, y + 37, 90, 14, 1],
      {
        ownMotions: REVEAL_MOTIONS,
        isVisibleAtFrame: (frame) => {
          return frame > 36 && (input.keepFractionsVisible || frame < 108);
        },
      },
    ),
    _createSpec(
      `zones.${index}.population`,
      ["zones", index, "population"],
      String(zone.population),
      [655, y + 60, 90, 14, 1],
      {
        ownMotions: REVEAL_MOTIONS,
        isVisibleAtFrame: (frame) => {
          return frame > 36;
        },
      },
    ),
  ];
}

function _createZoneRowSpecs(
  input: Readonly<Input>,
  zone: Readonly<Input["zones"][number]>,
  index: number,
): PopulationSlotSpec[] {
  const y = 170 + index * 80;
  const rate = getPopulationRateFromCounts({
    ...zone,
    rateBase: input.rateBase,
  });
  return [
    _createSpec(`zones.${index}.label`, ["zones", index, "label"], zone.label, [
      600,
      y,
      340,
      12,
      1,
    ]),
    ..._createZoneFractionSpecs(input, zone, index, y),
    _createSpec(
      `zones.${index}.value`,
      ["zones", index, "records"],
      String(zone.records),
      [750, y + 42, 185, 14, 2],
      { envelopeTexts: [String(rate)] },
    ),
  ];
}

/** Returns every authored legend and zone slot descriptor for the map. */
export function getPopulationSlotSpecs(
  input: Readonly<Input>,
): PopulationSlotSpec[] {
  const zoneSpecs = input.zones.flatMap((zone, index) => {
    return _createZoneRowSpecs(input, zone, index);
  });
  return [
    ..._getHeaderLegendSpecs(input),
    ..._getFooterLegendSpecs(input),
    ...zoneSpecs,
  ];
}
