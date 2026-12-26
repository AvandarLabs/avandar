import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { rowId: string; edit: number; accent: string };

/** Fades the change brackets in around a replacement cell. */
export function CleanupEditBracket({
  rowId,
  edit,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-edit-bracket={rowId}>
      <SketchedShape
        shape={{ kind: "path", d: "M80 6h-5v26h5M468 6h5v26h-5" }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={accent}
        opacity={
          Math.sin(edit * Math.PI) * atomic.opacity["70"] +
          edit * atomic.opacity["30"]
        }
      />
    </g>
  );
}
