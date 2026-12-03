import { propEq } from "@avandar/utils";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { missingMessage } from "../WideTableToObservations.controls";
import {
  WIDE_TABLE_ITEM,
  type WideStripPose,
  type WideTableFramePose,
} from "../WideTableToObservationsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../WideTableToObservations.schema";
import type { WideTableStaticSpec } from "./getWideTableStaticSpecs";

/** Shared theme and timeline state for wide-table text slot builders. */
export type WideTableBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly WideTableFramePose[];
};

/** Pre-measured label entry inside one moving measurement strip. */
export type WideStripLabelEntry = {
  kind: "guide" | "subject" | "value" | "measure" | "unit";
  slot: WrappedTextSlot;
  lineBounds: readonly StockSlotLineBox[];
  isInsideCard: boolean;
  isVisible: (strip: Readonly<WideStripPose>) => boolean;
  getLiveOrigin: (strip: Readonly<WideStripPose>) => { x: number; y: number };
};

/** Pre-measured stationary caption, heading, ledger, or source-guide entry. */
export type WideTableStaticEntry = {
  spec: WideTableStaticSpec;
  slot: WrappedTextSlot;
  lineBounds: readonly StockSlotLineBox[];
};

/** Pre-measured moving strip guide entry paired with its strip index. */
export type WideStripGuideEntry = {
  sourceIndex: number;
  entry: WideStripLabelEntry;
};

/** Pre-measured strip label entries grouped by source strip index. */
export type WideStripEntryGroup = {
  sourceIndex: number;
  entries: readonly WideStripLabelEntry[];
};

type StripMeta = {
  subjectIndex: number;
  measureIndex: number;
  startX: number;
  startY: number;
  prefix: string;
};

type EntryBuildOptions = {
  kind: WideStripLabelEntry["kind"];
  slot: WrappedTextSlot;
  isInsideCard: boolean;
  isVisible: WideStripLabelEntry["isVisible"];
  getLiveOrigin: WideStripLabelEntry["getLiveOrigin"];
};

function _mixValue(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _getStripValueText(
  input: Readonly<Input>,
  subjectIndex: number,
  measureIndex: number,
): string {
  const measureId = input.measures[measureIndex].id;
  const measurement = input.subjects[subjectIndex].values.find(
    propEq("measureId", measureId),
  );
  if (!measurement) {
    throw new Error(`Missing subject measurement: ${measureId}`);
  }
  return measurement.value === null
    ? missingMessage.message
    : String(measurement.value);
}

function _createEntry(
  options: Readonly<EntryBuildOptions>,
): WideStripLabelEntry {
  return {
    ...options,
    lineBounds: getStockSlotLineBounds(options.slot),
  };
}

function _createGuideEntry(
  context: Readonly<WideTableBuildContext>,
  meta: Readonly<StripMeta>,
): WideStripLabelEntry[] {
  if (!context.input.showSourceGuides) {
    return [];
  }
  return [
    _createEntry({
      kind: "guide",
      slot: {
        ...getStockLabelSlot(
          context.theme,
          WIDE_TABLE_ITEM,
          [],
          `${meta.subjectIndex + 1}/${meta.measureIndex + 1}`,
          meta.startX - 30,
          meta.startY,
          28,
          12,
          1,
        ),
        slotId: `${meta.prefix}.guide`,
      },
      isInsideCard: false,
      isVisible: (strip) => {
        return strip.visible;
      },
      getLiveOrigin: (strip) => {
        return { x: strip.x - 30, y: strip.y };
      },
    }),
  ];
}

function _createSubjectEntry(
  context: Readonly<WideTableBuildContext>,
  meta: Readonly<StripMeta>,
): WideStripLabelEntry {
  return _createEntry({
    kind: "subject",
    slot: {
      ...getStockLabelSlot(
        context.theme,
        WIDE_TABLE_ITEM,
        ["subjects", meta.subjectIndex, "label"],
        context.input.subjects[meta.subjectIndex].label,
        meta.startX + 10,
        meta.startY,
        150,
        12,
        4,
      ),
      slotId: `${meta.prefix}.subject`,
    },
    isInsideCard: true,
    isVisible: (strip) => {
      return strip.visible;
    },
    getLiveOrigin: (strip) => {
      return { x: strip.x + 10, y: strip.y };
    },
  });
}

function _createValueEntry(
  context: Readonly<WideTableBuildContext>,
  meta: Readonly<StripMeta>,
): WideStripLabelEntry {
  return _createEntry({
    kind: "value",
    slot: {
      ...getStockLabelSlot(
        context.theme,
        WIDE_TABLE_ITEM,
        ["subjects", meta.subjectIndex, "values", meta.measureIndex, "value"],
        _getStripValueText(context.input, meta.subjectIndex, meta.measureIndex),
        meta.startX + 174,
        meta.startY,
        70,
        12,
        4,
      ),
      slotId: `${meta.prefix}.value`,
    },
    isInsideCard: true,
    isVisible: (strip) => {
      return strip.visible;
    },
    getLiveOrigin: (strip) => {
      return { x: strip.x + _mixValue(strip.progress, 174, 440), y: strip.y };
    },
  });
}

function _createMeasureEntry(
  context: Readonly<WideTableBuildContext>,
  meta: Readonly<StripMeta>,
): WideStripLabelEntry {
  return _createEntry({
    kind: "measure",
    slot: {
      ...getStockLabelSlot(
        context.theme,
        WIDE_TABLE_ITEM,
        ["measures", meta.measureIndex, "label"],
        context.input.measures[meta.measureIndex].label,
        270,
        meta.startY,
        200,
        12,
        3,
      ),
      slotId: `${meta.prefix}.measure`,
    },
    isInsideCard: true,
    isVisible: (strip) => {
      return strip.measureLabelsVisible;
    },
    getLiveOrigin: (strip) => {
      return { x: strip.x + _mixValue(strip.progress, 10, 218), y: strip.y };
    },
  });
}

function _createUnitEntry(
  context: Readonly<WideTableBuildContext>,
  meta: Readonly<StripMeta>,
): WideStripLabelEntry {
  return _createEntry({
    kind: "unit",
    slot: {
      ...getStockLabelSlot(
        context.theme,
        WIDE_TABLE_ITEM,
        ["measures", meta.measureIndex, "unit"],
        context.input.measures[meta.measureIndex].unit,
        702,
        meta.startY,
        186,
        12,
        2,
      ),
      slotId: `${meta.prefix}.unit`,
    },
    isInsideCard: true,
    isVisible: (strip) => {
      return strip.measureLabelsVisible;
    },
    getLiveOrigin: (strip) => {
      return { x: strip.x + _mixValue(strip.progress, 10, 650), y: strip.y };
    },
  });
}

/** Builds pre-measured label entries for one measurement strip cell. */
export function getWideTableStripEntries(
  context: Readonly<WideTableBuildContext>,
  subjectIndex: number,
  measureIndex: number,
): WideStripLabelEntry[] {
  const meta: StripMeta = {
    subjectIndex,
    measureIndex,
    startX: 350 + measureIndex * 280,
    startY: 210 + subjectIndex * 112,
    prefix: `strips.${subjectIndex}.${measureIndex}`,
  };
  return [
    ..._createGuideEntry(context, meta),
    _createSubjectEntry(context, meta),
    _createValueEntry(context, meta),
    _createMeasureEntry(context, meta),
    _createUnitEntry(context, meta),
  ];
}
