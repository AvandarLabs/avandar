import { prop } from "@avandar/utils";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelLayout,
  getRoomyTypeFromRooms,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PUSHDOWN_SOURCE,
  PUSHDOWN_TRAY,
  PUSHDOWN_USUAL_SIZE,
} from "../pushdownPlaces.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PredicatePushdownBoundary.schema";
import type { PushdownLayout } from "../usePushdownLayout";

/** How rows and their copies are set. */
export type PushdownRowType = {
  fontSize: FitTextSize;
  /** The height of a row, which leaves a gap to the next one. */
  height: number;
  /** The left edge of the words of a row that does not fit, if it has any. */
  noteLeft: number | undefined;
  /** A copy: its width, and its columns from its own left edge. */
  copy: {
    width: number;
    height: number;
    key: { x: number; width: number };
    value: { x: number; width: number };
  };
};

/** How wide a label is painted, and the room it is measured in. */
type LabelWidths = { painted: number; room: number };

/** The largest letters a row has room for, as a share of it. */
const LARGEST = 0.42;
const ROW_GAP = 4;
/** What a copy leaves free of its row's height, and its least width. */
const COPY = { shrink: 4, least: 156, inset: 12, gap: 20 };
/** The mark of an empty key, and the room to the edge of the tray. */
const LEAST_KEY = 24;
const MOST_WIDTH = PUSHDOWN_TRAY.width - 2 * PUSHDOWN_TRAY.inset;

/** The columns of a copy, as narrow as its keys and values allow. */
function _getCopyColumns({
  key,
  value,
}: Readonly<Record<"key" | "value", LabelWidths>>): Omit<
  PushdownRowType["copy"],
  "height"
> {
  const keyWidth = Math.max(LEAST_KEY, key.painted);
  const free = Math.max(0, MOST_WIDTH - keyWidth - value.painted);
  const inset = Math.min(COPY.inset, free / 3);
  const gap = Math.min(COPY.gap, free / 3);
  const valueX = inset + keyWidth + gap;
  return {
    width: Math.max(COPY.least, valueX + value.painted + inset),
    key: { x: inset, width: keyWidth },
    value: { x: valueX, width: value.room },
  };
}

/** The words of a row that does not fit, if there is room beside its value. */
export const STOPPED_NOTE = "Does not match";
const NOTE_GAP = 12;
const NOTE_RIGHT = PUSHDOWN_SOURCE.value.x + PUSHDOWN_SOURCE.value.width;

/** How wide a label is painted, and the room it is measured in. */
function _getWidths({
  room: { text, width },
  role,
  fontSize,
}: Readonly<{
  room: { text: string; width: number };
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
}>): LabelWidths {
  const layout = getRoomyLabelLayout({
    ...{ text, width, role, fontSize, maxLines: 1 },
  });
  if (!layout) {
    return { painted: width, room: width };
  }
  const painted = getPaintedWidthFromLayout(layout);
  return { painted, room: Math.min(width, Math.max(painted, layout.width)) };
}

/** The widest of several labels in both ways. */
function _getWidest({
  labels,
  ...type
}: Readonly<{
  labels: ReadonlyArray<{ text: string; width: number }>;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
}>): LabelWidths {
  const widths = labels.map((room) => {
    return _getWidths({ room, ...type });
  });
  return {
    painted: Math.max(...widths.map(prop("painted"))),
    room: Math.max(...widths.map(prop("room"))),
  };
}

/** One type size for keys and values, at the source and in the copies. */
export function usePushdownRowType({
  input: { rows },
  layout: { pitch },
}: Readonly<{ input: Input; layout: PushdownLayout }>): PushdownRowType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("md");
  const { key, value } = PUSHDOWN_SOURCE;
  // Marks for whitespace are no wider than the widest letter.
  const keys = rows.map(({ id }) => {
    return { width: key.width, text: id.replace(/\s/gu, "W") || "W" };
  });
  const values = rows.map((row) => {
    return { width: value.width, text: String(row.value) };
  });
  const { fontSize } = getRoomyTypeFromRooms({
    ...{ role, themeSize: Math.min(themeSize, pitch * LARGEST) },
    usualSize: PUSHDOWN_USUAL_SIZE,
    rooms: [...keys, ...values].map((room) => {
      return { ...room, maxLines: 1, y: 0, bottom: pitch };
    }),
  });
  const widestValue = _getWidest({ labels: values, role, fontSize });
  const columns = _getCopyColumns({
    key: _getWidest({ labels: keys, role, fontSize }),
    value: widestValue,
  });
  const height = pitch - ROW_GAP;
  const note = _getWidths({
    ...{ role, fontSize: PUSHDOWN_USUAL_SIZE },
    room: { text: STOPPED_NOTE, width: value.width },
  });
  const noteLeft = NOTE_RIGHT - note.painted;
  const isNoted = noteLeft - value.x >= widestValue.painted + NOTE_GAP;
  return {
    ...{ fontSize, height, noteLeft: isNoted ? noteLeft : undefined },
    copy: { ...columns, height: height - COPY.shrink },
  };
}
