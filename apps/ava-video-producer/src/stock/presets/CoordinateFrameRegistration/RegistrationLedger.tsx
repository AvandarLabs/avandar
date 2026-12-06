import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { makeRegisteredLandmarksFromInputAndFrame } from "./makeRegisteredLandmarksFromInputAndFrame";
import { RegistrationIdentity } from "./RegistrationIdentity";
import { RegistrationLedgerCoordinatePair } from "./RegistrationLedgerCoordinatePair/RegistrationLedgerCoordinatePair";
import type { Input } from "./CoordinateFrameRegistration.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Indexed identity rows associate complete labels with both coordinate pairs.
 */
export function RegistrationLedger({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const points = makeRegisteredLandmarksFromInputAndFrame({
    input,
    frame,
    motion,
  });
  return (
    <g>
      {points.map((point) => {
        return (
          <g key={point.id}>
            <RegistrationIdentity point={point} />
            <RegistrationLedgerCoordinatePair input={input} point={point} />
          </g>
        );
      })}
    </g>
  );
}
