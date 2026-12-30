import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  BRACE_DROP,
  BRACE_TIP,
  CENTER_X,
  COLUMN_WIDTH,
  LEAST_OPENING,
  MAX_LINE_WIDTH,
  PAIR_GAP,
  PANEL_REACH,
  PANEL_WIDTH,
} from "./conflictLayout.constants";
import { useSizedLabel, type SizedLabel } from "./useSizedLabel";
import type { Input } from "./QualifyApparentConflict.schema";

/** A measured label and its first baseline. */
export type PlacedLabel = SizedLabel & { y: number };

/** One claim and its context, stacked in their panel. */
export type PlacedPair = { claim: PlacedLabel; context: PlacedLabel };

/** Every measured label and the places that depend on them. */
export type ConflictLayout = {
  question: PlacedLabel;
  pairs: readonly PlacedPair[];
  connector: PlacedLabel;
  qualifier: PlacedLabel;
  panel: { top: number; bottom: number };
  /** From the stage's middle to a panel's while the question is open. */
  openingReach: number;
  /** The share of its size that the question mark has room for, at most 1. */
  markScale: number;
  lineWidth: number;
};

type MeasuredPair = { claim: SizedLabel; context: SizedLabel };

/** The least height of a panel, and what it leaves around a pair. */
const PANEL = { height: 150, padding: 20 };
/** Between the brace's tip, the connector and the qualifier. */
const CONNECTOR_GAP = 10;
const QUALIFIER_GAP = 18;
/** Between the question and the panels, as far as there is room. */
const QUESTION_GAP = 28;
/** The highest the question's letters may reach. */
const STAGE = { top: 40, middle: 300 };
/** The most of the stage each label takes. They fit on it together. */
const MAX_HEIGHTS = {
  question: 56,
  claim: 104,
  context: 64,
  connector: 24,
  qualifier: 80,
};
/** Labels are measured here and placed once their heights are known. */
const LOOSE_Y = 200;
/** Half a question mark as a share of its size, and the room beside it. */
const MARK = { reach: 0.32, gap: 8 };
/** The least each panel moves when the two part, so that it is seen. */
const LEAST_TRAVEL = 12;

const WIDE_COLUMN = {
  x: CENTER_X,
  y: LOOSE_Y,
  width: 840,
  anchor: "middle",
} as const;

/** Measures one statement where its panel comes to rest. */
function usePair({
  statement,
  index,
}: Readonly<{
  statement: Input["statements"][number];
  index: number;
}>): MeasuredPair {
  const column = {
    x: CENTER_X + (index === 0 ? -PANEL_REACH : PANEL_REACH),
    y: LOOSE_Y,
    width: COLUMN_WIDTH,
    anchor: "middle",
  } as const;
  return {
    claim: useSizedLabel({
      ...column,
      text: statement.claim,
      fontSize: 20,
      maxLines: 4,
      maxHeight: MAX_HEIGHTS.claim,
      fit: {
        slotId: `statements.${index}.claim`,
        fieldPath: ["statements", index, "claim"],
      },
    }),
    context: useSizedLabel({
      ...column,
      text: statement.context,
      fontSize: 16,
      maxLines: 3,
      maxHeight: MAX_HEIGHTS.context,
      fit: {
        slotId: `statements.${index}.context`,
        fieldPath: ["statements", index, "context"],
      },
    }),
  };
}

function _getPairHeight({ claim, context }: Readonly<MeasuredPair>): number {
  return claim.height + PAIR_GAP + context.height;
}

function _place({
  label,
  top,
}: Readonly<{ label: SizedLabel; top: number }>): PlacedLabel {
  return { ...label, y: top + label.ascent };
}

/** Stacks a pair around the middle of its panel. */
function _placePair({
  pair,
  middle,
  placement,
}: Readonly<{
  pair: MeasuredPair;
  middle: number;
  placement: Input["contextPlacement"];
}>): PlacedPair {
  const top = middle - _getPairHeight(pair) / 2;
  const { claim, context } = pair;
  return placement === "above"
    ? {
        context: _place({ label: context, top }),
        claim: _place({ label: claim, top: top + context.height + PAIR_GAP }),
      }
    : {
        claim: _place({ label: claim, top }),
        context: _place({ label: context, top: top + claim.height + PAIR_GAP }),
      };
}

/** Measures the labels that are not on a panel. */
function useWideLabels({
  openingLabel,
  connectorLabel,
  qualifier,
}: Readonly<Input>): Record<
  "question" | "connector" | "qualifier",
  SizedLabel
> {
  return {
    question: useSizedLabel({
      ...WIDE_COLUMN,
      text: openingLabel,
      fontSize: 20,
      maxLines: 2,
      maxHeight: MAX_HEIGHTS.question,
      fit: { slotId: "openingLabel", fieldPath: ["openingLabel"] },
    }),
    connector: useSizedLabel({
      ...WIDE_COLUMN,
      text: connectorLabel,
      fontSize: 18,
      maxLines: 1,
      maxHeight: MAX_HEIGHTS.connector,
      fit: { slotId: "connectorLabel", fieldPath: ["connectorLabel"] },
    }),
    qualifier: useSizedLabel({
      ...WIDE_COLUMN,
      text: qualifier,
      fontSize: 20,
      maxLines: 3,
      maxHeight: MAX_HEIGHTS.qualifier,
      fit: { slotId: "qualifier.placed", fieldPath: ["qualifier"] },
    }),
  };
}

/**
 * The question mark's size between the panels, which also keeps it under the
 * question. A mark the theme sets larger than that gets smaller, and one that
 * fits does not. A question mark alone has no letter spacing, so only its size
 * counts.
 */
function useMark(): Pick<ConflictLayout, "openingReach" | "markScale"> {
  const { fontSize } = GraphicThemeHooks.useGraphicTokens().text.graphic.mark;
  const widest = PANEL_REACH - LEAST_TRAVEL - PANEL_WIDTH / 2 - MARK.gap;
  const size = Math.min(fontSize, widest / MARK.reach);
  const opening = Math.max(LEAST_OPENING / 2, size * MARK.reach + MARK.gap);
  return {
    openingReach: PANEL_WIDTH / 2 + opening,
    markScale: size / fontSize,
  };
}

/**
 * Finds the place of everything in the graphic from the measured labels. What
 * holds in the end, from the panels down to the qualifier, stands in the
 * middle of the stage from the first frame on, so nothing shifts when the
 * question over it leaves.
 */
export function useConflictLayout(input: Readonly<Input>): ConflictLayout {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const [first, second] = input.statements;
  const pairs = [
    usePair({ statement: first, index: 0 }),
    usePair({ statement: second, index: 1 }),
  ];
  const { question, connector, qualifier } = useWideLabels(input);
  const panelHeight = Math.max(
    PANEL.height,
    ...pairs.map((pair) => {
      return _getPairHeight(pair) + 2 * PANEL.padding;
    }),
  );
  const connectorDrop = BRACE_DROP + BRACE_TIP + CONNECTOR_GAP;
  const qualifierDrop = connectorDrop + connector.height + QUALIFIER_GAP;
  const top =
    STAGE.middle - (panelHeight + qualifierDrop + qualifier.height) / 2;
  const bottom = top + panelHeight;
  return {
    question: _place({
      label: question,
      top: Math.max(STAGE.top, top - QUESTION_GAP - question.height),
    }),
    pairs: pairs.map((pair) => {
      return _placePair({
        pair,
        middle: (top + bottom) / 2,
        placement: input.contextPlacement,
      });
    }),
    connector: _place({ label: connector, top: bottom + connectorDrop }),
    qualifier: _place({ label: qualifier, top: bottom + qualifierDrop }),
    panel: { top, bottom },
    ...useMark(),
    lineWidth: Math.min(MAX_LINE_WIDTH, scales.stroke(stroke.default)),
  };
}
