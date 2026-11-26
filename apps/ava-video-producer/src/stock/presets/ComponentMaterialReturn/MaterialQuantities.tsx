import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import type { ReactNode } from "react";

type Props = { frame: number };

const QUANTITY_KEYS = [
  "returned",
  "replacement",
  "assembled",
  "recycle",
  "residue",
] as const;

/**
 * Destination quantities remain visible even when the optional equation hides.
 */
export function MaterialQuantities({ frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g opacity={motion.reveal(frame, 108)}>
      {QUANTITY_KEYS.map((key) => {
        return <SceneLabel key={key} slotId={`quantities.${key}`} />;
      })}
    </g>
  );
}
