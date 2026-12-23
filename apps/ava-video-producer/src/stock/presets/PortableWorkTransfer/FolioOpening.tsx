import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import type { ReactNode } from "react";

/**
 * How much faster the view opens than the copy moves, so the part that was
 * inside the folio is out before the card has gone an eighth of its way.
 */
const UNVEIL_RATE = 3;

type Props = {
  clipId: string;
  folioX: number;
  bodyHeight: number;
  /** How far the copy has come out, from 0 in the folio to 1 unloaded. */
  unloading: number;
};

/** The part of the canvas one copy may paint on until it is unloaded. */
export function FolioOpening({
  clipId,
  folioX,
  bodyHeight,
  unloading,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { bench, folio } = TRANSFER_LAYOUT;
  // Paint stops at the inner edge of the folio's outline.
  const inset = scales.stroke(tokens.stroke.default) / 2;
  const right = Motion.mix({
    t: Math.min(1, unloading * UNVEIL_RATE),
    from: folioX + folio.width - inset,
    to: bench.destination[1],
  });
  return (
    <clipPath id={clipId}>
      <rect
        x={folioX + inset}
        y={folio.top + inset}
        width={right - folioX - inset}
        height={bodyHeight - 2 * inset}
      />
    </clipPath>
  );
}
