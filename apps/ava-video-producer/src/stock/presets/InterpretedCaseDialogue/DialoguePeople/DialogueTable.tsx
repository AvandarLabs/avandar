import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useDialogueLine } from "../useDialogueLine";
import type { ReactNode } from "react";

/** The table, open where the interpreter sits in front of it. */
const TABLE = "M280 498 H456 M504 498 H680 M310 498 V526 M650 498 V526";

/** The small table all three people sit at. */
export function DialogueTable(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = useDialogueLine("table");
  return (
    <SteadyShape
      shape={{ kind: "path", d: TABLE }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.inactive}
      strokeWidth={line}
    />
  );
}
