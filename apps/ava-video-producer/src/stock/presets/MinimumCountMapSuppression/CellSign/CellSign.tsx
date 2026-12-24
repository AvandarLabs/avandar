import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useSignColors } from "../useSignColors";
import { HeldBackSign } from "./HeldBackSign";
import { MissingSign } from "./MissingSign";
import { ZeroSign } from "./ZeroSign";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { PublicCell } from "../makePublicCellsFromInput";
import type { ReactNode } from "react";

type Props = {
  status: Exclude<PublicCell["status"], "released">;
  /** The middle of the sign. */
  x: number;
  y: number;
  /** The figure of a zero. */
  fit: TextFitHint;
};

/** The heaviest line a sign has room for. */
const MOST_STROKE = 2;

/** What a public cell shows in place of a count, and the key beside it. */
export function CellSign({
  status,
  fit,
  ...place
}: Readonly<Props>): ReactNode {
  const { heldBack, quiet } = useSignColors();
  const strokeWidth = Math.min(useCappedStroke("hairline"), MOST_STROKE);
  const dashWidth = useCappedStroke("emphasis");
  if (status === "suppressed") {
    return <HeldBackSign {...{ ...place, strokeWidth }} color={heldBack} />;
  }
  return status === "zero" ? (
    <ZeroSign {...{ ...place, strokeWidth, fit }} color={quiet} />
  ) : (
    <MissingSign {...place} strokeWidth={dashWidth} color={quiet} />
  );
}
