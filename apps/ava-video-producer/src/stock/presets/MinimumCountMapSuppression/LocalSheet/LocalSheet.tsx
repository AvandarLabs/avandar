import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD, LOCAL_PANEL, NUM_COLUMNS } from "../suppressionPlaces.constants";
import { LocalCell } from "./LocalCell";
import { ReleaseRule } from "./ReleaseRule";
import type { Input } from "../MinimumCountMapSuppression.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** The cells with their own counts, each behind its gate, and the rule. */
export function LocalSheet({ input, frame }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const { x, y, width, under } = LOCAL_PANEL;
  const numRows = Math.ceil(input.cells.length / NUM_COLUMNS);
  const bottom = CARD.top + numRows * CARD.rowStep + under;
  return (
    <g>
      <SteadyRect
        {...{ x, y, width, strokeWidth }}
        height={bottom - y}
        fill="none"
        stroke={color.line}
      />
      {input.cells.map(({ id }, index) => {
        return <LocalCell key={id} {...{ input, index, frame }} />;
      })}
      <ReleaseRule minimum={input.minimum} />
    </g>
  );
}
