import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { REGISTRATION_CUES } from "../registrationCues.constants";
import { AXES } from "../registrationPlaces.constants";
import { OverlayAxis } from "./OverlayAxis";
import { getAxisTransforms } from "./overlayAxisHelpers";
import { OverlayLines } from "./OverlayLines";
import { OverlayName } from "./OverlayName";
import { useOverlayMotion } from "./useOverlayMotion";
import type { Input } from "../CoordinateFrameRegistration.schema";
import type { RegistrationInks } from "../useRegistrationInks";
import type { RegistrationType } from "../useRegistrationType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  inks: RegistrationInks;
  types: RegistrationType;
  /** Of the graphic, which its clip is named after. */
  id: string;
};

/**
 * The second grid, laid over the first one. It starts as if both had the same
 * numbers and slides to where the transform puts it. The points under it stay
 * where they are.
 */
export function GridOverlay({
  input: { transform, frames },
  frame,
  inks: { target, targetText, restingShare },
  types,
  id,
}: Readonly<Props>): ReactNode {
  const { progress, quiet } = useOverlayMotion(frame);
  const transforms = getAxisTransforms(transform);
  return (
    <CueFadeIn
      data-overlay=""
      frame={frame}
      cue={REGISTRATION_CUES.overlay}
      last={REGISTRATION_CUES.overlayLeaves}
      step="reveal"
    >
      <g opacity={1 - quiet * (1 - restingShare)}>
        <OverlayLines
          {...{ transforms, progress }}
          color={target}
          clipId={`${id}-overlay`}
        />
      </g>
      <g data-overlay-numbers="">
        {AXES.map((axis) => {
          return (
            <OverlayAxis
              key={axis}
              {...{ axis, progress }}
              transform={transforms[axis]}
              color={targetText}
              type={types.numbers}
            />
          );
        })}
        <OverlayName
          text={frames.target}
          color={targetText}
          {...{ types, transform: transforms.x }}
        />
      </g>
    </CueFadeIn>
  );
}
