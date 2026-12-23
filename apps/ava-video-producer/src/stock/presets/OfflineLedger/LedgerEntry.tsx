import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LedgerEntryText } from "./LedgerEntryText";
import { LedgerImpression } from "./LedgerImpression/LedgerImpression";
import { LedgerMark } from "./LedgerMark";
import {
  CONFIRM_OFFSET,
  getEntrySchedule,
  WRITE_FRAMES,
} from "./offlineLedgerSchedule";
import type { Input } from "./OfflineLedger.schema";
import type { ReactNode } from "react";

type Props = {
  entry: Input["entries"][number];
  index: number;
  frame: number;
  accent: string;
  input: Input;
};

/**
 * Each writing stroke presses one persistent matching impression beneath its
 * page. The row's ink lands inside its fixed slot, its mark confirms at
 * `confirmAt`, and its impression has settled one frame later.
 */
export function LedgerEntry(props: Readonly<Props>): ReactNode {
  const { entry, index, frame, accent, input } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { writeAt, confirmAt } = getEntrySchedule(index);
  const writing = getSteadyProgress({
    frame,
    from: writeAt,
    to: writeAt + WRITE_FRAMES,
    easing: motion.reveal.easing,
  });
  // The mark's fill is a themed press clamped inside the slot: tempo
  // stretches the press, never the confirmation cue it lands on.
  const fill = getSteadyProgress({
    frame,
    from: confirmAt - Math.min(CONFIRM_OFFSET, motion.press.duration),
    to: confirmAt,
    easing: motion.entrance.easing,
  });
  const y = 196 + index * 54;
  return (
    <g>
      <g data-ledger-entry={entry.id} data-write-at={writeAt} opacity={writing}>
        <LedgerMark index={index} x={206} y={y - 15} accent={accent} fillProgress={fill} />
        <SketchedShape
          shape={{ kind: "path", d: `M208 ${y + 25} H752` }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.line}
        />
        <LedgerEntryText
          {...{ entry, index, y }}
          showLabels={input.showLabels}
        />
      </g>
      <LedgerImpression
        {...{ index, frame, accent }}
        entryId={entry.id}
        isVisible={input.showStorageImpressions}
      />
    </g>
  );
}
