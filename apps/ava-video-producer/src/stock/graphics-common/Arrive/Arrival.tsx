import { match } from "ts-pattern";
import { Motion } from "../../../motion";
import { ScaleArrive } from "./ScaleArrive";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  frame: number;
  start: number;
  progress: number;
  children: ReactNode;
};

/** Renders the entrance style for Arrive. */
export function Arrival({
  motion,
  frame,
  start,
  progress,
  children,
}: Readonly<Props>): ReactNode {
  return match(motion.entranceStyle)
    .with("none", () => {
      return <g opacity={frame >= start ? 1 : 0}>{children}</g>;
    })
    .with("scale", () => {
      return <ScaleArrive progress={progress}>{children}</ScaleArrive>;
    })
    .with("rise", "fade", (entranceStyle) => {
      return (
        <g
          opacity={progress}
          transform={
            entranceStyle === "rise"
              ? `translate(0 ${Motion.mix({
                  t: progress,
                  from: motion.entrance.distance,
                  to: 0,
                })})`
              : undefined
          }
        >
          {children}
        </g>
      );
    })
    .exhaustive();
}
