import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useDialogueLine } from "../useDialogueLine";
import type { ReactNode } from "react";

/** At the height of both heads, over the interpreter's. */
const LINE = { x1: 226, y1: 464, x2: 734, y2: 464 };

/** A quiet dashed line between the two people who talk to each other. */
export function Sightline(): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = useDialogueLine("sightline");
  return (
    <SteadyShape
      shape={{ kind: "line", ...LINE }}
      profile={tokens.sketch.shape}
      data-sightline=""
      stroke={tokens.color.inactive}
      strokeWidth={line}
      strokeDasharray={atomic.dash.spaced.join(" ")}
    />
  );
}
