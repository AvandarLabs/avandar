import { prop } from "@avandar/utils";
import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OutboxLiteral } from "./OutboxLiteral";
import { OutboxProposalCaption } from "./OutboxProposalCaption";
import { OutboxProposalSheet } from "./OutboxProposalSheet";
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
/** Value-bearing provisional halves are written and withdrawn together. */
export function OutboxProposal(props: Readonly<Props>): ReactNode {
  const { input, frame, side, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { writing, withdrawal } = _getProposalProgress({ frame, side, motion });
  const x = side === "local" ? 100 : 540;
  const yOffset = Motion.mix({ t: withdrawal, from: 0, to: 34 });
  const prefixes = _getWrittenPrefixes(input.change.after);
  const shown = Math.ceil(writing * prefixes.length);
  const sheet = _getProposalSheet(x, scales.corner(tokens.corner.chip));
  return (
    <g
      data-provisional-half={side}
      opacity={1 - withdrawal}
      transform={`translate(0 ${yOffset})`}
    >
      <OutboxProposalSheet x={x} accent={accent} />
      <OutboxProposalCaption
        text={input.labels.pending}
        {...{ sheet, side, yOffset }}
      />
      <OutboxLiteral
        {..._getWrittenLiteral({ side, sheet, yOffset, prefixes, shown })}
      />
      <SketchedShape
        shape={{ kind: "path", d: `M${x + 12} 465 h${296 * writing}` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.highlight}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      {side === "journal" && input.showIdentifier ? (
        <OutboxLiteral
          slotId="proposal.journal.id"
          fieldPath={["change", "id"]}
          yOffset={yOffset}
          x={x + 12}
          y={491}
          value={input.change.id}
        />
      ) : undefined}
    </g>
  );
}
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
/** Every nonempty prefix the writing motion can expose. */
function _getWrittenPrefixes(value: string): string[] {
  const graphemes = Array.from(GRAPHEMES.segment(value), prop("segment"));
  return graphemes.map((_grapheme, index) => {
    return graphemes.slice(0, index + 1).join("");
  });
}

function _getProposalSheet(left: number, radius: number) {
  return {
    left,
    top: 390,
    width: 320,
    height: 84,
    radius,
    stroke: 0.5,
  };
}

function _getWrittenLiteral({
  side,
  sheet,
  yOffset,
  prefixes,
  shown,
}: Readonly<{
  side: Props["side"];
  sheet: ReturnType<typeof _getProposalSheet>;
  yOffset: number;
  prefixes: string[];
  shown: number;
}>) {
  return {
    slotId: `proposal.${side}.after`,
    fieldPath: ["change", "after"],
    container: sheet,
    envelopeTexts: prefixes,
    yOffset,
    x: sheet.left + 12,
    y: 455,
    value: prefixes[shown - 1] ?? "",
  };
}
