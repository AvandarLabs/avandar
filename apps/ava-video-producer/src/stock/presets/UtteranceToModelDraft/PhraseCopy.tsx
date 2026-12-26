import { Motion } from "../../../motion";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PositionedDraftLabels } from "./PositionedDraftLabels";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  start: number;
  duration: number;
  source: {
    x: number;
    y: number;
    text: string;
  };
  itemId: string;
  slotId: string;
  partIndex: number;
  x: number;
  y: number;
};
function usePhraseCopyPresentation({
  frame,
  start,
  duration,
  source,
  x,
  y,
}: Readonly<Props>) {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const progress = motion.ramp(
    frame,
    start,
    duration - 4,
    motion.reveal.easing,
  );
  const opacity =
    motion.ramp(frame, start, motion.scale(2)) *
    (1 - motion.ramp(frame, start + duration - 2, motion.scale(2)));
  const origin = {
    x: Motion.mix({ t: progress, from: source.x, to: x + 12 }),
    y: Motion.mix({ t: progress, from: source.y, to: y + 53 }),
  };
  // Publication samples frames, so the whole curve must stay in range.
  const motionDiagnostic = getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["reveal"],
    neighbors: [],
  });
  return { opacity, origin, motionDiagnostic };
}

/**
 * Sequential text-only copies leave the exact source span before roles appear.
 */
export function PhraseCopy(props: Readonly<Props>): ReactNode {
  const { itemId, slotId, source, partIndex } = props;
  const { opacity, origin, motionDiagnostic } =
    usePhraseCopyPresentation(props);
  return (
    <g
      data-phrase-copy={itemId}
      opacity={opacity}
      transform={`translate(${origin.x} ${origin.y})`}
    >
      <PositionedDraftLabels
        labels={[[source.text, 0, 0, 230, 12, 3]]}
        fits={[{ slotId, fieldPath: ["sentenceParts", partIndex, "text"] }]}
        origin={origin}
        motionDiagnostic={motionDiagnostic}
      />
    </g>
  );
}
