import { prop } from "@avandar/utils";
import { useContext } from "react";
import { Motion } from "../../../motion";
import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { getStockRawTextSlot } from "../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OutboxProposalSheet } from "./OutboxProposalSheet";
import { OUTCOME_CUE, UNMOUNT_CUE } from "./outboxShape";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./AtomicOutboxCommit.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  side: "local" | "journal";
  accent: string;
};
/** Frames each half takes to write its value. */
const WRITE_FRAMES = 40;
const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});
/** A half writing its value, then withdrawing on the outcome, both 0 to 1. */
function _getProposalProgress({
  frame,
  side,
  motion,
}: Readonly<{
  frame: number;
  side: Props["side"];
  motion: VideoMotion;
}>) {
  return {
    writing: Motion.ramp({
      frame,
      at: 13 + (side === "journal" ? motion.stagger.list : 0),
      dur: motion.scale(WRITE_FRAMES),
      easing: motion.travel.easing,
    }),
    // The halves withdraw until they unmount, so this move keeps its cue span.
    withdrawal: Motion.ramp({
      frame,
      at: OUTCOME_CUE,
      dur: UNMOUNT_CUE - OUTCOME_CUE,
      easing: motion.travel.easing,
    }),
  };
}
/** The leading graphemes of `value` written so far. */
function _buildWrittenValue({
  value,
  writing,
}: Readonly<{
  value: string;
  writing: number;
}>): string {
  const graphemes = Array.from(GRAPHEMES.segment(value), prop("segment"));
  return graphemes.slice(0, Math.ceil(writing * graphemes.length)).join("");
}
function _getJournalIdSlot(
  slots: readonly TextSlot[] | undefined,
  side: Props["side"],
  showIdentifier: boolean,
) {
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  return side === "journal" && showIdentifier
    ? getStockRawTextSlot(slots, "proposal.journal.id")
    : undefined;
}
/** Value-bearing provisional halves are written and withdrawn together. */
export function OutboxProposal(props: Readonly<Props>): ReactNode {
  const { input, frame, side, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = useContext(StockTextSlotsContext);
  const afterSlot = useStockRawTextSlot(`proposal.${side}.after`);
  const journalIdSlot = _getJournalIdSlot(slots, side, input.showIdentifier);
  const { writing, withdrawal } = _getProposalProgress({ frame, side, motion });
  const writtenValue = _buildWrittenValue({
    value: input.change.after,
    writing,
  });
  const x = side === "local" ? 100 : 540;
  return (
    <g
      data-provisional-half={side}
      opacity={1 - withdrawal}
      transform={`translate(0 ${Motion.mix({ t: withdrawal, from: 0, to: 34 })})`}
    >
      <OutboxProposalSheet x={x} accent={accent} />
      <CheckedLabels slots={slots ?? []} ids={[`proposal.${side}.pending`]} />
      <LiteralDataText
        x={x + 12}
        y={455}
        value={writtenValue}
        slotContext={{ ...afterSlot, text: writtenValue }}
      />
      <SketchedShape
        shape={{ kind: "path", d: `M${x + 12} 465 h${296 * writing}` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.highlight}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      {side === "journal" && input.showIdentifier ? (
        <LiteralDataText
          x={x + 12}
          y={491}
          value={input.change.id}
          slotContext={journalIdSlot}
        />
      ) : undefined}
    </g>
  );
}
