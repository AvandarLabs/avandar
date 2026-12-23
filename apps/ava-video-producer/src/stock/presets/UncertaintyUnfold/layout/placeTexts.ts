import {
  getBaselineFromTop,
  getStackHeight,
  getTextHeight,
  SAFE_LINE_HEIGHT,
} from "./measureText";
import {
  HEADER,
  LABEL_REACH,
  MARKER_RADIUS,
  ROLES_GAP,
  ROW_GAP,
  RULER,
} from "./uncertaintyLayout.constants";
import type { AnchorLabel } from "./getAnchorLabels";
import type { VerticalPlan } from "./getVerticalPlan";
import type { MeasuredCopy } from "./measureCopy";
import type { MeasuredText, PlacedText } from "./TextBlock.types";

/** One value under its tick, with the leader that joins them if any. */
export type PlacedAnchorLabel = {
  /** Whether this is the estimate's own value, not a bound's. */
  isPoint: boolean;
  value: PlacedText;
  roles: PlacedText | undefined;
  leader: { x: number; top: number; bottom: number } | undefined;
};

/** The reference's texts on top of its blade. */
export type PlacedReference = {
  label: PlacedText;
  value: PlacedText | undefined;
};

/** Space between the estimate marker and its leader. */
const MARKER_GAP = 2;
/** Space between a leader and the value it leads to. */
const LEADER_GAP = 4;

/** Places a text by the top of its ink. */
export function placeTextAtTop({
  text,
  top,
  ...place
}: Readonly<
  Pick<PlacedText, "x" | "anchor" | "lineHeight"> & {
    text: MeasuredText;
    top: number;
  }
>): PlacedText {
  return { ...text, ...place, y: getBaselineFromTop({ text, top }) };
}

/** Places one value of the estimate, and what names or leads to it. */
export function placeAnchorLabel({
  label,
  plan: { rowTops, rulerY, lineHeight },
}: Readonly<{ label: AnchorLabel; plan: VerticalPlan }>): PlacedAnchorLabel {
  const { x, anchor, row, value, roles, field, tickX } = label;
  const top = rowTops[row];
  const rolesTop = top + getTextHeight({ text: value, lineHeight }) + ROLES_GAP;
  const place = { x, anchor, lineHeight };
  return {
    isPoint: field === "point",
    value: placeTextAtTop({ ...place, text: value, top }),
    roles: roles && placeTextAtTop({ ...place, text: roles, top: rolesTop }),
    leader:
      row === 1
        ? {
            x: tickX,
            top: rulerY + MARKER_RADIUS + MARKER_GAP,
            bottom: top - LEADER_GAP,
          }
        : undefined,
  };
}

/** Stacks the reference's name and value on top of its blade. */
export function placeReference({
  copy,
  x,
  plan: { rulerY, lineHeight },
}: Readonly<{
  copy: MeasuredCopy;
  x: number | undefined;
  plan: VerticalPlan;
}>): PlacedReference | undefined {
  const { referenceLabel: label, referenceValue: value } = copy;
  if (!label || x === undefined) {
    return undefined;
  }
  const bottom = rulerY - LABEL_REACH;
  const place = { anchor: "middle", lineHeight } as const;
  const half = label.inkWidth / 2;
  const stack = { texts: [label, value], gap: ROLES_GAP, lineHeight };
  return {
    label: placeTextAtTop({
      ...place,
      text: label,
      x: Math.min(RULER.right - half, Math.max(RULER.left + half, x)),
      top: bottom - getStackHeight(stack),
    }),
    value:
      value &&
      placeTextAtTop({
        ...place,
        text: value,
        x,
        top: bottom - getTextHeight({ text: value, lineHeight }),
      }),
  };
}

/** Places an end number of the ruler beside it, centered on its line. */
export function placeAxisEnd({
  text,
  x,
  rulerY,
}: Readonly<{ text: MeasuredText; x: number; rulerY: number }>): PlacedText {
  const lineHeight = SAFE_LINE_HEIGHT;
  return placeTextAtTop({
    text,
    x,
    anchor: x < RULER.left ? "end" : "start",
    lineHeight,
    top: rulerY - getTextHeight({ text, lineHeight }) / 2,
  });
}

/** Places the context label, whose lines never come down to the title. */
export function placeContext({
  copy: { context, title },
  lineHeight,
}: Readonly<{ copy: MeasuredCopy; lineHeight: number }>): PlacedText {
  const top = HEADER.contextY - context.fontSize;
  const bottom = HEADER.titleY - title.fontSize - ROW_GAP;
  const spare =
    bottom -
    top -
    getTextHeight({ text: { ...context, numLines: 1 }, lineHeight });
  const numGaps = Math.max(1, context.numLines - 1);
  return {
    ...context,
    x: RULER.left,
    y: HEADER.contextY,
    anchor: "start",
    lineHeight: Math.min(lineHeight, spare / (numGaps * context.fontSize)),
  };
}
