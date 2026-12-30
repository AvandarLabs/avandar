import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { FadeIn } from "../leakScheduleHelpers";
import type { ReactNode } from "react";

type Props = {
  text: string;
  fit: TextFitHint;
  /** At the joint for the repair, and under the tray for all else. */
  place: "joint" | "tray";
  step: "xs" | "md";
  when: FadeIn;
  /** How far it has gone again, from 0 to 1. */
  exit?: number;
  frame: number;
  isCaption?: boolean;
};

const PLACES = {
  joint: { x: 508, y: 326, bottom: 420, width: 200, maxLines: 5 },
  tray: { x: 430, y: 486, bottom: 548, width: 270, maxLines: 3 },
};

/** The headline of one step. It has gone before the next one comes. */
export function StepWords({
  text,
  fit,
  place,
  step,
  when,
  exit = 0,
  frame,
  isCaption,
}: Readonly<Props>): ReactNode {
  const { x, ...room } = PLACES[place];
  const type = useRoomyType({ step, rooms: [{ ...room, text }] });
  return exit < 1 ? (
    <CueFadeIn
      data-phase-caption={isCaption ? "true" : undefined}
      frame={frame}
      {...when}
    >
      <g opacity={1 - exit}>
        <RoomyLabel {...room} {...{ text, x, type, fit }} />
      </g>
    </CueFadeIn>
  ) : undefined;
}
