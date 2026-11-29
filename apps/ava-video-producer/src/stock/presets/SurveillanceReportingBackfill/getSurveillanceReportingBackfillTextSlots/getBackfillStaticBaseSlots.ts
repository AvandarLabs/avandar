import { propEq } from "@avandar/utils";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { SURVEILLANCE_BACKFILL_ITEM } from "../SurveillanceReportingBackfillTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SurveillanceReportingBackfill.schema";

type StaticSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
};

function _createSpec(
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  layout: readonly [number, number, number, FitTextSize, number],
): StaticSlotSpec {
  const [x, y, width, fontSize, maxLines] = layout;
  return { slotId, fieldPath, text, x, y, width, fontSize, maxLines };
}

function _createTopHeaderSpecs(input: Readonly<Input>): StaticSlotSpec[] {
  const { copy, snapshots } = input;
  return [
    _createSpec(
      "copy.context",
      ["copy", "context"],
      copy.context,
      [60, 30, 840, 16, 2],
    ),
    _createSpec(
      "copy.earlier",
      ["copy", "earlier"],
      copy.earlier,
      [60, 68, 400, 14, 3],
    ),
    _createSpec(
      "copy.revised",
      ["copy", "revised"],
      copy.revised,
      [500, 68, 400, 14, 3],
    ),
    _createSpec(
      "snapshots.0.label",
      ["snapshots", 0, "label"],
      snapshots[0].label,
      [60, 127, 400, 14, 3],
    ),
    _createSpec(
      "snapshots.1.label",
      ["snapshots", 1, "label"],
      snapshots[1].label,
      [500, 127, 400, 14, 3],
    ),
  ];
}

function _createLowerHeaderSpecs(input: Readonly<Input>): StaticSlotSpec[] {
  const earlier = input.records.filter(propEq("firstSnapshot", 0)).length;
  const { copy } = input;
  return [
    _createSpec(
      "totals.earlier",
      ["records"],
      String(earlier),
      [60, 190, 100, 18, 1],
    ),
    _createSpec(
      "totals.revised",
      ["records"],
      String(input.records.length),
      [500, 190, 100, 18, 1],
    ),
    _createSpec(
      "copy.newReports",
      ["copy", "newReports"],
      copy.newReports,
      [60, 225, 560, 12, 2],
    ),
    _createSpec(
      "copy.axis",
      ["copy", "axis"],
      copy.axis,
      [60, 575, 560, 12, 2],
    ),
    _createSpec(
      "copy.unit",
      ["copy", "unit"],
      copy.unit,
      [670, 548, 230, 12, 4],
    ),
  ];
}

function _createRecordAndBinSpecs(input: Readonly<Input>): StaticSlotSpec[] {
  const recordSpecs = input.records.flatMap((record, index) => {
    const y = 190 + index * 28;
    return [
      _createSpec(
        `records.${index}.key`,
        ["records", index, "id"],
        String(index + 1),
        [600, y, 24, 12, 1],
      ),
      _createSpec(
        `records.${index}.label`,
        ["records", index, "label"],
        record.label,
        [630, y, 280, 12, 1],
      ),
    ];
  });
  const binWidth = 480 / input.eventBins.length;
  const binSpecs = input.eventBins.map((bin, index) => {
    return _createSpec(
      `eventBins.${index}.label`,
      ["eventBins", index, "label"],
      bin.label,
      [68 + index * binWidth, 505, binWidth - 10, 12, 4],
    );
  });
  return [...recordSpecs, ...binSpecs];
}

/**
 * Declares base header, snapshot, total, record-legend, and event-bin slots
 * for `surveillance-reporting-backfill` before peer and obstacle clearance.
 */
export function getBackfillStaticBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const specs = [
    ..._createTopHeaderSpecs(input),
    ..._createLowerHeaderSpecs(input),
    ..._createRecordAndBinSpecs(input),
  ];
  return specs.map((spec) => {
    return {
      ...getStockLabelSlot(
        theme,
        SURVEILLANCE_BACKFILL_ITEM,
        spec.fieldPath,
        spec.text,
        spec.x,
        spec.y,
        spec.width,
        spec.fontSize,
        spec.maxLines,
      ),
      slotId: spec.slotId,
    };
  });
}
