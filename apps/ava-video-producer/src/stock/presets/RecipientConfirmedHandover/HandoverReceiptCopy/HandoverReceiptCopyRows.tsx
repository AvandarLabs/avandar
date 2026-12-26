import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HANDOVER_SYMBOLS } from "../handoverSymbols.constants";
import { SlipCount } from "./SlipCount";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  x: number;
  received: readonly number[];
  ink: string;
  strokeWidth: number;
};

/** The symbol and the count of every good, in the order of the receipt. */
export function HandoverReceiptCopyRows({
  input,
  x,
  received,
  ink,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return input.contents.map((content, index) => {
    const y = 516 + index * 17;
    return (
      <g key={content.id} data-copy-row={content.id}>
        <g transform={`translate(${x + 21} ${y}) scale(0.65)`}>
          <SteadyShape
            shape={{ kind: "path", d: HANDOVER_SYMBOLS[content.symbol] }}
            profile={tokens.sketch.shape}
            fill="none"
            stroke={ink}
            strokeWidth={Math.min(4, strokeWidth)}
          />
        </g>
        <SlipCount
          {...{ x, y, ink, index }}
          numReceived={received[index]}
          typeRole={tokens.text.graphic.secondary}
        />
      </g>
    );
  });
}
