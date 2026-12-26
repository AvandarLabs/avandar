import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPocketFromFoldDirection } from "./getPocketFromFoldDirection";
import { useJournalLineWidth } from "./useJournalLineWidth";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = {
  foldDirection: Input["foldDirection"];
  /** Whether every receipt there was has gone out. */
  isEmptied: boolean;
};

/** The separate pocket the receipts come from, with its open mouth. */
export function JournalPocket({
  foldDirection,
  isEmptied,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useJournalLineWidth();
  const { body, mouth } = getPocketFromFoldDirection(foldDirection);
  const line = { profile: tokens.sketch.shape, strokeWidth };
  const outline = `M${body.x} ${body.y} h${body.width} v${body.height} h${-body.width} z`;
  const curve = `M${body.x} ${body.y + 24} q${body.width / 2} 28 ${body.width} 0`;
  const [middleX, middleY] = [mouth.x + 18, mouth.y + mouth.height / 2];
  return (
    <g data-receipt-pocket={foldDirection}>
      <SteadyShape
        shape={{ kind: "path", d: `${outline} ${curve}` }}
        {...line}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <g data-pocket-mouth="true">
        <SteadyShape
          shape={{ kind: "rect", ...mouth }}
          {...line}
          fill={tokens.color.ground}
          stroke={tokens.color.inactive}
        />
      </g>
      {isEmptied ? (
        <g data-pocket-emptied="true">
          <SteadyShape
            shape={{
              kind: "path",
              d: `M${middleX + 4} ${middleY - 7} l-8 7 l8 7`,
            }}
            {...line}
            stroke={tokens.color.inactive}
          />
        </g>
      ) : undefined}
    </g>
  );
}
