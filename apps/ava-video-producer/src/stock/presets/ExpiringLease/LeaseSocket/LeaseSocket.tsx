import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSocketPointFromIndex } from "../getSocketPointFromIndex";
import { LeaseCollar } from "../LeaseCollar";
import { SocketRing } from "./SocketRing";
import type { Input } from "../ExpiringLease.schema";
import type { ReactNode } from "react";

type Props = {
  participant: Input["participants"][number];
  index: number;
  input: Input;
  frame: number;
  accent: string;
  occupied: boolean;
  elapsed: number;
};
const LABEL = {
  y: 100,
  width: 170,
  fontSize: 12 as const,
  maxLines: 3,
  anchor: "middle" as const,
  breakLongWords: true,
  normalizeWhitespace: true,
} satisfies Pick<
  Parameters<typeof FitText>[0],
  | "y"
  | "width"
  | "fontSize"
  | "maxLines"
  | "anchor"
  | "breakLongWords"
  | "normalizeWhitespace"
>;
/** Only the occupied socket paints the active ring and countdown. */
export function LeaseSocket({
  participant,
  index,
  input,
  frame,
  accent,
  occupied,
  elapsed,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { x, y } = getSocketPointFromIndex({
    index,
    numParticipants: input.participants.length,
  });
  return (
    <g opacity={occupied ? 1 : motion.reveal(frame, 12)}>
      <g
        data-socket={participant.id}
        data-socket-owner={occupied ? participant.id : undefined}
      >
        <SocketRing x={x} y={y} occupied={occupied} />
      </g>
      {occupied && input.showLifetime ? (
        <LeaseCollar {...{ input, elapsed, x, y, accent }} />
      ) : undefined}
      {input.showLabels ? (
        <FitText
          {...LABEL}
          text={participant.label}
          x={x}
          fit={{
            slotId: `participants.${index}.label`,
            fieldPath: ["participants", index, "label"],
          }}
        />
      ) : undefined}
    </g>
  );
}
