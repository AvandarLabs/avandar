import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./InterpretedCaseDialogue.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/**
 * Shared border keys identify original and interpreted wordings in either
 * layout.
 */
export function DialogueLegend({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {" "}
      <LabelSlots
        fits={[
          { slotId: "labels.example", fieldPath: ["labels", "example"] },
          { slotId: "labels.original", fieldPath: ["labels", "original"] },
          {
            slotId: "labels.interpreted",
            fieldPath: ["labels", "interpreted"],
          },
        ]}
        labels={[
          [input.labels.example, 48, 40, 864, 16, 2],
          [input.labels.original, 65, 80, 385, 12, 3],
          [input.labels.interpreted, 527, 80, 385, 12, 3],
        ]}
      />
      <StockRect
        x={48}
        y={70}
        width={10}
        height={10}
        fill="none"
        stroke={accent}
      />
      <StockRect
        x={510}
        y={70}
        width={10}
        height={10}
        fill="none"
        stroke={tokens.color.accentAlt}
      />
    </g>
  );
}
