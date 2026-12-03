import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./ResumableByteTransfer.schema";

/** Positions shared by byte-transfer labels, rails and pure preflight. */
export const ByteTransferGeometry = {
  file: { x: 84, y: 55, width: 792, fontSize: 20, maxLines: 2 },
  retry: (input: Input) => {
    const checkpoint =
      84 + (input.acknowledgedBytes / input.file.sizeBytes) * 792;
    return {
      checkpoint,
      x: Math.max(84, Math.min(516, checkpoint - 180)),
      y: 90,
      width: 360,
      fontSize: 16,
      maxLines: 3,
    } as const;
  },
  chunk: (input: Input, start: number, end: number) => {
    return {
      x: 84 + (start / input.file.sizeBytes) * 792,
      width: ((end - start) / input.file.sizeBytes) * 792,
    };
  },
  interruptedY: 275,
  senderY: 180,
  receiverY: 380,
  railHeight: 54,
  offsetY: 169,
  linkY: 142,
  linkEndY: 151,
  checkpointTop: 145,
  checkpointBottom: 444,
  counterX: [84, 530],
  counterWidth: 360,
  headingY: 482,
  counterY: 539,
  unitY: 574,
} as const;

/** Exact confirmed totals for the byte-transfer preflight counter envelope. */
export function getByteCounterStates(input: Input): readonly number[] {
  const maximum =
    input.finalOutcome === "completed"
      ? input.file.sizeBytes
      : input.acknowledgedBytes + input.file.chunkBytes;
  return [
    0,
    ...Array.from(
      { length: Math.ceil(maximum / input.file.chunkBytes) },
      (_, index) => {
        return Math.min((index + 1) * input.file.chunkBytes, maximum);
      },
    ),
  ];
}

/** Moving-chunk paint hull for byte-transfer text clearance. */
export function getByteTransferPaintBounds(
  theme: ResolvedVideoTheme,
): Readonly<{ top: number; bottom: number }> {
  const geometry = ByteTransferGeometry;
  const progress = getChartMotionProgressBounds(theme, "travel");
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const travel = geometry.receiverY - geometry.senderY;
  const interruption = geometry.interruptedY - geometry.senderY;
  const interruptedPositions = [
    geometry.senderY + interruption * progress.minimum,
    geometry.senderY + interruption * progress.maximum,
    geometry.interruptedY - interruption * progress.minimum,
    geometry.interruptedY - interruption * progress.maximum,
  ];
  const positions = [
    geometry.senderY,
    geometry.receiverY,
    geometry.senderY + travel * progress.minimum,
    geometry.senderY + travel * progress.maximum,
    ...interruptedPositions,
  ];
  const crossStroke = scales.stroke(theme.semantic.stroke.default) / 2;
  return {
    top: Math.min(
      Math.min(...positions) - 0.5,
      Math.min(...interruptedPositions) + 21 - crossStroke,
    ),
    bottom: Math.max(
      Math.max(...positions) + geometry.railHeight + 0.5,
      Math.max(...interruptedPositions) + 33 + crossStroke,
    ),
  };
}
