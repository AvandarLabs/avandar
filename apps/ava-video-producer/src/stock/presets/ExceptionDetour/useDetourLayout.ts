import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDetourPath, JUNCTION, type DetourPath } from "./detourPath";
import {
  CARD,
  DOCKING_REACH,
  CASE_RADIUS,
  MAX_LINE,
  REFERENCE,
} from "./detourStage.constants";
import { useSizedLabel, type SizedLabel } from "./useSizedLabel";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./ExceptionDetour.schema";

/** A measured label and where its first baseline is painted. */
export type PlacedLabel = SizedLabel & { x: number; y: number };

/** Every measured label and the places that depend on them. */
export type DetourLayout = {
  rule: PlacedLabel;
  /** The case's name at the gate. It is centered on the case where it can. */
  gateTag: PlacedLabel & { bottom: number; top: number };
  /** The case's name beside the exception's card. */
  cardTag: PlacedLabel;
  exceptionName: PlacedLabel;
  condition: PlacedLabel;
  card: { x: number; y: number; width: number; height: number };
  path: DetourPath;
  /** -1 for a detour above the usual route, 1 for one below it. */
  side: -1 | 1;
  lineWidth: number;
};

/** The rule at the top of the stage. */
const RULE = {
  x: 480,
  y: 50,
  width: 840,
  bottom: 100,
  fontSize: 24,
  maxLines: 3,
  anchor: "middle",
} as const;
const BOTTOM = 566;
const LEFT = 32;
const RIGHT = 928;
/** Between the letters of one label and whatever stands next to them. */
const GAP = 6;
/** Between the case and the tag its leader runs to. */
const LEADER_REACH = 20;
/** The lowest card that still holds an outcome on 4 lines. */
const LEAST_CARD_HEIGHT = 92;
/** The column of the case's name beside the card, clear of the branch. */
const CARD_TAG = { left: 560, width: RIGHT - 560 };
/** The column of the exception's name and condition, left of the switch. */
const CALLOUT_WIDTH = 250;
/** From the last baseline of the exception's name to the condition. */
const CALLOUT_STEP = 24;
/** The least gap between the letters of both. */
const CALLOUT_GAP = 6;
/** Joined emoji are measured far wider than letters and take up to 5 lines. */
const LABEL = { fontSize: 18, maxLines: 6, anchor: "middle" } as const;
const DETAIL = { fontSize: 16, maxLines: 4 } as const;
/** The room of labels whose own place is found once they are measured. */
const LOOSE_TOP = 135;

type MeasuredLabels = {
  rule: SizedLabel;
  gate: SizedLabel;
  cardTag: SizedLabel;
  name: SizedLabel;
  condition: SizedLabel;
};

/** Names an authored field for the text checks. */
function _getFit({
  field,
  slotId = field.join("."),
}: Readonly<{ field: readonly string[]; slotId?: string }>): TextFitHint {
  return { item: "exception-detour", slotId, fieldPath: field };
}

/** From the name's first baseline to that of the condition under it. */
function _getCalloutStep({
  name,
  condition,
}: Readonly<Pick<MeasuredLabels, "name" | "condition">>): number {
  const drop = Math.max(CALLOUT_STEP, condition.ascent + CALLOUT_GAP);
  return name.height - name.ascent + drop;
}

/** Measures the exception's name and condition, which share a column. */
function useCalloutLabels({
  pathLabels,
  exception,
}: Readonly<Input>): Pick<MeasuredLabels, "name" | "condition"> {
  const column = {
    ...DETAIL,
    x: JUNCTION.x - 20,
    width: CALLOUT_WIDTH,
    anchor: "end",
  } as const;
  const name = useSizedLabel({
    ...column,
    text: pathLabels.exception,
    y: LOOSE_TOP,
    bottom: LOOSE_TOP + 47,
    fit: _getFit({ field: ["pathLabels", "exception"] }),
  });
  const condition = useSizedLabel({
    ...column,
    text: exception.condition,
    y: LOOSE_TOP + name.height - name.ascent + CALLOUT_STEP,
    bottom: LOOSE_TOP + 150,
    fit: _getFit({ field: ["exception", "condition"] }),
  });
  return { name, condition };
}

/** Measures every label that the places of others depend on. */
function useMeasuredLabels(input: Readonly<Input>): MeasuredLabels {
  const { rule, caseLabel } = input;
  return {
    rule: useSizedLabel({
      ...RULE,
      text: rule.label,
      fit: _getFit({ field: ["rule", "label"] }),
    }),
    gate: useSizedLabel({
      ...LABEL,
      text: caseLabel,
      x: 240,
      y: 200,
      width: 300,
      bottom: 270,
      fit: _getFit({ field: ["caseLabel"] }),
    }),
    cardTag: useSizedLabel({
      ...LABEL,
      text: caseLabel,
      x: CARD_TAG.left + CARD_TAG.width / 2,
      y: 500,
      width: CARD_TAG.width,
      bottom: 530,
      fit: _getFit({ field: ["caseLabel"], slotId: "caseLabel.destination" }),
    }),
    ...useCalloutLabels(input),
  };
}

/** Moves a label's middle as little as it takes to stay in a column. */
export function getCenterInColumn({
  center,
  width,
  left,
  right,
}: Readonly<{
  center: number;
  width: number;
  left: number;
  right: number;
}>): number {
  return Math.max(left + width / 2, Math.min(right - width / 2, center));
}

/**
 * The card and the case's name under it. Above the usual route there is only
 * so much room for both, so a long name moves the card up, and only a card
 * that then reaches the rule gets lower.
 */
function _getCardAndTag({
  side,
  rule,
  tag,
  lineWidth,
}: Readonly<{
  side: -1 | 1;
  rule: PlacedLabel;
  tag: SizedLabel;
  lineWidth: number;
}>): Pick<DetourLayout, "card" | "cardTag"> {
  const usualY = side * 120 + JUNCTION.y - CARD.height / 2;
  const routeEdge = JUNCTION.y - Math.max(lineWidth / 2, REFERENCE.r) - GAP / 2;
  const lowest = (side < 0 ? routeEdge : BOTTOM) - tag.height - GAP;
  const ruleEdge = rule.y - rule.ascent + rule.height + GAP;
  const y = Math.max(Math.min(usualY, lowest - CARD.height), ruleEdge);
  const height = Math.max(LEAST_CARD_HEIGHT, Math.min(CARD.height, lowest - y));
  return {
    card: { x: CARD.x, y, width: CARD.width, height },
    cardTag: {
      ...tag,
      x: getCenterInColumn({
        center: CARD.x + CARD.width / 2,
        width: tag.width,
        left: CARD_TAG.left,
        right: RIGHT,
      }),
      y: y + height + GAP + tag.ascent,
    },
  };
}

/** The exception's name and condition, stacked beside the switch. */
function _getCallout({
  side,
  name,
  condition,
  lineWidth,
}: Readonly<{
  side: -1 | 1;
  name: SizedLabel;
  condition: SizedLabel;
  lineWidth: number;
}>): Pick<DetourLayout, "exceptionName" | "condition"> {
  const x = JUNCTION.x - lineWidth / 2 - 8;
  const step = _getCalloutStep({ name, condition });
  const height = name.ascent + step - condition.ascent + condition.height;
  const clearance = CASE_RADIUS + GAP;
  const top = JUNCTION.y + (side < 0 ? -clearance - height : clearance);
  const y = top + name.ascent;
  return {
    exceptionName: { ...name, x, y },
    condition: { ...condition, x, y: y + step },
  };
}

/**
 * Finds the place of everything in the graphic from the measured labels. The
 * exception's side holds its condition and card. The other side holds the
 * usual route's words and the case's name.
 */
export function useDetourLayout(input: Readonly<Input>): DetourLayout {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const labels = useMeasuredLabels(input);
  const lineWidth = Math.min(MAX_LINE, scales.stroke(stroke.emphasis));
  const side = input.detourSide === "above" ? -1 : 1;
  const rule = { ...labels.rule, x: RULE.x, y: RULE.y };
  const { card, cardTag } = _getCardAndTag({
    side,
    rule,
    tag: labels.cardTag,
    lineWidth,
  });
  const tagTop =
    side < 0
      ? JUNCTION.y + LEADER_REACH
      : JUNCTION.y - LEADER_REACH - labels.gate.height;
  return {
    rule,
    card,
    cardTag,
    gateTag: {
      ...labels.gate,
      x: LEFT,
      y: tagTop + labels.gate.ascent,
      top: tagTop,
      bottom: tagTop + labels.gate.height,
    },
    ..._getCallout({
      side,
      name: labels.name,
      condition: labels.condition,
      lineWidth,
    }),
    path: getDetourPath({
      x: card.x - DOCKING_REACH,
      y: card.y + card.height / 2,
    }),
    side,
    lineWidth,
  };
}
