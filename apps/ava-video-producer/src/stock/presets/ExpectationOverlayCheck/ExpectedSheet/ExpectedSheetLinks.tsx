import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { buildExpectationSheetLinks } from "../ExpectationGeometry";
import type { ReactNode } from "react";

/** Inputs used by ExpectedSheetLinks for its parent scene. */
type Props = { y: number; top: number };

/** Renders the authored connector path for ExpectedSheet. */
export function ExpectedSheetLinks({ y, top }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <SketchedShape
      shape={{
        kind: "path",
        d: buildExpectationSheetLinks(y, top),
      }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.line}
      fill="none"
    />
  );
}
