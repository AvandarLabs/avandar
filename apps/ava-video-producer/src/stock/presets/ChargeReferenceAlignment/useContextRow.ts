import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHARGE_CUES, getRowCue } from "./chargeCues";
import { CELLS } from "./chargePlaces";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ContextField } from "./CONTEXT_FIELDS.constants";

type Row = {
  input: Input;
  frame: number;
  accent: string;
  field: ContextField;
  index: number;
};

type Outline = { stroke: string; strokeWidth: number };

type ContextRowState = {
  isMatched: boolean;
  /** Its two values are being compared, or already were. */
  isCompared: boolean;
  referenceX: number;
  outlines: Record<"invoice" | "reference", Outline>;
};

/**
 * The outlines of both cells. They stand out as long as the fields are what
 * matters, and a value that differs always does.
 */
function useCellOutlines({
  focus,
  accent,
  isOut,
}: Readonly<{ focus: Input["focus"]; accent: string; isOut: boolean }>) {
  const { accentAlt, highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const thin = useCappedStroke("hairline");
  const usual = useCappedStroke("default");
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const isStrong = focus === "keys";
  const strokeWidth = isStrong ? usual : thin;
  return {
    invoice: { stroke: isStrong ? accent : quiet, strokeWidth },
    reference: isOut
      ? { stroke: highlight, strokeWidth: usual }
      : { stroke: isStrong ? accentAlt : quiet, strokeWidth },
  };
}

/** What a frame shows of one field of both sources. */
export function useContextRow({
  input,
  frame,
  accent,
  field,
  index,
}: Readonly<Row>): ContextRowState {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const cue = getRowCue(index);
  const isMatched = input.invoice[field] === input.reference[field];
  const isCompared = frame >= cue;
  const met = getSteadyProgress({
    frame,
    from: cue,
    to: cue + CHARGE_CUES.meetFrames,
    easing: motion.travel.easing,
  });
  const outlines = useCellOutlines({
    focus: input.focus,
    accent,
    isOut: isCompared && !isMatched,
  });
  return {
    isMatched,
    isCompared,
    referenceX: Motion.mix({
      t: isMatched ? met : 0,
      from: CELLS.outX,
      to: CELLS.metX,
    }),
    outlines,
  };
}
