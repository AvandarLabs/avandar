import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CARD_HEIGHT,
  CENTER_X,
  CONCLUSION_GAP,
  CONNECTIVE_RISE,
  MAX_LINE_WIDTH,
  MAX_RAIL_WIDTH,
  POST_LENGTH,
} from "./argumentLayout.constants";
import { useSizedLabel, type SizedLabel } from "./useSizedLabel";
import type { Input } from "./ArgumentBridge.schema";

/** A measured label and where its letters are painted. */
export type PlacedLabel = SizedLabel & {
  /** The first baseline. */
  y: number;
  top: number;
  bottom: number;
};

/** Every measured label and the heights that depend on them. */
export type ArgumentLayout = {
  heading: PlacedLabel;
  connective: PlacedLabel;
  conclusion: PlacedLabel;
  /** The middle of the rail. */
  railY: number;
  cardTop: number;
  railWidth: number;
  lineWidth: number;
};

/** The highest and lowest the whole group reaches. */
const STAGE = { top: 32, bottom: 568, middle: 300 };
/** Between the cards and the heading's strip under them. */
const HEADING_GAP = 14;
/** The most of the stage each label takes. They fit on it together. */
const MAX_HEIGHTS = { heading: 65, connective: 44, conclusion: 188 };
/** Labels are measured here and placed once their heights are known. */
const LOOSE_Y = 60;

const COLUMN = { x: CENTER_X, y: LOOSE_Y, anchor: "middle" } as const;

function _place({
  label,
  top,
}: Readonly<{ label: SizedLabel; top: number }>): PlacedLabel {
  return {
    ...label,
    y: top + label.ascent,
    top,
    bottom: top + label.height,
  };
}

type MeasuredLabels = Record<
  "heading" | "connective" | "conclusion",
  SizedLabel
>;

/** Measures every label that the places of others depend on. */
function useMeasuredLabels(input: Readonly<Input>): MeasuredLabels {
  return {
    heading: useSizedLabel({
      ...COLUMN,
      text: input.premiseHeading,
      width: 840,
      fontSize: 18,
      maxLines: 3,
      maxHeight: MAX_HEIGHTS.heading,
      fit: { slotId: "premiseHeading", fieldPath: ["premiseHeading"] },
    }),
    connective: useSizedLabel({
      ...COLUMN,
      text: input.connectorText,
      width: 800,
      fontSize: 18,
      maxLines: 2,
      maxHeight: MAX_HEIGHTS.connective,
      fit: { slotId: "connectorText", fieldPath: ["connectorText"] },
    }),
    conclusion: useSizedLabel({
      ...COLUMN,
      text: input.conclusion,
      width: 800,
      fontSize: 24,
      maxLines: 4,
      maxHeight: MAX_HEIGHTS.conclusion,
      fit: { slotId: "conclusion.placed", fieldPath: ["conclusion"] },
    }),
  };
}

/**
 * Finds the place of everything in the argument from the measured labels, so
 * the group stands in the middle of the stage. From the top: the conclusion,
 * the connective, the rail, the cards and, in a strip of its own, their
 * heading. All places are known from the first frame on.
 */
export function useArgumentLayout(input: Readonly<Input>): ArgumentLayout {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { heading, connective, conclusion } = useMeasuredLabels(input);
  const railRise =
    conclusion.height + CONCLUSION_GAP + connective.height + CONNECTIVE_RISE;
  const headingDrop = POST_LENGTH + CARD_HEIGHT + HEADING_GAP;
  const height = railRise + headingDrop + heading.height;
  const top = Math.max(
    STAGE.top,
    Math.min(STAGE.bottom - height, STAGE.middle - height / 2),
  );
  const railY = top + railRise;
  return {
    conclusion: _place({ label: conclusion, top }),
    connective: _place({
      label: connective,
      top: railY - CONNECTIVE_RISE - connective.height,
    }),
    heading: _place({ label: heading, top: railY + headingDrop }),
    railY,
    cardTop: railY + POST_LENGTH,
    railWidth: Math.min(MAX_RAIL_WIDTH, scales.stroke(stroke.heavy)),
    lineWidth: Math.min(MAX_LINE_WIDTH, scales.stroke(stroke.emphasis)),
  };
}
