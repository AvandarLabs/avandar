import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SNAPSHOT_CUES } from "../snapshotCues.constants";
import { usePublishedSnapshotBox } from "../usePublishedSnapshotBox";
import { useSnapshotStroke } from "../useSnapshotStroke";
import { SnapshotEmptySlots } from "./SnapshotEmptySlots";
import type { Input } from "../PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** The card of the copy: quiet while it fills, and closed once published. */
export function SnapshotCardFrame({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { left, top, width, height, radius } = usePublishedSnapshotBox(input);
  const quiet = useSnapshotStroke("hairline");
  const closed = useSnapshotStroke("default");
  const box = { x: left, y: top, width, height, rx: radius, fill: "none" };
  const { publish, publishEnd } = SNAPSHOT_CUES;
  return (
    <>
      <SteadyRect {...box} stroke={color.line} strokeWidth={quiet} />
      <SnapshotEmptySlots {...{ input, frame }} />
      <CueFadeIn
        data-published-card="true"
        frame={frame}
        cue={publish}
        last={publishEnd}
        step="reveal"
      >
        <SteadyRect {...box} stroke={accent} strokeWidth={closed} />
      </CueFadeIn>
    </>
  );
}
