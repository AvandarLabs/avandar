import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DialogueCheckedLabel } from "./DialogueCheckedLabel";
import type { Input } from "./InterpretedCaseDialogue.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/**
 * Shared border keys identify original and interpreted wordings in either
 * layout.
 */
export function DialogueLegend({ accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {" "}
      <g>
        <DialogueCheckedLabel slotId="labels.example" />
        <DialogueCheckedLabel slotId="labels.original" />
        <DialogueCheckedLabel slotId="labels.interpreted" />
      </g>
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
