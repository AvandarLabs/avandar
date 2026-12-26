import { prop } from "@avandar/utils";
import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OutboxLiteral } from "./OutboxLiteral";
import { OutboxProposalCaption } from "./OutboxProposalCaption";
import { OutboxProposalSheet } from "./OutboxProposalSheet";
import { OutboxProposalWritePath } from "./OutboxProposalWritePath";
import { OUTCOME_CUE, UNMOUNT_CUE } from "./outboxShape";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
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

function useProposalSheet(side: Props["side"]) {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    left: side === "local" ? 100 : 540,
    top: 390,
    width: 320,
    height: 84,
    radius: scales.corner(tokens.corner.chip),
    stroke: 0.5,
  };
}
/** Every nonempty prefix the writing motion can expose. */
function _getWrittenPrefixes(graphemes: readonly string[]): string[] {
  return graphemes.map((_grapheme, index) => {
    return graphemes.slice(0, index + 1).join("");
  });
}

type GetWrittenLiteralOptions = {
  side: Props["side"];
  sheet: ReturnType<typeof useProposalSheet>;
  yOffset: number;
  writing: number;
  value: string;
};

function _getWrittenLiteral({
  side,
  sheet,
  yOffset,
  writing,
  value,
}: Readonly<GetWrittenLiteralOptions>) {
  const graphemes = Array.from(GRAPHEMES.segment(value), prop("segment"));
  const written = graphemes.slice(0, Math.ceil(writing * graphemes.length));
  return {
    slotId: `proposal.${side}.after`,
    fieldPath: ["change", "after"],
    container: sheet,
    envelopeTexts: _getWrittenPrefixes(graphemes),
    yOffset,
    x: sheet.left + 12,
    y: 455,
    value: written.join(""),
  };
}

/** Value-bearing provisional halves are written and withdrawn together. */
export function OutboxProposal({
  input,
  frame,
  side,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { writing, withdrawal } = _getProposalProgress({ frame, side, motion });
  const yOffset = Motion.mix({ t: withdrawal, from: 0, to: 34 });
  const sheet = useProposalSheet(side);
  return (
    <g
      data-provisional-half={side}
      opacity={1 - withdrawal}
      transform={`translate(0 ${yOffset})`}
    >
      <OutboxProposalSheet sheet={sheet} accent={accent} />
      <OutboxProposalCaption
        text={input.labels.pending}
        {...{ sheet, side, yOffset }}
      />
      <OutboxLiteral
        {..._getWrittenLiteral({
          side,
          sheet,
          yOffset,
          writing,
          value: input.change.after,
        })}
      />
      <OutboxProposalWritePath x={sheet.left} writing={writing} />
      {side === "journal" && input.showIdentifier ? (
        <OutboxLiteral
          slotId="proposal.journal.id"
          fieldPath={["change", "id"]}
          yOffset={yOffset}
          x={sheet.left + 12}
          y={491}
          value={input.change.id}
        />
      ) : undefined}
    </g>
  );
}
