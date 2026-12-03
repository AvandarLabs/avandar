import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AquiferCheckedLabel } from "./AquiferCheckedLabel";
import type { ReactNode } from "react";
/** Inputs for AquiferOwnershipKey. */
type Props = { number: number; x: number; y: number; slotId: string };
/** A stable visible number connects a physical route to its budget entry. */
export function AquiferOwnershipKey({
  number,
  x,
  y,
  slotId,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SketchedShape
        shape={{ kind: "circle", cx: x, cy: y, r: 10 }}
        profile={tokens.sketch.shape}
        data-ownership-key={number}
        fill={tokens.color.ground}
        stroke={tokens.color.inactive}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
      />
      <AquiferCheckedLabel slotId={slotId} />
    </>
  );
}
