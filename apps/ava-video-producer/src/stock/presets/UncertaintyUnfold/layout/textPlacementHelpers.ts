import {
  getBaselineFromTop,
  getStackHeight,
  getTextHeight,
  SAFE_LINE_HEIGHT,
} from "./textMeasureHelpers";
import {
  AXIS_END_GAP,
  HEADER,
  LABEL_REACH,
  MARKER_RADIUS,
  ROLES_GAP,
  ROW_GAP,
  RULER,
  SIDES,
} from "./uncertaintyLayout.constants";
import type { AnchorLabel } from "./getAnchorLabels";
import type { VerticalPlan } from "./getVerticalPlan";
import type { MeasuredCopy } from "./measureCopy";
import type { MeasuredText, PlacedText } from "./TextBlock.types";

/** One value under its tick, with the leader that joins them if any. */
export type PlacedAnchorLabel = {
  kind: AnchorLabel["kind"];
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
  const { x, anchor, row, value, roles, kind, tickX } = label;
  const top = rowTops[row];
  const rolesTop = top + getTextHeight({ text: value, lineHeight }) + ROLES_GAP;
  const place = { x, anchor, lineHeight };
  return {
    kind,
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

/**
 * Stacks the reference's name and value on top of its blade, both centered on
 * it. A name too wide for that moves aside only as far as the canvas asks.
 */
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
      x: Math.min(SIDES.right - half, Math.max(SIDES.left + half, x)),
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

/**
 * Places one end number of the ruler: beside it on its line or, where the
 * margin is too narrow, under the end on the unit's line.
 */
export function placeAxisEnd({
  text,
  end,
  isBesideRuler,
  plan: { rulerY, paragraphTops, lineHeight },
}: Readonly<{
  text: MeasuredText | undefined;
  end: "left" | "right";
  isBesideRuler: boolean;
  plan: VerticalPlan;
}>): PlacedText | undefined {
  if (!text) {
    return undefined;
  }
  if (!isBesideRuler) {
    return placeTextAtTop({
      text,
      x: RULER[end],
      anchor: "middle",
      lineHeight,
      top: paragraphTops[0],
    });
  }
  const height = getTextHeight({ text, lineHeight: SAFE_LINE_HEIGHT });
  return placeTextAtTop({
    text,
    x: RULER[end] + (end === "left" ? -AXIS_END_GAP : AXIS_END_GAP),
    anchor: end === "left" ? "end" : "start",
    lineHeight: SAFE_LINE_HEIGHT,
    top: rulerY - height / 2,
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
