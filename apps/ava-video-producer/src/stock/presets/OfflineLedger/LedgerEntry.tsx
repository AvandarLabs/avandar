import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LedgerEntryText } from "./LedgerEntryText";
import { LedgerImpression } from "./LedgerImpression/LedgerImpression";
import type { Input } from "./OfflineLedger.schema";
import type { ReactNode } from "react";

type Props = {
  entry: Input["entries"][number];
  index: number;
  frame: number;
  accent: string;
  input: Input;
};

/** The cue the first entry is written on. */
const FIRST_WRITE_CUE = 36;

/** Frames between entries, the fixed writing cadence. */
const CADENCE_FRAMES = 16;

/** The writing mark's normalized path length, which its dash spans. */
const MARK_LENGTH = 1;

function _getEntryTiming(
  index: number,
  frame: number,
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>,
): { writeAt: number; writing: number; y: number } {
  const writeAt = FIRST_WRITE_CUE + index * CADENCE_FRAMES;
  return {
    writeAt,
    writing: Motion.ramp({
      frame,
      at: writeAt,
      dur: motion.whip,
      easing: motion.reveal.easing,
    }),
    y: 196 + index * 54,
  };
}

/**
 * Each writing stroke presses one persistent matching impression beneath its
 * page.
 */
export function LedgerEntry(props: Readonly<Props>): ReactNode {
  const { entry, index, frame, accent, input } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { writeAt, writing, y } = _getEntryTiming(index, frame, motion);
  return (
    <g>
      <g data-ledger-entry={entry.id} data-write-at={writeAt} opacity={writing}>
        <SketchedShape
          shape={{ kind: "path", d: `M208 ${y + 25} H752` }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.line}
        />
        <SketchedShape
          shape={{ kind: "path", d: `M208 ${y - 8} H220` }}
          profile={tokens.sketch.shape}
          pathLength={MARK_LENGTH}
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
          strokeDasharray={MARK_LENGTH}
          strokeDashoffset={MARK_LENGTH * (1 - writing)}
        />
        <LedgerEntryText
          entryIndex={index}
          y={y}
          showLabels={input.showLabels}
        />
      </g>
      <LedgerImpression
        index={index}
        frame={frame}
        accent={accent}
        entryId={entry.id}
        isVisible={input.showStorageImpressions}
      />
    </g>
  );
}
