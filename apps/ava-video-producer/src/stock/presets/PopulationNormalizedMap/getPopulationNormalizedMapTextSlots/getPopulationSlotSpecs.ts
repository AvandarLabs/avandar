import { getPopulationRateFromCounts } from "../getPopulationRateFromCounts";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PopulationNormalizedMap.schema";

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
  hasShapeNeighbor: boolean;
  isVisibleAtFrame: (frame: number) => boolean;
};

type SpecExtra = Readonly<{
  envelopeTexts?: readonly string[];
  hasShapeNeighbor: boolean;
  isVisibleAtFrame?: (frame: number) => boolean;
}>;

const ALWAYS_VISIBLE = (): boolean => {
  return true;
};

const NORMALIZED_VISIBLE = (frame: number): boolean => {
  return frame >= 72;
};

function _spec(
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, FitTextSize, number],
  options: SpecExtra,
): PopulationSlotSpec {
  const [x, y, width, fontSize, maxLines] = geometry;
  return {
    slotId,
    fieldPath,
    text,
    envelopeTexts: options.envelopeTexts,
    x,
    y,
    width,
    fontSize,
    maxLines,
    hasShapeNeighbor: options.hasShapeNeighbor,
    isVisibleAtFrame: options.isVisibleAtFrame ?? ALWAYS_VISIBLE,
  };
}

function _getLegendSpecs(input: Readonly<Input>): PopulationSlotSpec[] {
  const { copy, colorDomains } = input;
  return [
    _spec(
      "copy.context",
      ["copy", "context"],
      copy.context,
      [40, 36, 880, 18, 2],
      {
        hasShapeNeighbor: false,
      },
    ),
    _spec(
      "copy.legend",
      ["copy", "countLegend"],
      copy.countLegend,
      [40, 82, 880, 14, 1],
      {
        envelopeTexts: [copy.normalizedLegend],
        hasShapeNeighbor: false,
      },
    ),
    _spec(
      "colorDomains.range",
      ["colorDomains", "countMaximum"],
      `0 – ${colorDomains.countMaximum}`,
      [300, 112, 620, 12, 1],
      {
        envelopeTexts: [`0 – ${colorDomains.normalizedMaximum}`],
        hasShapeNeighbor: true,
      },
    ),
    _spec(
      "copy.records",
      ["copy", "records"],
      copy.records,
      [40, 500, 580, 12, 1],
      {
        hasShapeNeighbor: true,
      },
    ),
    _spec(
      "copy.population",
      ["copy", "population"],
      copy.population,
      [40, 539, 580, 12, 1],
      {
        hasShapeNeighbor: true,
      },
    ),
    _spec("copy.per", ["copy", "per"], copy.per, [660, 510, 290, 12, 3], {
      hasShapeNeighbor: false,
    }),
    _spec(
      "periodLabel",
      ["periodLabel"],
      input.periodLabel,
      [40, 578, 600, 12, 1],
      {
        hasShapeNeighbor: false,
      },
    ),
    _spec(
      "rateBase",
      ["rateBase"],
      String(input.rateBase),
      [660, 578, 250, 14, 1],
      {
        hasShapeNeighbor: false,
      },
    ),
    _spec(
      "rateBase.normalized",
      ["rateBase"],
      String(input.rateBase),
      [40, 140, 200, 12, 1],
      {
        hasShapeNeighbor: true,
        isVisibleAtFrame: NORMALIZED_VISIBLE,
      },
    ),
  ];
}

function _getZoneSpecs(input: Readonly<Input>): PopulationSlotSpec[] {
  return input.zones.flatMap((zone, index) => {
    const y = 170 + index * 80;
    const rate = getPopulationRateFromCounts({
      ...zone,
      rateBase: input.rateBase,
    });
    return [
      _spec(
        `zones.${index}.label`,
        ["zones", index, "label"],
        zone.label,
        [600, y, 340, 12, 1],
        {
          hasShapeNeighbor: true,
        },
      ),
      _spec(
        `zones.${index}.records`,
        ["zones", index, "records"],
        String(zone.records),
        [655, y + 37, 90, 14, 1],
        {
          hasShapeNeighbor: true,
          isVisibleAtFrame: (frame) => {
            return frame > 36 && (input.keepFractionsVisible || frame < 108);
          },
        },
      ),
      _spec(
        `zones.${index}.population`,
        ["zones", index, "population"],
        String(zone.population),
        [655, y + 60, 90, 14, 1],
        {
          hasShapeNeighbor: true,
          isVisibleAtFrame: (frame) => {
            return frame > 36;
          },
        },
      ),
      _spec(
        `zones.${index}.value`,
        ["zones", index, "records"],
        String(zone.records),
        [750, y + 42, 185, 14, 2],
        { envelopeTexts: [String(rate)], hasShapeNeighbor: true },
      ),
    ];
  });
}

/** Returns every authored legend and zone slot descriptor for the map. */
export function getPopulationSlotSpecs(
  input: Readonly<Input>,
): PopulationSlotSpec[] {
  return [..._getLegendSpecs(input), ..._getZoneSpecs(input)];
}
