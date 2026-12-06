import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HandoverAcknowledgement } from "./HandoverAcknowledgement/HandoverAcknowledgement";
import { HandoverReceiptHeading } from "./HandoverReceiptHeading";
import { HandoverReceiptRow } from "./HandoverReceiptRow";
import type { Input } from "./RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/**
 * Receipt rows fill only after their actual physical units reach the basket.
 */
export function HandoverReceipt(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const container = _createReceiptContainer(scales.corner(5));
  return (
    <g>
      <StockRect
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <HandoverReceiptHeading
        heading={input.receiptLabels.heading}
        container={container}
      />
      {input.contents.map((content, index) => {
        return (
          <HandoverReceiptRow
            key={content.id}
            {...{ input, frame, accent, index, container }}
          />
        );
      })}
      <HandoverAcknowledgement {...{ input, frame, accent, container }} />
    </g>
  );
}

function _createReceiptContainer(radius: number) {
  return { left: 704, top: 90, width: 226, height: 467, radius, stroke: 0.5 };
}
